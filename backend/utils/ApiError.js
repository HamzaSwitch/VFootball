/**
 * Standardized API Error Class
 * Provides consistent error responses across all endpoints
 * @module utils/ApiError
 */

class ApiError extends Error {
  /**
   * Create an API error
   * @param {string} code - Error code (e.g., 'NOT_FOUND', 'UNAUTHORIZED')
   * @param {string} message - Human-readable error message
   * @param {number} statusCode - HTTP status code
   * @param {Object} [details] - Additional error details
   */
  constructor(code, message, statusCode = 500, details = null) {
    super(message);
    this.code = code;
    this.statusCode = statusCode;
    this.details = details;
    this.name = 'ApiError';
    Error.captureStackTrace(this, this.constructor);
  }

  /**
   * Convert error to JSON response format
   * @returns {Object} JSON error response
   */
  toJSON() {
    return {
      success: false,
      error: {
        code: this.code,
        message: this.message,
        ...(this.details && { details: this.details })
      },
      timestamp: new Date().toISOString()
    };
  }

  // Static factory methods for common errors

  static badRequest(message = 'Bad request', details = null) {
    return new ApiError('BAD_REQUEST', message, 400, details);
  }

  static unauthorized(message = 'Authentication required') {
    return new ApiError('UNAUTHORIZED', message, 401);
  }

  static forbidden(message = 'Access denied') {
    return new ApiError('FORBIDDEN', message, 403);
  }

  static notFound(resource, id = null) {
    const message = id
      ? `${resource} with id '${id}' not found`
      : `${resource} not found`;
    return new ApiError('NOT_FOUND', message, 404, { resource, id });
  }

  static conflict(message = 'Resource conflict', details = null) {
    return new ApiError('CONFLICT', message, 409, details);
  }

  static tooManyRequests(message = 'Too many requests, please try again later') {
    return new ApiError('RATE_LIMIT_EXCEEDED', message, 429);
  }

  static internal(message = 'Internal server error') {
    return new ApiError('INTERNAL_ERROR', message, 500);
  }

  static serviceUnavailable(service = 'Service') {
    return new ApiError(
      'SERVICE_UNAVAILABLE',
      `${service} is temporarily unavailable`,
      503,
      { service }
    );
  }

  static validationError(message = 'Validation failed', errors = []) {
    return new ApiError('VALIDATION_ERROR', message, 400, { errors });
  }
}

module.exports = ApiError;
