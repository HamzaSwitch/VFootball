const ffmpeg = require('fluent-ffmpeg');
const fs = require('fs');
const path = require('path');
const EventEmitter = require('events');
const ffmpegConfig = require('../config/ffmpegConfig');

/**
 * FFmpeg-based IPTV Restreaming Service
 * Handles concurrent restreaming from IPTV providers to HLS output
 * Solves provider blocking, connection limits, and synchronization issues
 */
class RestreamService extends EventEmitter {
  constructor() {
    super();

    // Set FFmpeg path
    ffmpeg.setFfmpegPath(ffmpegConfig.ffmpegPath);

    // Active restreams Map: channelId -> restreamSession
    this.activeStreams = new Map();

    // Metrics tracking
    this.metrics = {
      totalStarted: 0,
      totalStopped: 0,
      totalErrors: 0,
      activeSessions: 0
    };

    // Initialize cleanup interval
    this.startCleanupInterval();

    // Initialize daily midnight cleanup
    this.scheduleMidnightCleanup();

    console.log('🎬 Restream Service initialized');
    console.log(`📊 Max concurrent streams: ${ffmpegConfig.maxConcurrentStreams}`);
  }

  /**
   * Start restreaming a channel from IPTV provider
   * @param {string} channelId - Unique channel identifier
   * @param {string} sourceUrl - IPTV provider M3U8 URL
   * @param {object} options - Additional options (channelName, quality, etc.)
   * @returns {Promise<object>} Restream session info
   */
  async startRestream(channelId, sourceUrl, options = {}) {
    try {
      // Check if already restreaming
      if (this.activeStreams.has(channelId)) {
        console.log(`♻️ Restream already active for ${channelId}`);
        const existing = this.activeStreams.get(channelId);
        existing.lastAccessed = Date.now();
        return existing;
      }

      // Check concurrent limit
      if (this.activeStreams.size >= ffmpegConfig.maxConcurrentStreams) {
        // Try to stop oldest inactive stream
        const stopped = this.stopOldestInactiveStream();
        if (!stopped) {
          throw new Error(`Maximum concurrent streams (${ffmpegConfig.maxConcurrentStreams}) reached`);
        }
      }

      console.log(`🚀 Starting restream for ${channelId}`);
      console.log(`📡 Source: ${sourceUrl.substring(0, 50)}...`);

      // Create output directory for this channel
      const outputDir = path.join(ffmpegConfig.outputDir, channelId);
      if (!fs.existsSync(outputDir)) {
        fs.mkdirSync(outputDir, { recursive: true });
      }

      const playlistPath = path.join(outputDir, 'playlist.m3u8');

      // Create FFmpeg command
      const command = ffmpeg(sourceUrl)
        .inputOptions(ffmpegConfig.inputOptions)
        .outputOptions([
          ...ffmpegConfig.outputOptions,
          `-hls_segment_filename`, path.join(outputDir, 'segment_%03d.ts')
        ])
        .output(playlistPath)
        .on('start', (commandLine) => {
          console.log(`▶️ FFmpeg started for ${channelId}`);
          console.log(`🔧 Command: ${commandLine.substring(0, 100)}...`);
        })
        .on('progress', (progress) => {
          if (this.activeStreams.has(channelId)) {
            const stream = this.activeStreams.get(channelId);
            stream.progress = progress;
            stream.lastProgress = Date.now();

            // Log every 30 seconds
            if (Date.now() - stream.lastLog > 30000) {
              console.log(`📊 ${channelId}: ${progress.timemark || 'N/A'} | ${progress.currentFps || 0} fps`);
              stream.lastLog = Date.now();
            }
          }
        })
        .on('error', (err, stdout, stderr) => {
          console.error(`❌ FFmpeg error for ${channelId}: ${err.message}`);

          if (this.activeStreams.has(channelId)) {
            const stream = this.activeStreams.get(channelId);
            stream.status = 'error';
            stream.error = err.message;
            stream.errorTime = Date.now();

            // Auto-restart on certain errors
            if (this.shouldAutoRestart(err.message, stream)) {
              console.log(`🔄 Auto-restarting stream ${channelId}...`);
              setTimeout(() => {
                this.restartRestream(channelId);
              }, 5000);
            } else {
              // Stop and clean up
              this.stopRestream(channelId);
            }
          }

          this.metrics.totalErrors++;
          this.emit('error', { channelId, error: err.message });
        })
        .on('end', () => {
          console.log(`⏹️ FFmpeg ended for ${channelId}`);

          if (this.activeStreams.has(channelId)) {
            const stream = this.activeStreams.get(channelId);

            // If not manually stopped, it might be a provider disconnect
            if (stream.status === 'running') {
              console.log(`🔄 Provider disconnected for ${channelId}, restarting...`);
              setTimeout(() => {
                this.restartRestream(channelId);
              }, 3000);
            }
          }
        });

      // Start the stream
      command.run();

      // Store session info
      const session = {
        channelId,
        sourceUrl,
        playlistPath,
        outputDir,
        command,
        status: 'running',
        startTime: Date.now(),
        lastAccessed: Date.now(),
        lastProgress: Date.now(),
        lastLog: Date.now(),
        progress: null,
        error: null,
        restartCount: 0,
        options: options || {}
      };

      this.activeStreams.set(channelId, session);
      this.metrics.totalStarted++;
      this.metrics.activeSessions = this.activeStreams.size;

      this.emit('started', { channelId });

      // Wait a moment for playlist to be generated
      await this.waitForPlaylist(playlistPath, 15000);

      return session;

    } catch (error) {
      console.error(`❌ Failed to start restream for ${channelId}:`, error.message);
      this.metrics.totalErrors++;
      throw error;
    }
  }

