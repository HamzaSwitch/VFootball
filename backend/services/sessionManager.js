const crypto = require('crypto');

class SessionManager {
  constructor() {
    this.sessions = new Map();
    this.sessionTimeout = 30 * 60 * 1000; // 30 minutes
    this.cleanupInterval = 5 * 60 * 1000; // 5 minutes

    // Start periodic cleanup
    setInterval(() => this.cleanExpiredSessions(), this.cleanupInterval);

    console.log('🔐 Session Manager initialized with 30-minute session timeout');
  }

  // Generate secure session token for IPTV provider
  generateSessionToken(providerId, credentials) {
    const sessionId = crypto.randomUUID();
    const tokenData = crypto.randomBytes(32).toString('hex');

    const session = {
      sessionId,
      providerId,
      credentials,
      token: tokenData,
      createdAt: Date.now(),
      expiresAt: Date.now() + this.sessionTimeout,
      lastUsed: Date.now(),
      requestCount: 0,
      isActive: true
    };

    this.sessions.set(sessionId, session);

    console.log(`🎫 Created session token for provider ${providerId}: ${sessionId.substring(0, 8)}...`);
    return { sessionId, token: tokenData };
  }

  // Validate and refresh session token
  validateSession(sessionId) {
    const session = this.sessions.get(sessionId);

    if (!session) {
      console.log(`❌ Session not found: ${sessionId?.substring(0, 8)}...`);
      return null;
    }

    if (Date.now() > session.expiresAt || !session.isActive) {
      console.log(`⏰ Session expired for provider ${session.providerId}: ${sessionId.substring(0, 8)}...`);
      this.sessions.delete(sessionId);
      return null;
    }

    // Extend session on use
    session.lastUsed = Date.now();
    session.expiresAt = Date.now() + this.sessionTimeout;
    session.requestCount++;

    console.log(`✅ Session validated for provider ${session.providerId} (request #${session.requestCount})`);
    return session;
  }

  // Get or create session for provider
  async getProviderSession(providerId, credentials) {
    // Find existing active session for this provider
    for (const [sessionId, session] of this.sessions.entries()) {
      if (session.providerId === providerId &&
          session.isActive &&
          Date.now() < session.expiresAt) {

        // Refresh session
        session.lastUsed = Date.now();
        session.expiresAt = Date.now() + this.sessionTimeout;

        console.log(`🔄 Reusing existing session for ${providerId}: ${sessionId.substring(0, 8)}...`);
        return { sessionId, token: session.token, credentials: session.credentials };
      }
    }

    // Create new session if none found
    const newSession = this.generateSessionToken(providerId, credentials);
    return { ...newSession, credentials };
  }

  // Invalidate session
  invalidateSession(sessionId, reason = 'manual') {
    const session = this.sessions.get(sessionId);
    if (session) {
      session.isActive = false;
      this.sessions.delete(sessionId);
      console.log(`🚫 Session invalidated for ${session.providerId}: ${reason}`);
      return true;
    }
    return false;
  }

  // Clean expired sessions
  cleanExpiredSessions() {
    const now = Date.now();
    let cleanedCount = 0;

    for (const [sessionId, session] of this.sessions.entries()) {
      if (now > session.expiresAt || !session.isActive) {
        this.sessions.delete(sessionId);
        cleanedCount++;
      }
    }

    if (cleanedCount > 0) {
      console.log(`🧹 Cleaned ${cleanedCount} expired sessions`);
    }
  }

  // Get session statistics
  getSessionStats() {
    const activeSessions = Array.from(this.sessions.values()).filter(s => s.isActive);
    const providerStats = {};

    activeSessions.forEach(session => {
      if (!providerStats[session.providerId]) {
        providerStats[session.providerId] = {
          sessions: 0,
          totalRequests: 0,
          oldestSession: session.createdAt
        };
      }
      providerStats[session.providerId].sessions++;
      providerStats[session.providerId].totalRequests += session.requestCount;

      if (session.createdAt < providerStats[session.providerId].oldestSession) {
        providerStats[session.providerId].oldestSession = session.createdAt;
      }
    });

    return {
      totalSessions: activeSessions.length,
      providers: Object.keys(providerStats).length,
      providerStats
    };
  }

  // Authentication helper for IPTV providers
  async authenticateProvider(providerId, credentials) {
    try {
      // Get or create session
      const sessionInfo = await this.getProviderSession(providerId, credentials);

      // Return session info for use in streaming requests
      return {
        success: true,
        sessionId: sessionInfo.sessionId,
        token: sessionInfo.token,
        credentials: sessionInfo.credentials,
        message: `Session active for ${providerId}`
      };

    } catch (error) {
      console.error(`❌ Provider authentication failed for ${providerId}:`, error.message);
      return {
        success: false,
        error: error.message
      };
    }
  }

  // Generate streaming URL with session token
  generateStreamingUrl(baseUrl, sessionId, channelName) {
    const session = this.validateSession(sessionId);
    if (!session) {
      throw new Error('Invalid or expired session');
    }

    // Add session token to streaming URL for security
    const streamUrl = new URL(baseUrl);
    streamUrl.searchParams.set('session_token', session.token);
    streamUrl.searchParams.set('session_id', sessionId);
    streamUrl.searchParams.set('channel', encodeURIComponent(channelName));
    streamUrl.searchParams.set('timestamp', Date.now());

    return streamUrl.toString();
  }
}

module.exports = SessionManager;