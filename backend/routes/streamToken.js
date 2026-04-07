/**
 * Stream Token Routes
 * Secure token-based streaming endpoints
 * - Serves master playlists with quality variants
 * - Proxies individual stream variants
 */

const express = require('express');
const router = express.Router();
const fs = require('fs');
const axios = require('axios');
const streamTokenManager = require('../services/streamTokenManager');
const EPGChannelIndexer = require('../utils/epgChannelIndexer');

/**
 * Serve master M3U8 playlist for a token
 * GET /api/stream/token/:token
 */
router.get('/token/:token', async (req, res) => {
  const { token } = req.params;

  try {
    console.log(`🔑 Master playlist request for token: ${token.substring(0, 8)}...`);

    // Validate token
    const tokenInfo = streamTokenManager.validateToken(token);

    if (!tokenInfo) {
      return res.status(401).json({
        success: false,
        error: 'Invalid or expired token',
        code: 'TOKEN_INVALID'
      });
    }

    console.log(`✅ Token valid for channel: ${tokenInfo.channelName}`);

    // Read master playlist file
    if (!fs.existsSync(tokenInfo.masterPlaylistPath)) {
      console.error(`❌ Master playlist file not found: ${tokenInfo.masterPlaylistPath}`);
      return res.status(404).json({
        success: false,
        error: 'Master playlist not found',
        code: 'PLAYLIST_NOT_FOUND'
      });
    }

    let masterPlaylist = fs.readFileSync(tokenInfo.masterPlaylistPath, 'utf8');

    // Master playlist now contains clean token-based variant URLs
    // No rewriting needed - URLs are already secure and hide provider sources
    // Format: /api/stream/token/:token/variant?quality=X&provider=Y
    const backendBaseUrl = `${req.protocol}://${req.get('host')}`;

    // Make relative URLs absolute for browser compatibility
    const lines = masterPlaylist.split('\n');
    const rewrittenLines = lines.map(line => {
      // Convert relative variant URLs to absolute
      if (line.trim().startsWith('/api/stream/token/')) {
        return `${backendBaseUrl}${line.trim()}`;
      }
      return line;
    });
    masterPlaylist = rewrittenLines.join('\n');

    // Set HLS headers
    res.setHeader('Content-Type', 'application/vnd.apple.mpegurl');
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, HEAD, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Origin, X-Requested-With, Content-Type, Accept, Range');
    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');

    console.log(`📺 Serving master playlist for ${tokenInfo.channelName} with proxied URLs`);
    res.send(masterPlaylist);

  } catch (error) {
    console.error(`❌ Master playlist error:`, error);
    res.status(500).json({
      success: false,
      error: 'Failed to serve master playlist',
      details: error.message
    });
  }
});

/**
 * Proxy specific stream variant
 * GET /api/stream/token/:token/variant?quality=<quality>&provider=<provider>
 * SECURE: Provider URLs are looked up internally, never exposed to users
 */
