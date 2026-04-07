const express = require('express');
const fs = require('fs');
const path = require('path');
const restreamService = require('../services/restreamer');

const router = express.Router();

/**
 * Restream API Endpoints
 * Provides HLS streaming through FFmpeg restreaming
 */

// =====================
// GET MASTER PLAYLIST
// =====================
router.get('/:channelId/playlist.m3u8', async (req, res) => {
  const { channelId } = req.params;

  try {
    console.log(`📺 Playlist request for ${channelId}`);

    // Touch stream to keep alive
    restreamService.touchStream(channelId);

    const streamInfo = restreamService.getStreamStatus(channelId);

    if (!streamInfo) {
      return res.status(404).json({
        success: false,
        error: 'Stream not found',
        message: `No active restream for channel: ${channelId}`,
        channelId
      });
    }

    // Check if playlist file exists
    if (!fs.existsSync(streamInfo.playlistPath)) {
      return res.status(503).json({
        success: false,
        error: 'Playlist not ready',
        message: 'Stream is initializing, please wait...',
        channelId,
        status: streamInfo.status
      });
    }

    // Read and modify playlist
    let playlist = fs.readFileSync(streamInfo.playlistPath, 'utf8');

    // Rewrite segment URLs to go through our API
    const backendBaseUrl = `${req.protocol}://${req.get('host')}`;
    playlist = playlist.split('\n').map(line => {
      if (line.trim() && !line.startsWith('#')) {
        // Convert relative segment path to absolute API URL
        const segmentName = path.basename(line.trim());
        return `${backendBaseUrl}/api/restream/${channelId}/segment/${segmentName}`;
      }
      return line;
    }).join('\n');

    // Set HLS headers
    res.setHeader('Content-Type', 'application/vnd.apple.mpegurl');
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, HEAD, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Origin, X-Requested-With, Content-Type, Accept, Range');
    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');

    console.log(`✅ Serving playlist for ${channelId}`);
    res.send(playlist);

  } catch (error) {
    console.error(`❌ Error serving playlist for ${channelId}:`, error.message);
    res.status(500).json({
      success: false,
      error: 'Failed to serve playlist',
      details: error.message,
      channelId
    });
  }
});

// =====================
// GET VIDEO SEGMENT
// =====================
router.get('/:channelId/segment/:segmentName', async (req, res) => {
  const { channelId, segmentName } = req.params;

  try {
    // Touch stream to keep alive
    restreamService.touchStream(channelId);

    const streamInfo = restreamService.getStreamStatus(channelId);

    if (!streamInfo) {
      return res.status(404).json({
        success: false,
        error: 'Stream not found',
        channelId
      });
    }

    // Build segment file path
    const segmentPath = path.join(
      path.dirname(streamInfo.playlistPath),
      segmentName
    );

    // Check if segment exists
    if (!fs.existsSync(segmentPath)) {
      console.warn(`⚠️ Segment not found: ${segmentName} for ${channelId}`);
      return res.status(404).json({
        success: false,
        error: 'Segment not found',
        segment: segmentName,
        channelId
      });
    }

    // Set video segment headers
    res.setHeader('Content-Type', 'video/mp2t');
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, HEAD, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Origin, X-Requested-With, Content-Type, Accept, Range');
    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader('Cache-Control', 'public, max-age=10'); // Cache segments for 10 seconds

    // Stream the segment file
    const stream = fs.createReadStream(segmentPath);
    stream.pipe(res);

  } catch (error) {
    console.error(`❌ Error serving segment ${segmentName} for ${channelId}:`, error.message);
    res.status(500).json({
      success: false,
      error: 'Failed to serve segment',
      details: error.message,
      segment: segmentName,
      channelId
    });
  }
});

