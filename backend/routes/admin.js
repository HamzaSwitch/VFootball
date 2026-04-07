/**
 * Admin Control Routes
 * Provides control panel endpoints for dashboard
 */

const express = require('express');
const router = express.Router();
const { exec } = require('child_process');
const { promisify } = require('util');
const fs = require('fs').promises;
const path = require('path');
const { authenticateAdmin } = require('../middleware/adminAuth'); // NEW JWT middleware

const execAsync = promisify(exec);

/**
 * NOTE: Admin login moved to /api/v1/auth/admin/login
 * This route has been removed to avoid conflicts with JWT authentication
 * Use the new JWT-based auth at /api/v1/auth/admin/login instead
 */

/**
 * POST /api/admin/refresh-matches
 * Force refresh match data from API-Football
 */
router.post('/refresh-matches', authenticateAdmin, async (req, res) => {
  try {
    console.log('🔄 Admin requested match refresh');

    // Delete cache file to force refresh
    const cacheFile = path.join(__dirname, '../data/matches-cache.json');
    try {
      await fs.unlink(cacheFile);
      console.log('🗑️ Match cache deleted');
    } catch (err) {
      // Cache file might not exist
    }

    // Import match service and fetch fresh data
    const MatchService = require('../services/matchService');
    const matches = await MatchService.getTodayMatches();

    res.json({
      success: true,
      message: 'Matches refreshed',
      count: matches.length
    });
  } catch (error) {
    console.error('❌ Refresh matches error:', error.message);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * POST /api/admin/stop-all-streams
 * Stop all active restreams
 */
router.post('/stop-all-streams', authenticateAdmin, async (req, res) => {
  try {
    console.log('🛑 Admin requested stop all streams');

    const RestreamService = require('../services/restreamer');
    const activeStreams = RestreamService.getActiveStreams();

    let stoppedCount = 0;
    for (const stream of activeStreams) {
      try {
        await RestreamService.stopRestream(stream.channelId);
        stoppedCount++;
      } catch (err) {
        console.error(`❌ Failed to stop ${stream.channelId}:`, err.message);
      }
    }

    res.json({
      success: true,
      message: `Stopped ${stoppedCount} stream(s)`,
      stoppedCount
    });
  } catch (error) {
    console.error('❌ Stop all streams error:', error.message);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * POST /api/admin/restart
 * Restart the backend server via PM2
 */
router.post('/restart', authenticateAdmin, async (req, res) => {
  try {
    console.log('🔄 Admin requested backend restart');

    res.json({
      success: true,
      message: 'Restarting backend...'
    });

    // Restart after sending response
    setTimeout(async () => {
      try {
        await execAsync('pm2 restart vfootball-backend');
        console.log('✅ Backend restarted via PM2');
      } catch (error) {
        console.error('❌ PM2 restart failed:', error.message);
        // Try alternative restart methods
        process.exit(0); // PM2 will auto-restart
      }
    }, 1000);
  } catch (error) {
    console.error('❌ Restart error:', error.message);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * POST /api/admin/test-ffmpeg
 * Test FFmpeg installation and version
 */
router.post('/test-ffmpeg', authenticateAdmin, async (req, res) => {
  try {
    const ffmpegPath = process.env.FFMPEG_PATH || 'ffmpeg';

    const { stdout } = await execAsync(`${ffmpegPath} -version`);
    const versionMatch = stdout.match(/ffmpeg version ([^\s]+)/);
    const version = versionMatch ? versionMatch[1] : 'unknown';

    res.json({
      success: true,
      version,
      path: ffmpegPath,
      output: stdout.split('\n')[0]
    });
  } catch (error) {
    console.error('❌ FFmpeg test error:', error.message);
    res.status(500).json({
      success: false,
      error: 'FFmpeg not found or not working',
      details: error.message
    });
  }
});

/**
 * GET /api/admin/logs
 * Get recent backend logs (PM2 logs)
 */
router.get('/logs', authenticateAdmin, async (req, res) => {
  try {
    const lines = req.query.lines || 50;

    // Try to get PM2 logs
    try {
      const { stdout } = await execAsync(`pm2 logs vfootball-backend --lines ${lines} --nostream`);
      res.json({
        success: true,
        logs: stdout
      });
    } catch (pm2Error) {
      // PM2 not available, return generic message
      res.json({
        success: true,
        logs: 'Backend is running. PM2 logs not available in this environment.\n\nTo view logs in production, use:\nssh root@your-server\npm2 logs vfootball-backend'
      });
    }
  } catch (error) {
    console.error('❌ Logs error:', error.message);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * GET /api/admin/disk-usage
 * Get disk space information
 */
router.get('/disk-usage', authenticateAdmin, async (req, res) => {
  try {
    const restreamDir = path.join(__dirname, '../data/restream-output');

    // Calculate directory size
    const { stdout } = await execAsync(`du -sh ${restreamDir} 2>/dev/null || echo "0K ${restreamDir}"`);
    const sizeMatch = stdout.match(/^([\d.]+[KMG]?)\s/);
    const size = sizeMatch ? sizeMatch[1] : '0';

    res.json({
      success: true,
      restreamCache: size,
      path: restreamDir
    });
  } catch (error) {
    console.error('❌ Disk usage error:', error.message);
    res.json({
      success: true,
      restreamCache: 'Unknown',
      path: path.join(__dirname, '../data/restream-output')
    });
  }
});

module.exports = router;
