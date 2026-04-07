/**
 * Stream Token Manager
 * Generates and validates secure tokens for HLS master playlists
 * One token per channel, shared by all users, expires after 24 hours
 */

const crypto = require('crypto');

class StreamTokenManager {
  constructor() {
    // Map: token → {channelId, channelName, masterPlaylistPath, createdAt, expiresAt}
    this.tokens = new Map();

    // Map: channelId → token (for quick lookup)
    this.channelTokens = new Map();

    // Token lifetime: Until next midnight (like competitor service)
    this.TOKEN_LIFETIME_MS = 24 * 60 * 60 * 1000; // Fallback: 24 hours

    // Cleanup expired tokens every hour
    this.startCleanupTimer();

    // Schedule midnight token reset (daily expiration)
    this.startMidnightReset();
  }

  /**
   * Generate a new token for a channel
   * @param {string} channelId - Unique channel identifier
   * @param {string} channelName - Channel display name
   * @param {string} masterPlaylistPath - Path to master M3U8 file
   * @returns {string} UUID token
   */
  generateToken(channelId, channelName, masterPlaylistPath) {
    // Check if channel already has a valid token
    const existingToken = this.channelTokens.get(channelId);
    if (existingToken) {
      const tokenInfo = this.tokens.get(existingToken);
      if (tokenInfo && new Date() < tokenInfo.expiresAt) {
        console.log(`♻️  Reusing existing token for ${channelName}`);
        return existingToken;
      }
    }

    // Generate new UUID token
    const token = crypto.randomUUID();
    const now = new Date();
    const expiresAt = this.getNextMidnight();

    // Store token mapping
    this.tokens.set(token, {
      channelId,
      channelName,
      masterPlaylistPath,
      createdAt: now,
      expiresAt
    });

    // Store channel-to-token mapping
    this.channelTokens.set(channelId, token);

    console.log(`🔑 Generated token for ${channelName}: ${token.substring(0, 8)}... (expires ${expiresAt.toLocaleTimeString()})`);

    return token;
  }

  /**
   * Validate a token and return its information
   * @param {string} token - Token to validate
   * @returns {Object|null} Token info or null if invalid/expired
   */
  validateToken(token) {
    const tokenInfo = this.tokens.get(token);

    if (!tokenInfo) {
      console.log(`❌ Token not found: ${token.substring(0, 8)}...`);
      return null;
    }

    // Check if expired
    if (new Date() > tokenInfo.expiresAt) {
      console.log(`⏰ Token expired for ${tokenInfo.channelName}`);
      this.tokens.delete(token);
      this.channelTokens.delete(tokenInfo.channelId);
      return null;
    }

    return tokenInfo;
  }

  /**
   * Get token for a specific channel (if exists and valid)
   * @param {string} channelId - Channel identifier
   * @returns {string|null} Token or null
   */
  getTokenForChannel(channelId) {
    const token = this.channelTokens.get(channelId);
    if (!token) return null;

    // Validate it's not expired
    const tokenInfo = this.validateToken(token);
    return tokenInfo ? token : null;
  }

  /**
   * Remove a token manually
   * @param {string} token - Token to revoke
   */
  revokeToken(token) {
    const tokenInfo = this.tokens.get(token);
    if (tokenInfo) {
      this.tokens.delete(token);
      this.channelTokens.delete(tokenInfo.channelId);
      console.log(`🚫 Revoked token for ${tokenInfo.channelName}`);
    }
  }

  /**
   * Clean up expired tokens
   */
  cleanupExpired() {
    const now = new Date();
    let cleanedCount = 0;

    for (const [token, tokenInfo] of this.tokens.entries()) {
      if (now > tokenInfo.expiresAt) {
        this.tokens.delete(token);
        this.channelTokens.delete(tokenInfo.channelId);
        cleanedCount++;
      }
    }

    if (cleanedCount > 0) {
      console.log(`🧹 Cleaned up ${cleanedCount} expired tokens`);
    }
  }

  /**
   * Start automatic cleanup timer (runs every hour)
   */
  startCleanupTimer() {
    setInterval(() => {
      this.cleanupExpired();
    }, 60 * 60 * 1000); // Every hour
  }

  /**
   * Calculate next midnight (00:00:00)
   * @returns {Date} Next midnight date
   */
  getNextMidnight() {
    const now = new Date();
    const midnight = new Date(now);
    midnight.setHours(24, 0, 0, 0); // Set to next midnight
    return midnight;
  }

  /**
   * Calculate milliseconds until next midnight
   * @returns {number} Milliseconds until midnight
   */
  getTimeUntilMidnight() {
    const now = new Date();
    const midnight = this.getNextMidnight();
    return midnight.getTime() - now.getTime();
  }

  /**
   * Start midnight reset scheduler
   * Clears all tokens at midnight daily (like competitor service)
   */
  startMidnightReset() {
    const scheduleNextReset = () => {
      const delay = this.getTimeUntilMidnight();
      const midnight = this.getNextMidnight();

      console.log(`🌙 Scheduled midnight token reset at ${midnight.toLocaleString()}`);

      setTimeout(() => {
        const tokenCount = this.tokens.size;
        const channelCount = this.channelTokens.size;

        // Clear all tokens at midnight
        this.tokens.clear();
        this.channelTokens.clear();

        console.log(`🌅 Midnight reset: Cleared ${tokenCount} tokens for ${channelCount} channels`);

        // Schedule next midnight reset
        scheduleNextReset();
      }, delay);
    };

    // Start the recurring midnight reset
    scheduleNextReset();
  }

  /**
   * Get statistics
   */
  getStats() {
    return {
      totalTokens: this.tokens.size,
      channels: this.channelTokens.size,
      tokens: Array.from(this.tokens.values()).map(t => ({
        channelName: t.channelName,
        createdAt: t.createdAt,
        expiresAt: t.expiresAt,
        expiresIn: Math.round((t.expiresAt - new Date()) / 1000 / 60) + ' minutes'
      }))
    };
  }
}

// Create singleton instance
const streamTokenManager = new StreamTokenManager();

module.exports = streamTokenManager;
