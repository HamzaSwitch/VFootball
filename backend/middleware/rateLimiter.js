/**
 * Rate Limiting Middleware
 * Prevents API abuse with configurable limits per client type
 * @module middleware/rateLimiter
 */

const rateLimit = require('express-rate-limit');
const logger = require('../utils/logger');

/**
 * Create rate limiter with custom configuration
 * @param {Object} options - Rate limiter options
 * @returns {Function} Express middleware
 */
function createRateLimiter(options = {}) {
  const defaults = {
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: 100, // limit each IP to 100 requests per windowMs
    standardHeaders: true, // Return rate limit info in headers
    legacyHeaders: false, // Disable X-RateLimit-* headers
    message: {
      success: false,
      error: {
        code: 'RATE_LIMIT_EXCEEDED',
        message: 'Too many requests, please try again later.'
      }
    },
    handler: (req, res) => {
      logger.warn('Rate limit exceeded', {
        ip: req.ip,
        path: req.path,
        client: req.client?.name || 'unknown'
      });
      res.status(429).json(options.message || defaults.message);
    }
  };

  return rateLimit({ ...defaults, ...options });
}

/**
 * General API rate limiter
 * Applied to all /api routes
 */
const apiLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 100,
  message: {
    success: false,
    error: {
      code: 'RATE_LIMIT_EXCEEDED',
      message: 'Too many API requests. Please try again in 15 minutes.'
    }
  }
});

/**
 * Admin routes rate limiter
 * Stricter limits for admin operations
 */
const adminLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 50,
  message: {
    success: false,
    error: {
      code: 'ADMIN_RATE_LIMIT_EXCEEDED',
      message: 'Too many admin requests. Please try again later.'
    }
  }
});

/**
 * Authentication rate limiter
 * Very strict for login attempts
 */
const authLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 5,
  skipSuccessfulRequests: true, // Only count failed attempts
  message: {
    success: false,
    error: {
      code: 'AUTH_RATE_LIMIT_EXCEEDED',
      message: 'Too many login attempts. Please try again in 15 minutes.'
    }
  }
});

/**
 * Streaming endpoints rate limiter
 * More lenient for streaming requests
 */
const streamLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 300,
  message: {
    success: false,
    error: {
      code: 'STREAM_RATE_LIMIT_EXCEEDED',
      message: 'Too many streaming requests. Please try again later.'
    }
  }
});

/**
 * Dynamic rate limiter based on client type
 * Uses client.rateLimit from API key auth
 */
function dynamicRateLimiter(req, res, next) {
  const clientLimit = req.client?.rateLimit || 20;

  const limiter = createRateLimiter({
    windowMs: 15 * 60 * 1000,
    max: clientLimit,
    message: {
      success: false,
      error: {
        code: 'RATE_LIMIT_EXCEEDED',
        message: `Rate limit exceeded for ${req.client?.name || 'your client'}. Maximum ${clientLimit} requests per 15 minutes.`
      }
    },
    keyGenerator: (req) => {
      // Use API key as identifier (more accurate than IP)
      return req.client?.apiKey || req.ip;
    }
  });

  return limiter(req, res, next);
}

module.exports = {
  createRateLimiter,
  apiLimiter,
  adminLimiter,
  authLimiter,
  streamLimiter,
  dynamicRateLimiter
};
