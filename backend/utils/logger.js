/**
 * Professional Logger using Winston
 * Replaces console.log for production-grade logging
 * @module utils/logger
 */

const winston = require('winston');
const DailyRotateFile = require('winston-daily-rotate-file');
const path = require('path');
const fs = require('fs');

// Ensure logs directory exists
const logsDir = path.join(__dirname, '../logs');
if (!fs.existsSync(logsDir)) {
  fs.mkdirSync(logsDir, { recursive: true });
}

// Custom format for console output
const consoleFormat = winston.format.combine(
  winston.format.colorize(),
  winston.format.timestamp({ format: 'HH:mm:ss' }),
  winston.format.printf(({ timestamp, level, message, ...metadata }) => {
    let msg = `${timestamp} [${level}]: ${message}`;

    // Add metadata if present
    if (Object.keys(metadata).length > 0) {
      msg += ` ${JSON.stringify(metadata)}`;
    }

    return msg;
  })
);

// Custom format for file output
const fileFormat = winston.format.combine(
  winston.format.timestamp(),
  winston.format.errors({ stack: true }),
  winston.format.json()
);

// Create the logger
const logger = winston.createLogger({
  level: process.env.LOG_LEVEL || 'info',
  format: fileFormat,
  defaultMeta: {
    service: 'vfootball-backend',
    version: process.env.npm_package_version || '1.0.0'
  },
  transports: [
    // Write all logs to daily rotating files
    new DailyRotateFile({
      filename: path.join(logsDir, 'app-%DATE%.log'),
      datePattern: 'YYYY-MM-DD',
      maxSize: '20m',
      maxFiles: '14d',
      level: 'info'
    }),

    // Write errors to separate file
    new DailyRotateFile({
      filename: path.join(logsDir, 'error-%DATE%.log'),
      datePattern: 'YYYY-MM-DD',
      maxSize: '20m',
      maxFiles: '30d',
      level: 'error'
    })
  ]
});

// In development, also log to console with colors
if (process.env.NODE_ENV !== 'production') {
  logger.add(new winston.transports.Console({
    format: consoleFormat,
    level: 'debug'
  }));
}

// Helper methods for common logging patterns
logger.api = (method, path, statusCode, duration) => {
  logger.info('API Request', {
    method,
    path,
    statusCode,
    duration: `${duration}ms`
  });
};

logger.stream = (action, channelId, details = {}) => {
  logger.info(`Stream ${action}`, {
    channelId,
    ...details
  });
};

logger.provider = (provider, action, details = {}) => {
  logger.info(`Provider: ${provider}`, {
    action,
    ...details
  });
};

logger.match = (matchId, action, details = {}) => {
  logger.info(`Match ${matchId}`, {
    action,
    ...details
  });
};

module.exports = logger;