  /**
   * Stop restreaming a channel
   * @param {string} channelId - Channel to stop
   * @returns {boolean} Success status
   */
  stopRestream(channelId) {
    if (!this.activeStreams.has(channelId)) {
      console.log(`⚠️ No active restream for ${channelId}`);
      return false;
    }

    try {
      const stream = this.activeStreams.get(channelId);
      console.log(`🛑 Stopping restream for ${channelId}`);

      // Stop FFmpeg process
      if (stream.command) {
        stream.command.kill('SIGKILL');
      }

      // Update status
      stream.status = 'stopped';

      // Clean up files (optional - done by cleanup interval)
      // this.cleanupStreamFiles(channelId);

      this.activeStreams.delete(channelId);
      this.metrics.totalStopped++;
      this.metrics.activeSessions = this.activeStreams.size;

      this.emit('stopped', { channelId });

      return true;
    } catch (error) {
      console.error(`❌ Error stopping restream ${channelId}:`, error.message);
      return false;
    }
  }

  /**
   * Restart a restream (on error or disconnect)
   * @param {string} channelId - Channel to restart
   * @returns {Promise<object>} New session info
   */
  async restartRestream(channelId) {
    if (!this.activeStreams.has(channelId)) {
      console.log(`⚠️ Cannot restart ${channelId}, not in active streams`);
      return null;
    }

    const stream = this.activeStreams.get(channelId);

    // Check restart limit
    if (stream.restartCount >= 5) {
      console.log(`❌ Max restart limit reached for ${channelId}, stopping permanently`);
      this.stopRestream(channelId);
      return null;
    }

    console.log(`🔄 Restarting restream for ${channelId} (attempt ${stream.restartCount + 1})`);

    const sourceUrl = stream.sourceUrl;
    const options = stream.options;

    // Stop current stream
    this.stopRestream(channelId);

    // Wait a moment before restarting
    await new Promise(resolve => setTimeout(resolve, 2000));

    // Start new stream
    const newSession = await this.startRestream(channelId, sourceUrl, options);
    newSession.restartCount = stream.restartCount + 1;

    return newSession;
  }

  /**
   * Get restream status
   * @param {string} channelId - Channel to check
   * @returns {object|null} Stream info or null
   */
  getStreamStatus(channelId) {
    if (!this.activeStreams.has(channelId)) {
      return null;
    }

    const stream = this.activeStreams.get(channelId);
    return {
      channelId: stream.channelId,
      status: stream.status,
      uptime: Date.now() - stream.startTime,
      playlistPath: stream.playlistPath,
      progress: stream.progress,
      error: stream.error,
      restartCount: stream.restartCount
    };
  }

  /**
   * Get all active streams
   * @returns {Array} List of active stream info
   */
  getAllStreams() {
    return Array.from(this.activeStreams.values()).map(stream => ({
      channelId: stream.channelId,
      status: stream.status,
      uptime: Date.now() - stream.startTime,
      lastAccessed: stream.lastAccessed,
      restartCount: stream.restartCount
    }));
  }

  /**
   * Update last accessed time (keep stream alive)
   * @param {string} channelId - Channel being accessed
   */
  touchStream(channelId) {
    if (this.activeStreams.has(channelId)) {
      this.activeStreams.get(channelId).lastAccessed = Date.now();
    }
  }

  /**
   * Wait for playlist file to be created
   * @param {string} playlistPath - Path to M3U8 file
   * @param {number} timeout - Max wait time in ms
   * @returns {Promise<boolean>} Success status
   */
  async waitForPlaylist(playlistPath, timeout = 10000) {
    const startTime = Date.now();

    while (Date.now() - startTime < timeout) {
      if (fs.existsSync(playlistPath)) {
        const stats = fs.statSync(playlistPath);
        if (stats.size > 0) {
          console.log(`✅ Playlist ready: ${playlistPath}`);
          return true;
        }
      }
      await new Promise(resolve => setTimeout(resolve, 500));
    }

    console.warn(`⚠️ Playlist not ready within timeout: ${playlistPath}`);
    return false;
  }

