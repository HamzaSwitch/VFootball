/**
 * Provider Status Routes
 * Check IPTV provider health and availability
 */

const express = require('express');
const router = express.Router();
const axios = require('axios');
const fs = require('fs').promises;
const path = require('path');

/**
 * GET /api/providers/xxip9/status
 * Check XXIP9 provider status
 */
router.get('/xxip9/status', async (req, res) => {
  try {
    const baseUrl = process.env.XXIP9_BASE_URL || 'http://xxip9.top:8080';
    const username = process.env.XXIP9_USERNAME;
    const password = process.env.XXIP9_PASSWORD;

    if (!username || !password) {
      return res.json({
        success: false,
        error: 'XXIP9 credentials not configured'
      });
    }

    // Test API endpoint
    const url = `${baseUrl}/player_api.php?username=${username}&password=${password}`;
    const response = await axios.get(url, { timeout: 10000 });

    if (response.data && response.data.user_info) {
      const userInfo = response.data.user_info;
      res.json({
        success: true,
        provider: 'XXIP9',
        status: userInfo.status,
        active_cons: userInfo.active_cons || '0',
        max_connections: userInfo.max_connections || '0',
        exp_date: userInfo.exp_date
      });
    } else {
      res.json({
        success: false,
        error: 'Invalid response from XXIP9'
      });
    }
  } catch (error) {
    console.error('❌ XXIP9 status check failed:', error.message);
    res.json({
      success: false,
      error: error.message
    });
  }
});

/**
 * GET /api/providers/shafak/status
 * Check SHAFAK playlist status
 */
router.get('/shafak/status', async (req, res) => {
  try {
    const playlistPath = path.join(__dirname, '../data/Playlists/SHAFAK.m3u');

    // Check if playlist file exists
    const stats = await fs.stat(playlistPath);

    // Count channels (lines starting with http)
    const content = await fs.readFile(playlistPath, 'utf-8');
    const lines = content.split('\n');
    const channelCount = lines.filter(line => line.trim().startsWith('http')).length;

    res.json({
      success: true,
      provider: 'SHAFAK',
      status: 'active',
      channelCount,
      fileSize: `${(stats.size / 1024 / 1024).toFixed(2)}MB`,
      lastModified: stats.mtime
    });
  } catch (error) {
    console.error('❌ SHAFAK status check failed:', error.message);
    res.json({
      success: false,
      error: error.message
    });
  }
});

/**
 * GET /api/providers/best4u/status
 * Check Best4U provider status
 */
router.get('/best4u/status', async (req, res) => {
  try {
    const baseUrl = process.env.BEST4U_BASE_URL || 'http://best4u.biz';
    const username = process.env.BEST4U_USERNAME;
    const password = process.env.BEST4U_PASSWORD;

    if (!username || !password) {
      return res.json({
        success: false,
        error: 'Best4U credentials not configured'
      });
    }

    const url = `${baseUrl}/player_api.php?username=${username}&password=${password}`;
    const response = await axios.get(url, { timeout: 10000 });

    if (response.data && response.data.user_info) {
      const userInfo = response.data.user_info;
      res.json({
        success: true,
        provider: 'Best4U',
        status: userInfo.status,
        active_cons: userInfo.active_cons || '0',
        max_connections: userInfo.max_connections || '0',
        exp_date: userInfo.exp_date
      });
    } else {
      res.json({
        success: false,
        error: 'Invalid response from Best4U'
      });
    }
  } catch (error) {
    console.error('❌ Best4U status check failed:', error.message);
    res.json({
      success: false,
      error: error.message
    });
  }
});

/**
 * GET /api/providers/lunar/status
 * Check Lunar provider status
 */
router.get('/lunar/status', async (req, res) => {
  try {
    const baseUrl = process.env.LUNAR_BASE_URL || 'http://lunar.pm:8080';
    const username = process.env.LUNAR_USERNAME;
    const password = process.env.LUNAR_PASSWORD;

    if (!username || !password) {
      return res.json({
        success: false,
        error: 'Lunar credentials not configured'
      });
    }

    const url = `${baseUrl}/player_api.php?username=${username}&password=${password}`;
    const response = await axios.get(url, { timeout: 10000 });

    if (response.data && response.data.user_info) {
      const userInfo = response.data.user_info;
      res.json({
        success: true,
        provider: 'Lunar',
        status: userInfo.status,
        active_cons: userInfo.active_cons || '0',
        max_connections: userInfo.max_connections || '0',
        exp_date: userInfo.exp_date
      });
    } else {
      res.json({
        success: false,
        error: 'Invalid response from Lunar'
      });
    }
  } catch (error) {
    console.error('❌ Lunar status check failed:', error.message);
    res.json({
      success: false,
      error: error.message
    });
  }
});

/**
 * GET /api/providers/ip96/status
 * Check IP96 provider status
 */
router.get('/ip96/status', async (req, res) => {
  try {
    const baseUrl = process.env.IP96_BASE_URL || 'http://ip96.uk:8080';
    const username = process.env.IP96_USERNAME;
    const password = process.env.IP96_PASSWORD;

    if (!username || !password) {
      return res.json({
        success: false,
        error: 'IP96 credentials not configured'
      });
    }

    const url = `${baseUrl}/player_api.php?username=${username}&password=${password}`;
    const response = await axios.get(url, { timeout: 10000 });

    if (response.data && response.data.user_info) {
      const userInfo = response.data.user_info;
      res.json({
        success: true,
        provider: 'IP96',
        status: userInfo.status,
        active_cons: userInfo.active_cons || '0',
        max_connections: userInfo.max_connections || '0',
        exp_date: userInfo.exp_date
      });
    } else {
      res.json({
        success: false,
        error: 'Invalid response from IP96'
      });
    }
  } catch (error) {
    console.error('❌ IP96 status check failed:', error.message);
    res.json({
      success: false,
      error: error.message
    });
  }
});

module.exports = router;
