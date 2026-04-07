/**
 * Authentication Routes
 * Handles JWT-based authentication for admin and clients
 * @module routes/auth
 */

const express = require('express');
const router = express.Router();
const authService = require('../services/authService');
const { authLimiter } = require('../middleware/rateLimiter');
const ApiError = require('../utils/ApiError');
const logger = require('../utils/logger');

/**
 * @route POST /api/v1/auth/admin/login
 * @desc Admin login - Returns JWT token
 * @access Public (with rate limiting)
 */
router.post('/admin/login', authLimiter, async (req, res, next) => {
  try {
    const { password } = req.body;

    if (!password) {
      throw ApiError.badRequest('Password is required');
    }

    // Validate password
    const isValid = await authService.validateAdminPassword(password);

    if (!isValid) {
      logger.warn('Failed admin login attempt', { ip: req.ip });
      throw ApiError.unauthorized('Invalid admin credentials');
    }

    // Generate JWT token
    const token = authService.generateAdminToken();
    const expiresIn = 24 * 60 * 60 * 1000; // 24 hours

    logger.info('Admin login successful', { ip: req.ip });

    res.json({
      success: true,
      data: {
        token,
        tokenType: 'Bearer',
        expiresIn,
        expiresAt: Date.now() + expiresIn,
        message: 'Login successful'
      },
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    next(error);
  }
});

/**
 * @route POST /api/v1/auth/verify
 * @desc Verify JWT token validity
 * @access Public
 */
router.post('/verify', (req, res, next) => {
  try {
    const token = req.headers.authorization?.replace('Bearer ', '') ||
                  req.headers['x-admin-token'] ||
                  req.body.token;

    if (!token) {
      throw ApiError.badRequest('Token is required');
    }

    const decoded = authService.verifyToken(token);

    if (!decoded) {
      throw ApiError.unauthorized('Invalid or expired token');
    }

    res.json({
      success: true,
      data: {
        valid: true,
        role: decoded.role,
        permissions: decoded.permissions || [],
        expiresAt: decoded.exp * 1000,
        issuedAt: decoded.iat * 1000
      },
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    next(error);
  }
});

/**
 * @route POST /api/v1/auth/refresh
 * @desc Refresh JWT token
 * @access Authenticated
 */
router.post('/refresh', (req, res, next) => {
  try {
    const token = req.headers.authorization?.replace('Bearer ', '') ||
                  req.headers['x-admin-token'] ||
                  req.body.token;

    if (!token) {
      throw ApiError.badRequest('Token is required');
    }

    const newToken = authService.refreshToken(token);

    if (!newToken) {
      throw ApiError.unauthorized('Cannot refresh invalid or expired token');
    }

    const expiresIn = 24 * 60 * 60 * 1000;

    res.json({
      success: true,
      data: {
        token: newToken,
        tokenType: 'Bearer',
        expiresIn,
        expiresAt: Date.now() + expiresIn,
        message: 'Token refreshed successfully'
      },
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    next(error);
  }
});

/**
 * @route GET /api/v1/auth/status
 * @desc Get authentication status
 * @access Public
 */
router.get('/status', (req, res) => {
  const token = req.headers.authorization?.replace('Bearer ', '') ||
                req.headers['x-admin-token'];

  if (!token) {
    return res.json({
      success: true,
      data: {
        authenticated: false,
        message: 'No token provided'
      },
      timestamp: new Date().toISOString()
    });
  }

  const decoded = authService.verifyToken(token);

  if (!decoded) {
    return res.json({
      success: true,
      data: {
        authenticated: false,
        message: 'Invalid or expired token'
      },
      timestamp: new Date().toISOString()
    });
  }

  res.json({
    success: true,
    data: {
      authenticated: true,
      role: decoded.role,
      permissions: decoded.permissions || [],
      expiresAt: decoded.exp * 1000
    },
    timestamp: new Date().toISOString()
  });
});

module.exports = router;
