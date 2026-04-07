/**
 * Application Constants
 * Centralized configuration values
 * @module config/constants
 */

module.exports = {
  // API Configuration
  API_VERSION: 'v1',
  API_NAME: 'VFootball API',
  API_DESCRIPTION: 'Multi-platform football streaming platform API',

  // Cache Durations (milliseconds)
  CACHE: {
    MATCHES: 5 * 60 * 1000,           // 5 minutes
    LIVE_MATCHES: 12 * 1000,          // 12 seconds
    EPG_DATA: 24 * 60 * 60 * 1000,    // 24 hours
    STREAM: 30 * 1000,                // 30 seconds
    SEGMENT: 60 * 1000,               // 1 minute
    PROVIDER_HEALTH: 5 * 60 * 1000,   // 5 minutes
    CHANNEL_LIST: 10 * 60 * 1000      // 10 minutes
  },

  // Update Intervals (milliseconds)
  INTERVALS: {
    LIVE_UPDATE: 12 * 1000,           // 12 seconds
    CACHE_CLEANUP: 60 * 1000,         // 1 minute
    HEALTH_CHECK: 5 * 60 * 1000,      // 5 minutes
    EPG_REFRESH: 6 * 60 * 60 * 1000   // 6 hours
  },

  // Retry Configuration
  RETRY: {
    MAX_ATTEMPTS: 3,
    DELAY_MS: 3000,
    EXPONENTIAL_BACKOFF: true
  },

  // Pagination
  PAGINATION: {
    DEFAULT_LIMIT: 15,
    MAX_LIMIT: 100,
    MATCHES_PER_PAGE: 15,
    CHANNELS_PER_PAGE: 40
  },

  // API Timeouts (milliseconds)
  TIMEOUTS: {
    API_REQUEST: 30000,               // 30 seconds
    STREAM_HEALTH: 5000,              // 5 seconds
    EPG_REQUEST: 10000,               // 10 seconds
    PROVIDER_CHECK: 3000              // 3 seconds
  },

  // FFmpeg Configuration
  FFMPEG: {
    MAX_CONCURRENT_STREAMS: 10,
    SEGMENT_DURATION: 4,              // seconds
    PLAYLIST_SIZE: 5,                 // segments
    BUFFER_SIZE: 8192,                // bytes
    CLEANUP_INTERVAL: 5 * 60 * 1000,  // 5 minutes
    INACTIVE_TIMEOUT: 2 * 60 * 1000,  // 2 minutes
    MAX_RESTART_ATTEMPTS: 5
  },

  // Authentication
  AUTH: {
    JWT_EXPIRY: '24h',
    ADMIN_SESSION_DURATION: 24 * 60 * 60 * 1000,  // 24 hours
    API_KEY_ROTATION_DAYS: 90,
    PASSWORD_MIN_LENGTH: 8
  },

  // Rate Limiting (per 15 minutes)
  RATE_LIMITS: {
    PUBLIC: 20,
    WEB: 100,
    MOBILE: 200,
    DESKTOP: 150,
    TV: 80,
    ADMIN: 50,
    AUTH: 5
  },

  // Provider Configuration
  PROVIDERS: {
    MAX_FAILURES: 3,
    FAILURE_TIMEOUT: 5 * 60 * 1000,   // 5 minutes
    HEALTH_CHECK_INTERVAL: 30 * 60 * 1000  // 30 minutes
  },

  // Stream Quality Tiers
  QUALITY: {
    SD: { label: 'SD', minBitrate: 500000 },
    HD: { label: 'HD', minBitrate: 2000000 },
    FHD: { label: 'FHD', minBitrate: 5000000 },
    UHD_4K: { label: '4K', minBitrate: 15000000 },
    UHD_8K: { label: '8K', minBitrate: 50000000 }
  },

  // Match Status
  MATCH_STATUS: {
    NOT_STARTED: 'NS',
    FIRST_HALF: '1H',
    HALF_TIME: 'HT',
    SECOND_HALF: '2H',
    EXTRA_TIME: 'ET',
    PENALTY: 'P',
    FINISHED: 'FT',
    POSTPONED: 'PST',
    CANCELLED: 'CANC',
    ABANDONED: 'ABD',
    LIVE: 'LIVE'
  },

  // HTTP Status Codes
  HTTP: {
    OK: 200,
    CREATED: 201,
    NO_CONTENT: 204,
    BAD_REQUEST: 400,
    UNAUTHORIZED: 401,
    FORBIDDEN: 403,
    NOT_FOUND: 404,
    CONFLICT: 409,
    TOO_MANY_REQUESTS: 429,
    INTERNAL_ERROR: 500,
    SERVICE_UNAVAILABLE: 503
  },

  // Supported Languages
  LANGUAGES: {
    EN: 'English',
    ES: 'Spanish',
    FR: 'French',
    DE: 'German',
    IT: 'Italian',
    PT: 'Portuguese',
    AR: 'Arabic',
    TR: 'Turkish'
  },

  // Feature Flags
  FEATURES: {
    ENABLE_STREAM_HEALTH_CHECK: true,
    ENABLE_ANALYTICS: false,
    ENABLE_CACHE_WARMING: true,
    ENABLE_EPG_AUTO_INDEX: true,
    ENABLE_PROVIDER_FAILOVER: true
  }
};
