/**
 * Admin Authentication Middleware
 * JWT-based authentication for multi-frontend compatibility
 * @module middleware/adminAuth
 */

const authService = require('../services/authService');
const ApiError = require('../utils/ApiError');
const logger = require('../utils/logger');

/**
 * Authenticate admin using JWT token
 * Supports multiple authentication methods for backward compatibility:
 * 1. Authorization: Bearer <token> (recommended)
 * 2. X-Admin-Token header (legacy)
 * 3. Cookie: adminToken (legacy, browser only)
 */
function authenticateAdmin(req, res, next) {
  // Extract token from multiple sources
  let token = null;

  // Method 1: Authorization header (Bearer token) - RECOMMENDED
  if (req.headers.authorization && req.headers.authorization.startsWith('Bearer ')) {
    token = req.headers.authorization.substring(7);
  }
  // Method 2: X-Admin-Token header (legacy support)
  else if (req.headers['x-admin-token']) {
    token = req.headers['x-admin-token'];
  }
  // Method 3: Cookie (legacy, browser only)
  else if (req.cookies && req.cookies.adminToken) {
    token = req.cookies.adminToken;
  }

  if (!token) {
    logger.warn('Admin authentication attempt without token', {
      path: req.path,
      ip: req.ip
    });
    return next(ApiError.unauthorized('Authentication required. Please provide a valid token.'));
  }

  // Verify JWT token
  const decoded = authService.verifyToken(token);

  if (!decoded || decoded.role !== 'admin') {
    logger.warn('Invalid admin token attempt', {
      path: req.path,
      ip: req.ip,
      hasToken: !!token
    });
    return next(ApiError.forbidden('Invalid or expired authentication token'));
  }

  // Attach admin info to request
  req.admin = {
    authenticated: true,
    role: decoded.role,
    permissions: decoded.permissions || [],
    tokenExpiry: decoded.exp * 1000 // Convert to milliseconds
  };

  logger.debug('Admin authenticated', {
    path: req.path,
    permissions: req.admin.permissions
  });

  next();
}

/**
 * Check if admin has specific permission
 * @param {string} permission - Required permission
 * @returns {Function} Express middleware
 */
function requirePermission(permission) {
  return function (req, res, next) {
    if (!req.admin || !req.admin.authenticated) {
      return next(ApiError.unauthorized('Authentication required'));
    }

    if (!req.admin.permissions.includes(permission)) {
      logger.warn('Permission denied', {
        required: permission,
        has: req.admin.permissions,
        path: req.path
      });
      return next(ApiError.forbidden(`Permission '${permission}' required`));
    }

    next();
  };
}

/**
 * Log admin requests
 * Use for audit trail
 */
function logAdminRequest(req, res, next) {
  logger.info('Admin request', {
    method: req.method,
    path: req.path,
    ip: req.ip,
    admin: req.admin?.authenticated ? 'authenticated' : 'unauthenticated'
  });
  next();
}

/**
 * Validate admin token and return info
 * Utility function for checking token status
 * @param {string} token - JWT token
 * @returns {Object|null} Token info or null
 */
function validateAdminToken(token) {
  if (!token) return null;

  const decoded = authService.verifyToken(token);

  if (!decoded || decoded.role !== 'admin') {
    return null;
  }

  return {
    valid: true,
    role: decoded.role,
    permissions: decoded.permissions,
    expiresAt: decoded.exp * 1000
  };
}

module.exports = {
  authenticateAdmin,
  requirePermission,
  logAdminRequest,
  validateAdminToken
};
