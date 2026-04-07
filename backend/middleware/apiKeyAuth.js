/**
 * API Key Authentication Middleware
 * Each frontend type gets its own API key for tracking and rate limiting
 * @module middleware/apiKeyAuth
 */

const logger = require('../utils/logger');
const ApiError = require('../utils/ApiError');

// API Keys configuration from environment
const API_KEYS = {
  [process.env.WEB_API_KEY]: {
    name: 'Web Frontend',
    type: 'web',
    rateLimit: 100, // requests per 15 min
    features: ['streaming', 'matches', 'channels']
  },
  [process.env.MOBILE_API_KEY]: {
    name: 'Mobile App',
    type: 'mobile',
    rateLimit: 200,
    features: ['streaming', 'matches', 'channels', 'offline']
  },
  [process.env.DESKTOP_API_KEY]: {
    name: 'Desktop App',
    type: 'desktop',
    rateLimit: 150,
    features: ['streaming', 'matches', 'channels', 'downloads']
  },
  [process.env.TV_API_KEY]: {
    name: 'TV App',
    type: 'tv',
    rateLimit: 80,
    features: ['streaming', 'matches']
  }
};

/**
 * Validate API key (required)
 * Use for protected endpoints
 */
function validateApiKey(req, res, next) {
  const apiKey = req.headers['x-api-key'];

  if (!apiKey) {
    logger.warn('API request without key', {
      path: req.path,
      ip: req.ip
    });
    return next(ApiError.unauthorized('API key is required. Please provide X-API-Key header.'));
  }

  const client = API_KEYS[apiKey];

  if (!client) {
    logger.warn('Invalid API key attempt', {
      key: apiKey.substring(0, 10) + '...',
      path: req.path,
      ip: req.ip
    });
    return next(ApiError.unauthorized('Invalid API key'));
  }

  // Attach client info to request
  req.client = {
    name: client.name,
    type: client.type,
    rateLimit: client.rateLimit,
    features: client.features,
    apiKey: apiKey.substring(0, 10) + '...' // Partial key for logging
  };

  logger.debug('API key validated', {
    client: client.name,
    type: client.type,
    path: req.path
  });

  next();
}

/**
 * Optional API key
 * Use for public endpoints that track usage
 */
function optionalApiKey(req, res, next) {
  const apiKey = req.headers['x-api-key'];

  if (apiKey && API_KEYS[apiKey]) {
    const client = API_KEYS[apiKey];
    req.client = {
      name: client.name,
      type: client.type,
      rateLimit: client.rateLimit,
      features: client.features,
      apiKey: apiKey.substring(0, 10) + '...'
    };
  } else {
    // Anonymous client (lower rate limits)
    req.client = {
      name: 'Anonymous',
      type: 'public',
      rateLimit: 20,
      features: ['streaming', 'matches'],
      apiKey: 'none'
    };
  }

  next();
}

/**
 * Check if client has access to a feature
 * @param {string} feature - Feature name
 * @returns {Function} Express middleware
 */
function requireFeature(feature) {
  return function (req, res, next) {
    if (!req.client) {
      return next(ApiError.unauthorized('Authentication required'));
    }

    if (!req.client.features.includes(feature)) {
      logger.warn('Feature access denied', {
        client: req.client.name,
        feature,
        path: req.path
      });
      return next(ApiError.forbidden(`This feature is not available for your client type`));
    }

    next();
  };
}

/**
 * Get API key statistics (for admin)
 * @returns {Object} Usage statistics per API key
 */
function getApiKeyStats() {
  return Object.entries(API_KEYS)
    .filter(([key]) => key && key !== 'undefined')
    .map(([key, config]) => ({
      name: config.name,
      type: config.type,
      keyPrefix: key ? key.substring(0, 10) + '...' : 'not-set',
      rateLimit: config.rateLimit,
      features: config.features
    }));
}

module.exports = {
  validateApiKey,
  optionalApiKey,
  requireFeature,
  getApiKeyStats
};
