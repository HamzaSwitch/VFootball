const express = require('express');
const axios = require('axios');
const router = express.Router();

// HLS Proxy to handle CORS issues
router.get('/proxy/*', async (req, res) => {
  try {
    const targetUrl = req.params[0];

    if (!targetUrl) {
      return res.status(400).json({ error: 'Target URL is required' });
    }

    console.log(`🎬 HLS Proxy request: ${targetUrl}`);

    // Set CORS headers for browser compatibility
    res.set({
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
      'Access-Control-Allow-Headers': 'Origin, X-Requested-With, Content-Type, Accept, Authorization',
      'Access-Control-Max-Age': '3600'
    });

    // Handle preflight requests
    if (req.method === 'OPTIONS') {
      return res.status(200).end();
    }

    // Make request to IPTV provider with EXACT VLC headers and prevent axios defaults
    // Extract base URL for Referer header
    const baseUrl = targetUrl.split('/live/')[0] || targetUrl.substring(0, targetUrl.lastIndexOf('/'));

    const response = await axios.get(targetUrl, {
      responseType: 'stream',
      timeout: 30000,
      decompress: false,        // Prevent axios from adding Accept-Encoding headers
      maxRedirects: 5,          // Follow redirects like VLC does (IPTV providers use 302)
      validateStatus: () => true, // Accept all status codes to handle errors ourselves
      headers: {
        'User-Agent': 'VLC/3.0.18 LibVLC/3.0.18',
        'Accept': '*/*',
        'Accept-Language': 'en-US,en',
        'Accept-Encoding': 'identity',  // VLC uses identity, not gzip/deflate
        'Range': 'bytes=0-',             // Required for streaming
        'Referer': baseUrl,
        'Connection': 'keep-alive',
        'Content-Length': '0'            // Required for REQUEST (prevents 411 errors)
      }
    });

    // Check response status since we disabled validateStatus
    if (response.status !== 200 && response.status !== 206) {
      console.error(`❌ Provider returned ${response.status} for ${targetUrl}`);
      return res.status(response.status).json({
        error: `Provider error: ${response.status}`
      });
    }

    // Forward response headers (but override content-type for M3U8)
    const contentType = targetUrl.includes('.m3u8') ? 'application/vnd.apple.mpegurl' :
                       targetUrl.includes('.ts') ? 'video/mp2t' :
                       response.headers['content-type'] || 'application/octet-stream';

    res.set({
      'Content-Type': contentType,
      'Cache-Control': 'no-cache, no-store, must-revalidate',
      'Pragma': 'no-cache',
      'Expires': '0'
    });

    // PROXIED STREAMING - Rewrite ALL URLs to go through proxy (fixes CORS)
    if (targetUrl.includes('.m3u8')) {
      let data = '';
      response.data.on('data', chunk => {
        data += chunk.toString();
      });

      response.data.on('end', () => {
        // Convert ALL URLs (including TS segments) to proxied URLs
        const baseUrl = targetUrl.substring(0, targetUrl.lastIndexOf('/') + 1);
        const proxiedData = data.replace(/^(?!#)(.+)$/gm, (match) => {
          const trimmedMatch = match.trim();
          if (!trimmedMatch || trimmedMatch.startsWith('#')) {
            return match;
          }

          let absoluteUrl;
          if (trimmedMatch.startsWith('http://') || trimmedMatch.startsWith('https://')) {
            // Already absolute URL - proxy it
            absoluteUrl = trimmedMatch;
          } else if (trimmedMatch.startsWith('//')) {
            // Protocol-relative URL - add http: and proxy it
            absoluteUrl = 'http:' + trimmedMatch;
          } else if (trimmedMatch.startsWith('/')) {
            // Absolute path - combine with protocol and host
            const urlObj = new URL(targetUrl);
            absoluteUrl = `${urlObj.protocol}//${urlObj.host}${trimmedMatch}`;
          } else {
            // Relative path - make absolute and proxy it
            absoluteUrl = baseUrl + trimmedMatch;
          }
          return `/api/hls/proxy/${absoluteUrl}`;
        });

        console.log(`🎯 Serving proxied M3U8 with ALL URLs proxied (TS segments included)`);
        res.send(proxiedData);
      });

    } else {
      // For TS segments and other files, just pipe the stream
      response.data.pipe(res);
    }

  } catch (error) {
    console.error('❌ HLS Proxy error:', error.message);

    if (error.code === 'ECONNREFUSED') {
      return res.status(503).json({ error: 'IPTV provider unavailable' });
    }

    if (error.response) {
      return res.status(error.response.status).json({
        error: `Provider error: ${error.response.status}`
      });
    }

    res.status(500).json({ error: 'Proxy server error' });
  }
});

// Health check endpoint
router.get('/health', (req, res) => {
  res.json({
    status: 'ok',
    message: 'HLS Proxy is running',
    timestamp: new Date().toISOString()
  });
});

module.exports = router;