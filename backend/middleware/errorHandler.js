/**
 * Global Error Handler Middleware
 * Converts all errors to standardized API format
 * @module middleware/errorHandler
 */

const ApiError = require('../utils/ApiError');
const logger = require('../utils/logger');

/**
 * Global error handling middleware
 * Must be the LAST middleware in the chain
 * @param {Error} err - Error object
 * @param {Object} req - Express request
 * @param {Object} res - Express response
 * @param {Function} next - Express next function
 */
function errorHandler(err, req, res, next) {
  // Log error details
  logger.error('Request error', {
    error: err.message,
    stack: process.env.NODE_ENV === 'development' ? err.stack : undefined,
    path: req.path,
    method: req.method,
    ip: req.ip,
    client: req.client?.name || 'unknown',
    statusCode: err.statusCode || 500
  });

  // Handle ApiError instances (our custom errors)
  if (err instanceof ApiError) {
    return res.status(err.statusCode).json(err.toJSON());
  }

  // Handle validation errors (from Joi or express-validator)
  if (err.name === 'ValidationError') {
    return res.status(400).json({
      success: false,
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Invalid request data',
        details: err.details || err.errors
      },
      timestamp: new Date().toISOString()
    });
  }

  // Handle Joi validation errors
  if (err.isJoi) {
    return res.status(400).json({
      success: false,
      error: {
        code: 'VALIDATION_ERROR',
        message: err.details[0].message,
        details: err.details.map(d => ({
          field: d.path.join('.'),
          message: d.message,
          type: d.type
        }))
      },
      timestamp: new Date().toISOString()
    });
  }

  // Handle CORS errors
  if (err.message && err.message.includes('Not allowed by CORS')) {
    return res.status(403).json({
      success: false,
      error: {
        code: 'CORS_ERROR',
        message: 'Origin not allowed by CORS policy',
        details: {
          origin: req.headers.origin,
          suggestion: 'Contact support to whitelist your domain'
        }
      },
      timestamp: new Date().toISOString()
    });
  }

  // Handle JWT errors
  if (err.name === 'JsonWebTokenError') {
    return res.status(401).json({
      success: false,
      error: {
        code: 'INVALID_TOKEN',
        message: 'Invalid authentication token'
      },
      timestamp: new Date().toISOString()
    });
  }

  if (err.name === 'TokenExpiredError') {
    return res.status(401).json({
      success: false,
      error: {
        code: 'TOKEN_EXPIRED',
        message: 'Authentication token has expired',
        details: {
          expiredAt: err.expiredAt
        }
      },
      timestamp: new Date().toISOString()
    });
  }

  // Handle Mongoose/MongoDB errors
  if (err.name === 'CastError') {
    return res.status(400).json({
      success: false,
      error: {
        code: 'INVALID_ID',
        message: `Invalid ${err.path}: ${err.value}`
      },
      timestamp: new Date().toISOString()
    });
  }

  if (err.code === 11000) {
    return res.status(409).json({
      success: false,
      error: {
        code: 'DUPLICATE_ENTRY',
        message: 'Resource already exists',
        details: err.keyValue
      },
      timestamp: new Date().toISOString()
    });
  }

  // Handle multer file upload errors
  if (err.name === 'MulterError') {
    return res.status(400).json({
      success: false,
      error: {
        code: 'FILE_UPLOAD_ERROR',
        message: err.message
      },
      timestamp: new Date().toISOString()
    });
  }

  // Handle axios/request errors
  if (err.isAxiosError) {
    return res.status(err.response?.status || 502).json({
      success: false,
      error: {
        code: 'EXTERNAL_API_ERROR',
        message: 'External service error',
        details: {
          service: err.config?.url,
          status: err.response?.status
        }
      },
      timestamp: new Date().toISOString()
    });
  }

  // Default to 500 internal server error
  const statusCode = err.statusCode || 500;
  const message = process.env.NODE_ENV === 'production'
    ? 'An unexpected error occurred'
    : err.message;

  res.status(statusCode).json({
    success: false,
    error: {
      code: 'INTERNAL_ERROR',
      message,
      ...(process.env.NODE_ENV === 'development' && {
        details: {
          stack: err.stack,
          name: err.name
        }
      })
    },
    timestamp: new Date().toISOString()
  });
}

/**
 * 404 Not Found handler
 * Use before error handler for undefined routes
 */
function notFoundHandler(req, res) {
  logger.warn('Route not found', {
    path: req.path,
    method: req.method,
    ip: req.ip
  });

  res.status(404).json({
    success: false,
    error: {
      code: 'ROUTE_NOT_FOUND',
      message: `Cannot ${req.method} ${req.path}`,
      details: {
        method: req.method,
        path: req.path,
        suggestion: 'Check API documentation at /api/docs'
      }
    },
    timestamp: new Date().toISOString()
  });
}

module.exports = {
  errorHandler,
  notFoundHandler
};
