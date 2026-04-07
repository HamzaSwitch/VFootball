/**
 * Authentication Service
 * Handles JWT token generation and validation
 * Supports multi-frontend authentication
 * @module services/authService
 */

const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const logger = require('../utils/logger');

class AuthService {
  constructor() {
    // Validate required environment variables
    this.jwtSecret = process.env.JWT_SECRET;
    if (!this.jwtSecret) {
      throw new Error('JWT_SECRET must be set in environment variables');
    }

    this.adminSecret = process.env.ADMIN_SECRET;
    if (!this.adminSecret) {
      throw new Error('ADMIN_SECRET must be set in environment variables');
    }

    // Hash admin password on startup for secure comparison
    this.adminPasswordHash = bcrypt.hashSync(this.adminSecret, 10);

    logger.info('AuthService initialized');
  }

  /**
   * Generate JWT token
   * @param {Object} payload - Token payload
   * @param {string} [expiresIn='24h'] - Token expiry time
   * @returns {string} JWT token
   */
  generateToken(payload, expiresIn = '24h') {
    try {
      const token = jwt.sign(
        payload,
        this.jwtSecret,
        {
          expiresIn,
          issuer: 'vfootball-api',
          audience: 'vfootball-clients'
        }
      );

      logger.debug('JWT token generated', {
        payload: { ...payload, password: undefined },
        expiresIn
      });

      return token;
    } catch (error) {
      logger.error('Failed to generate JWT token', { error: error.message });
      throw error;
    }
  }

  /**
   * Verify JWT token
   * @param {string} token - JWT token to verify
   * @returns {Object|null} Decoded payload or null if invalid
   */
  verifyToken(token) {
    try {
      const decoded = jwt.verify(token, this.jwtSecret, {
        issuer: 'vfootball-api',
        audience: 'vfootball-clients'
      });

      return decoded;
    } catch (error) {
      if (error.name === 'TokenExpiredError') {
        logger.debug('Token expired', { expiredAt: error.expiredAt });
      } else if (error.name === 'JsonWebTokenError') {
        logger.warn('Invalid token', { error: error.message });
      } else {
        logger.error('Token verification error', { error: error.message });
      }
      return null;
    }
  }

  /**
   * Validate admin password
   * Uses timing-safe comparison to prevent timing attacks
   * @param {string} password - Password to validate
   * @returns {Promise<boolean>} True if password is valid
   */
  async validateAdminPassword(password) {
    try {
      const isValid = await bcrypt.compare(password, this.adminPasswordHash);

      if (!isValid) {
        logger.warn('Invalid admin login attempt');
      }

      return isValid;
    } catch (error) {
      logger.error('Password validation error', { error: error.message });
      return false;
    }
  }

  /**
   * Generate admin JWT token
   * @param {Object} [additionalPayload={}] - Additional data to include in token
   * @returns {string} Admin JWT token
   */
  generateAdminToken(additionalPayload = {}) {
    const payload = {
      role: 'admin',
      permissions: ['read', 'write', 'admin', 'manage_providers', 'view_stats'],
      ...additionalPayload
    };

    return this.generateToken(payload, '24h');
  }

  /**
   * Generate API client token (for machine-to-machine auth)
   * @param {string} clientId - Client identifier
   * @param {string} clientType - Client type (web, mobile, desktop, tv)
   * @param {Array<string>} [permissions=[]] - Client permissions
   * @returns {string} Client JWT token
   */
  generateClientToken(clientId, clientType, permissions = []) {
    const payload = {
      role: 'client',
      clientId,
      clientType,
      permissions
    };

    return this.generateToken(payload, '30d'); // Longer expiry for API clients
  }

  /**
   * Decode token without verification (for debugging)
   * @param {string} token - JWT token
   * @returns {Object|null} Decoded token or null
   */
  decodeToken(token) {
    try {
      return jwt.decode(token, { complete: true });
    } catch (error) {
      logger.error('Token decode error', { error: error.message });
      return null;
    }
  }

  /**
   * Get token expiry time
   * @param {string} token - JWT token
   * @returns {Date|null} Expiry date or null
   */
  getTokenExpiry(token) {
    const decoded = this.decodeToken(token);
    if (decoded && decoded.payload && decoded.payload.exp) {
      return new Date(decoded.payload.exp * 1000);
    }
    return null;
  }

  /**
   * Check if token is expired
   * @param {string} token - JWT token
   * @returns {boolean} True if expired
   */
  isTokenExpired(token) {
    const expiry = this.getTokenExpiry(token);
    if (!expiry) return true;
    return expiry < new Date();
  }

  /**
   * Refresh token (generate new token from valid old token)
   * @param {string} oldToken - Current valid token
   * @returns {string|null} New token or null if old token invalid
   */
  refreshToken(oldToken) {
    const decoded = this.verifyToken(oldToken);
    if (!decoded) return null;

    // Remove JWT standard claims
    const { iat, exp, iss, aud, ...payload } = decoded;

    return this.generateToken(payload);
  }
}

// Export singleton instance
module.exports = new AuthService();
