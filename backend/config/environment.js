/**
 * Environment Configuration
 * Validates and exports environment variables
 * @module config/environment
 */

const logger = require('../utils/logger');

/**
 * Validate required environment variables
 * @throws {Error} If required variables are missing
 */
function validateEnvironment() {
  const required = [
    'JWT_SECRET',
    'ADMIN_SECRET',
    'API_FOOTBALL_KEY'
  ];

  const missing = required.filter(key => !process.env[key]);

  if (missing.length > 0) {
    throw new Error(`Missing required environment variables: ${missing.join(', ')}`);
  }

  logger.info('Environment validated successfully');
}

/**
 * Get environment configuration
 * @returns {Object} Environment configuration
 */
function getConfig() {
  return {
    // Application
    nodeEnv: process.env.NODE_ENV || 'development',
    port: parseInt(process.env.PORT, 10) || 5001,
    host: process.env.HOST || 'localhost',

    // API
    apiVersion: 'v1',
    corsOrigins: process.env.ALLOWED_ORIGINS?.split(',').map(o => o.trim()) || [],
    frontendUrl: process.env.FRONTEND_URL || 'http://localhost:3000',

    // Authentication
    jwtSecret: process.env.JWT_SECRET,
    adminSecret: process.env.ADMIN_SECRET,

    // API Keys (Frontend Authentication)
    apiKeys: {
      web: process.env.WEB_API_KEY,
      mobile: process.env.MOBILE_API_KEY,
      desktop: process.env.DESKTOP_API_KEY,
      tv: process.env.TV_API_KEY
    },

    // External APIs
    apiFootball: {
      key: process.env.API_FOOTBALL_KEY,
      baseUrl: 'https://v3.football.api-sports.io'
    },

    // EPG Configuration
    epg: {
      baseUrl: 'https://epg.pw/api',
      skipIndexOnStartup: process.env.SKIP_EPG_INDEX_ON_STARTUP === 'true',
      maxAgeDays: parseInt(process.env.EPG_INDEX_MAX_AGE_DAYS, 10) || 7
    },

    // FFmpeg
    ffmpeg: {
      path: process.env.FFMPEG_PATH || '/usr/bin/ffmpeg',
      maxConcurrent: parseInt(process.env.FFMPEG_MAX_CONCURRENT, 10) || 10,
      outputDir: process.env.FFMPEG_OUTPUT_DIR || './data/restream-output'
    },

    // Providers
    providers: {
      maxFailures: parseInt(process.env.PROVIDER_MAX_FAILURES, 10) || 3,
      failureTimeout: parseInt(process.env.PROVIDER_FAILURE_TIMEOUT, 10) || 5,
      healthCheckInterval: parseInt(process.env.PROVIDER_HEALTH_CHECK, 10) || 30
    },

    // Matches
    matches: {
      cacheMinutes: parseInt(process.env.MATCHES_CACHE_MINUTES, 10) || 30,
      updateInterval: parseInt(process.env.MATCHES_UPDATE_INTERVAL, 10) || 12000,
      apiTimeout: parseInt(process.env.MATCHES_API_TIMEOUT, 10) || 30000
    },

    // Logging
    logLevel: process.env.LOG_LEVEL || 'info',

    // Feature Flags
    features: {
      enableAnalytics: process.env.ENABLE_ANALYTICS === 'true',
      enableStreamScraping: process.env.ENABLE_STREAM_SCRAPING === 'true',
      testMode: process.env.TEST_MODE === 'true'
    }
  };
}

/**
 * Check if running in production
 * @returns {boolean} True if production
 */
function isProduction() {
  return process.env.NODE_ENV === 'production';
}

/**
 * Check if running in development
 * @returns {boolean} True if development
 */
function isDevelopment() {
  return process.env.NODE_ENV === 'development' || !process.env.NODE_ENV;
}

/**
 * Check if running in test mode
 * @returns {boolean} True if test
 */
function isTest() {
  return process.env.NODE_ENV === 'test';
}

// Validate on module load
try {
  validateEnvironment();
} catch (error) {
  console.error('❌ Environment validation failed:', error.message);
  process.exit(1);
}

module.exports = {
  validateEnvironment,
  getConfig,
  isProduction,
  isDevelopment,
  isTest,
  config: getConfig()
};