// =====================
// START RESTREAM
// =====================
router.post('/start/:channelId', async (req, res) => {
  const { channelId } = req.params;
  const { sourceUrl, channelName, quality } = req.body;

  try {
    if (!sourceUrl) {
      return res.status(400).json({
        success: false,
        error: 'Missing required parameter: sourceUrl'
      });
    }

    console.log(`🚀 Start restream request for ${channelId}`);

    // Start restream
    const session = await restreamService.startRestream(channelId, sourceUrl, {
      channelName,
      quality
    });

    // Return restream info
    res.json({
      success: true,
      message: 'Restream started successfully',
      channelId,
      playlistUrl: `/api/restream/${channelId}/playlist.m3u8`,
      status: session.status,
      startTime: session.startTime
    });

  } catch (error) {
    console.error(`❌ Error starting restream for ${channelId}:`, error.message);
    res.status(500).json({
      success: false,
      error: 'Failed to start restream',
      details: error.message,
      channelId
    });
  }
});

// =====================
// STOP RESTREAM
// =====================
router.post('/stop/:channelId', async (req, res) => {
  const { channelId } = req.params;

  try {
    console.log(`🛑 Stop restream request for ${channelId}`);

    const success = restreamService.stopRestream(channelId);

    res.json({
      success,
      message: success ? 'Restream stopped successfully' : 'Restream not found or already stopped',
      channelId
    });

  } catch (error) {
    console.error(`❌ Error stopping restream for ${channelId}:`, error.message);
    res.status(500).json({
      success: false,
      error: 'Failed to stop restream',
      details: error.message,
      channelId
    });
  }
});

// =====================
// GET STREAM STATUS
// =====================
router.get('/status/:channelId', (req, res) => {
  const { channelId } = req.params;

  try {
    const status = restreamService.getStreamStatus(channelId);

    if (!status) {
      return res.json({
        success: true,
        active: false,
        channelId,
        message: 'No active restream for this channel'
      });
    }

    res.json({
      success: true,
      active: true,
      ...status
    });

  } catch (error) {
    console.error(`❌ Error getting status for ${channelId}:`, error.message);
    res.status(500).json({
      success: false,
      error: 'Failed to get stream status',
      details: error.message,
      channelId
    });
  }
});

// =====================
// GET ALL ACTIVE STREAMS
// =====================
router.get('/list', (req, res) => {
  try {
    const streams = restreamService.getAllStreams();

    res.json({
      success: true,
      count: streams.length,
      streams
    });

  } catch (error) {
    console.error('❌ Error listing streams:', error.message);
    res.status(500).json({
      success: false,
      error: 'Failed to list streams',
      details: error.message
    });
  }
});

// =====================
// GET SERVICE METRICS
// =====================
router.get('/metrics', (req, res) => {
  try {
    const metrics = restreamService.getMetrics();

    res.json({
      success: true,
      metrics
    });

  } catch (error) {
    console.error('❌ Error getting metrics:', error.message);
    res.status(500).json({
      success: false,
      error: 'Failed to get metrics',
      details: error.message
    });
  }
});

// =====================
// RESTART RESTREAM
// =====================
router.post('/restart/:channelId', async (req, res) => {
  const { channelId } = req.params;

  try {
    console.log(`🔄 Restart restream request for ${channelId}`);

    const session = await restreamService.restartRestream(channelId);

    if (!session) {
      return res.status(404).json({
        success: false,
        error: 'Failed to restart',
        message: 'Stream not found or restart limit reached',
        channelId
      });
    }

    res.json({
      success: true,
      message: 'Restream restarted successfully',
      channelId,
      restartCount: session.restartCount
    });

  } catch (error) {
    console.error(`❌ Error restarting restream for ${channelId}:`, error.message);
    res.status(500).json({
      success: false,
      error: 'Failed to restart restream',
      details: error.message,
      channelId
    });
  }
});

// =====================
// CLEANUP ALL STREAMS (ADMIN)
// =====================
router.post('/cleanup', (req, res) => {
  try {
    console.log('🧹 Manual cleanup request - stopping all restreams');

    const count = restreamService.activeStreams.size;
    restreamService.stopAll();

    res.json({
      success: true,
      message: `Stopped ${count} active restreams`,
      count: count
    });

  } catch (error) {
    console.error('❌ Error during cleanup:', error.message);
    res.status(500).json({
      success: false,
      error: 'Failed to cleanup streams',
      details: error.message
    });
  }
});

// =====================
// HANDLE OPTIONS (CORS)
// =====================
router.options('*', (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Origin, X-Requested-With, Content-Type, Accept');
  res.sendStatus(200);
});

module.exports = router;