router.get('/token/:token/variant', async (req, res) => {
  const { token } = req.params;
  const { quality, provider } = req.query;

  try {
    console.log(`🎬 Variant request for token: ${token.substring(0, 8)}...`);
    console.log(`   Quality: ${quality}, Provider: ${provider}`);

    // Validate token
    const tokenInfo = streamTokenManager.validateToken(token);

    if (!tokenInfo) {
      return res.status(401).json({
        success: false,
        error: 'Invalid or expired token',
        code: 'TOKEN_INVALID'
      });
    }

    if (!quality || !provider) {
      return res.status(400).json({
        success: false,
        error: 'Quality and provider parameters required',
        code: 'PARAMS_REQUIRED'
      });
    }

    // Load EPG index and find the stream INTERNALLY (provider URL never exposed)
    const indexer = new EPGChannelIndexer();
    const index = indexer.loadIndex();

    // Find channel by ID from token
    const channel = index.channels.find(ch => ch.id === tokenInfo.channelId);

    if (!channel) {
      console.error(`❌ Channel not found in index: ${tokenInfo.channelId}`);
      return res.status(404).json({
        success: false,
        error: 'Channel not found',
        code: 'CHANNEL_NOT_FOUND'
      });
    }

    // Find stream by quality and provider
    const stream = channel.streams.find(s =>
      s.quality === quality && s.provider === provider
    );

    if (!stream) {
      console.error(`❌ Stream not found: ${quality} / ${provider} for channel ${channel.name}`);
      return res.status(404).json({
        success: false,
        error: 'Stream variant not found',
        code: 'STREAM_NOT_FOUND'
      });
    }

    // Get provider URL INTERNALLY (NEVER sent to user)
    const providerUrl = stream.streamUrl;
    console.log(`🎯 Fetching playlist from provider for ${tokenInfo.channelName}`);
    console.log(`   Provider URL (INTERNAL): ${providerUrl.substring(0, 80)}...`);

    // FETCH and PROXY the provider's playlist with CORS headers
    // This is necessary because IPTV providers don't have CORS headers
    // and browsers block cross-origin requests
    try {
      // Fetch provider's M3U8 playlist with 10-second timeout
      const response = await axios.get(providerUrl, {
        timeout: 10000,
        responseType: 'text',
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
        }
      });

      console.log(`✅ Successfully fetched playlist for ${tokenInfo.channelName}`);

      // Extract base URL for resolving relative paths
      const streamUrl = new URL(providerUrl);
      const baseUrl = `${streamUrl.protocol}//${streamUrl.host}${streamUrl.pathname.substring(0, streamUrl.pathname.lastIndexOf('/'))}`;

      // Get backend base URL for absolute proxy URLs
      const backendBaseUrl = `${req.protocol}://${req.get('host')}`;

      // Rewrite playlist URLs to go through our proxy
      let playlistContent = response.data;
      const lines = playlistContent.split('\n');
      const rewrittenLines = lines.map(line => {
        // Skip comments and empty lines
        if (line.startsWith('#') || line.trim() === '') return line;

        // Rewrite segment URLs to go through our proxy
        if (line.trim().length > 0) {
          let segmentUrl = line.trim();

          // Convert relative URLs to absolute
          if (!segmentUrl.startsWith('http')) {
            if (segmentUrl.startsWith('/')) {
              // Absolute path (relative to host)
              segmentUrl = `${streamUrl.protocol}//${streamUrl.host}${segmentUrl}`;
            } else {
              // Relative path (relative to playlist)
              segmentUrl = `${baseUrl}/${segmentUrl}`;
            }
          }

          // Return absolute proxy URL pointing to our backend
          return `${backendBaseUrl}/api/stream/token/${token}/segment?url=${encodeURIComponent(segmentUrl)}`;
        }

        return line;
      });

      playlistContent = rewrittenLines.join('\n');

      // Set CORS and HLS headers
      res.setHeader('Content-Type', 'application/vnd.apple.mpegurl');
      res.setHeader('Access-Control-Allow-Origin', '*');
      res.setHeader('Access-Control-Allow-Methods', 'GET, HEAD, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Origin, X-Requested-With, Content-Type, Accept, Range');
      res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');

      // Return the modified playlist with proxied URLs
      res.send(playlistContent);

    } catch (fetchError) {
      console.error(`❌ Failed to fetch from provider:`, fetchError.message);
      throw new Error(`Provider unavailable: ${fetchError.message}`);
    }

  } catch (error) {
    console.error(`❌ Variant stream error:`, error.message);

    // Return error as HLS-compatible playlist to avoid player crashes
    const errorPlaylist = `#EXTM3U
#EXT-X-VERSION:3
#EXT-X-TARGETDURATION:10
#EXT-X-ENDLIST
# Stream temporarily unavailable: ${error.message}`;

    res.setHeader('Content-Type', 'application/vnd.apple.mpegurl');
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.status(503).send(errorPlaylist);
  }
});

/**
 * Proxy media segments (.ts files, .m4s, etc.)
 * GET /api/stream/token/:token/segment?url=<encoded_segment_url>
 */
router.get('/token/:token/segment', async (req, res) => {
  const { token } = req.params;
  const { url } = req.query;

  try {
    // Validate token
    const tokenInfo = streamTokenManager.validateToken(token);

    if (!tokenInfo) {
      return res.status(401).json({
        success: false,
        error: 'Invalid or expired token',
        code: 'TOKEN_INVALID'
      });
    }

    if (!url) {
      return res.status(400).json({
        success: false,
        error: 'Segment URL required',
        code: 'URL_REQUIRED'
      });
    }

    const segmentUrl = decodeURIComponent(url);
    console.log(`📦 Proxying segment: ${segmentUrl.substring(0, 60)}...`);

    // Fetch segment from provider with streaming support
    const response = await axios({
      method: 'GET',
      url: segmentUrl,
      responseType: 'stream',
      timeout: 15000,
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
        // Forward Range header for seeking support
        ...(req.headers.range && { 'Range': req.headers.range })
      }
    });

    // Set CORS headers
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, HEAD, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Origin, X-Requested-With, Content-Type, Accept, Range');
    res.setHeader('Access-Control-Expose-Headers', 'Content-Length, Content-Range, Content-Type');

    // Forward content headers from provider
    if (response.headers['content-type']) {
      res.setHeader('Content-Type', response.headers['content-type']);
    }
    if (response.headers['content-length']) {
      res.setHeader('Content-Length', response.headers['content-length']);
    }
    if (response.headers['content-range']) {
      res.setHeader('Content-Range', response.headers['content-range']);
    }

    // Set status code (206 for partial content, 200 for full)
    res.status(response.status);

    // Stream the segment data
    response.data.pipe(res);

  } catch (error) {
    console.error(`❌ Segment proxy error:`, error.message);
    res.status(503).json({
      success: false,
      error: 'Failed to fetch segment',
      details: error.message
    });
  }
});

// OPTIONS handler for CORS preflight
router.options('/token/:token', (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, HEAD, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Origin, X-Requested-With, Content-Type, Accept, Range');
  res.sendStatus(204);
});

router.options('/token/:token/variant', (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, HEAD, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Origin, X-Requested-With, Content-Type, Accept, Range');
  res.sendStatus(204);
});

router.options('/token/:token/segment', (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, HEAD, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Origin, X-Requested-With, Content-Type, Accept, Range');
  res.setHeader('Access-Control-Expose-Headers', 'Content-Length, Content-Range, Content-Type');
  res.sendStatus(204);
});

module.exports = router;
