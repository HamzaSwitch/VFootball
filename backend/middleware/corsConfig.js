/**
 * Dynamic CORS Configuration for Multi-Frontend Support
 * Allows unlimited frontend origins via environment configuration
 * @module middleware/corsConfig
 */

const logger = require('../utils/logger');

/**
 * Get CORS middleware configuration
 * @returns {Object} CORS options for Express cors middleware
 */
function getCorsConfig() {
  // Base allowed origins
  const baseOrigins = [
    // Development servers
    'http://localhost:3000',
    'http://localhost:3001',
    'http://localhost:8080',
    'http://localhost:8081',
    'http://127.0.0.1:3000',
    'http://127.0.0.1:3001',

    // Mobile apps (Capacitor, React Native)
    'capacitor://localhost',
    'http://localhost',
    'ionic://localhost',

    // Desktop apps (Tauri, Electron)
    'tauri://localhost',
    'http://tauri.localhost',
    'electron://localhost',

    // File protocol for local testing
    'file://'
  ];

  // Add custom origins from environment
  const envOrigins = process.env.ALLOWED_ORIGINS
    ? process.env.ALLOWED_ORIGINS.split(',').map(o => o.trim()).filter(Boolean)
    : [];

  const allowedOrigins = [...baseOrigins, ...envOrigins];

  logger.info('CORS configured', {
    totalOrigins: allowedOrigins.length,
    customOrigins: envOrigins.length
  });

  return {
    origin: function (origin, callback) {
      // Allow requests with no origin (mobile apps, Postman, curl, server-to-server)
      if (!origin) {
        return callback(null, true);
      }

      // Check if origin is in allowed list
      const isAllowed = allowedOrigins.some(allowed => {
        if (allowed === '*') return true;
        if (origin === allowed) return true;
        if (allowed.endsWith('*')) {
          // Wildcard matching (e.g., "https://*.vfootball.com")
          const pattern = allowed.replace('*', '.*');
          const regex = new RegExp(`^${pattern}$`);
          return regex.test(origin);
        }
        return false;
      });

      if (isAllowed) {
        callback(null, true);
      } else {
        logger.warn('CORS blocked origin', { origin });
        callback(new Error(`Origin ${origin} not allowed by CORS policy`));
      }
    },
    credentials: true,
    optionsSuccessStatus: 200,
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS', 'HEAD'],
    allowedHeaders: [
      'Content-Type',
      'Authorization',
      'X-API-Key',
      'X-Client-Type',
      'X-Client-Version',
      'X-Admin-Token',
      'X-Requested-With',
      'Accept',
      'Origin'
    ],
    exposedHeaders: [
      'X-Total-Count',
      'X-Page',
      'X-Per-Page',
      'X-RateLimit-Limit',
      'X-RateLimit-Remaining',
      'X-RateLimit-Reset'
    ],
    maxAge: 86400 // 24 hours
  };
}

/**
 * Get list of allowed origins for documentation
 * @returns {Array<string>} Allowed origins
 */
function getAllowedOrigins() {
  const config = getCorsConfig();
  // This is a simplified version - actual origin check is done by the callback
  return process.env.ALLOWED_ORIGINS
    ? process.env.ALLOWED_ORIGINS.split(',').map(o => o.trim())
    : [];
}

module.exports = {
  getCorsConfig,
  getAllowedOrigins
};