  /**
   * Determine if stream should auto-restart
   * @param {string} errorMessage - FFmpeg error message
   * @param {object} stream - Stream session
   * @returns {boolean} Should restart
   */
  shouldAutoRestart(errorMessage, stream) {
    // Restart on network/connection errors
    const restartableErrors = [
      'Connection refused',
      'Connection reset',
      'Timeout',
      'Server returned 404',
      'Server returned 503',
      'End of file',
      'Input/output error'
    ];

    const shouldRestart = restartableErrors.some(err =>
      errorMessage.toLowerCase().includes(err.toLowerCase())
    );

    // Don't restart if already restarted too many times
    if (stream.restartCount >= 5) {
      return false;
    }

    return shouldRestart;
  }

  /**
   * Stop oldest inactive stream to free up slot
   * @returns {boolean} Success status
   */
  stopOldestInactiveStream() {
    const now = Date.now();
    let oldest = null;
    let oldestTime = now;

    for (const [channelId, stream] of this.activeStreams) {
      if (stream.lastAccessed < oldestTime) {
        oldest = channelId;
        oldestTime = stream.lastAccessed;
      }
    }

    if (oldest && (now - oldestTime > ffmpegConfig.inactiveTimeout)) {
      console.log(`🧹 Stopping inactive stream: ${oldest}`);
      return this.stopRestream(oldest);
    }

    return false;
  }

  /**
   * Clean up old segment files for a channel
   * @param {string} channelId - Channel to clean
   */
  cleanupStreamFiles(channelId) {
    const outputDir = path.join(ffmpegConfig.outputDir, channelId);

    if (!fs.existsSync(outputDir)) {
      return;
    }

    try {
      const files = fs.readdirSync(outputDir);
      const now = Date.now();

      files.forEach(file => {
        const filePath = path.join(outputDir, file);
        const stats = fs.statSync(filePath);
        const age = now - stats.mtimeMs;

        // Delete segments older than max age
        if (file.endsWith('.ts') && age > ffmpegConfig.limits.maxSegmentAge) {
          fs.unlinkSync(filePath);
        }
      });
    } catch (error) {
      console.error(`Error cleaning up ${channelId}:`, error.message);
    }
  }

  /**
   * Start periodic cleanup of inactive streams and old files
   */
  startCleanupInterval() {
    setInterval(() => {
      this.cleanupInactiveStreams();
      this.cleanupOldFiles();
    }, ffmpegConfig.cleanupInterval);
  }

  /**
   * Clean up inactive streams
   */
  cleanupInactiveStreams() {
    const now = Date.now();
    const toStop = [];

    for (const [channelId, stream] of this.activeStreams) {
      const inactive = now - stream.lastAccessed;

      if (inactive > ffmpegConfig.inactiveTimeout) {
        toStop.push(channelId);
      }
    }

    if (toStop.length > 0) {
      console.log(`🧹 Cleaning up ${toStop.length} inactive streams`);
      toStop.forEach(channelId => this.stopRestream(channelId));
    }
  }

  /**
   * Clean up old segment files across all channels
   */
  cleanupOldFiles() {
    if (!fs.existsSync(ffmpegConfig.outputDir)) {
      return;
    }

    try {
      const channels = fs.readdirSync(ffmpegConfig.outputDir);

      channels.forEach(channelId => {
        this.cleanupStreamFiles(channelId);
      });
    } catch (error) {
      console.error('Error during file cleanup:', error.message);
    }
  }

  /**
   * Schedule daily midnight cleanup to stop all restreams when day changes
   * Restreams are tied to daily matches, so they should be cleared at midnight
   */
  scheduleMidnightCleanup() {
    const scheduleNextCleanup = () => {
      const now = new Date();
      const tomorrow = new Date(now);
      tomorrow.setDate(tomorrow.getDate() + 1);
      tomorrow.setHours(0, 0, 0, 0); // Set to midnight

      const msUntilMidnight = tomorrow.getTime() - now.getTime();

      console.log(`🕐 Daily midnight cleanup scheduled in ${Math.round(msUntilMidnight / 1000 / 60)} minutes`);

      setTimeout(() => {
        console.log('🌙 Midnight reached - Stopping all restreams (daily cleanup)');
        console.log('📅 Reason: New day, matches have changed');

        const count = this.activeStreams.size;
        this.stopAll();

        console.log(`✅ Midnight cleanup complete: ${count} restreams stopped`);
        console.log('🔄 Restreams will be recreated when new matches are requested');

        // Schedule next midnight cleanup
        scheduleNextCleanup();
      }, msUntilMidnight);
    };

    // Start the scheduling
    scheduleNextCleanup();
  }

  /**
   * Stop all active restreams (for server shutdown or daily cleanup)
   */
  stopAll() {
    console.log(`🛑 Stopping all ${this.activeStreams.size} active restreams`);

    for (const channelId of this.activeStreams.keys()) {
      this.stopRestream(channelId);
    }
  }

  /**
   * Get service metrics
   * @returns {object} Metrics data
   */
  getMetrics() {
    return {
      ...this.metrics,
      activeStreams: this.getAllStreams()
    };
  }
}

// Singleton instance
const restreamService = new RestreamService();

module.exports = restreamService;
