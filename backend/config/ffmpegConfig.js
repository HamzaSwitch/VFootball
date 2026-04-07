require('dotenv').config();
const ffmpegPath = require('@ffmpeg-installer/ffmpeg').path;

/**
 * FFmpeg Configuration for IPTV Restreaming
 * Optimized for low-latency HLS streaming with provider compatibility
 */
module.exports = {
  // FFmpeg Binary Path
  ffmpegPath: process.env.FFMPEG_PATH || ffmpegPath,

  // Concurrent Stream Limits
  maxConcurrentStreams: parseInt(process.env.FFMPEG_MAX_CONCURRENT) || 10,

  // HLS Output Configuration
  segmentDuration: parseInt(process.env.FFMPEG_SEGMENT_DURATION) || 4, // 4 seconds
  playlistSize: parseInt(process.env.FFMPEG_PLAYLIST_SIZE) || 5, // Keep 5 segments
  outputDir: process.env.FFMPEG_OUTPUT_DIR || './data/restream-output',

  // Cleanup Configuration
  cleanupInterval: parseInt(process.env.RESTREAM_CLEANUP_INTERVAL) || 300000, // 5 minutes
  inactiveTimeout: parseInt(process.env.RESTREAM_INACTIVE_TIMEOUT) || 120000, // 2 minutes

  // Buffer and Timeout Settings
  bufferSize: parseInt(process.env.RESTREAM_BUFFER_SIZE) || 8192, // 8KB chunks
  timeout: parseInt(process.env.FFMPEG_TIMEOUT) || 30000, // 30 seconds

  // FFmpeg Input Options (IPTV Provider Compatibility)
  inputOptions: [
    '-re', // Read input at native frame rate
    '-timeout', '30000000', // 30 seconds timeout (microseconds)
    '-reconnect', '1', // Enable reconnection
    '-reconnect_streamed', '1', // Reconnect for streamed protocols
    '-reconnect_delay_max', '5', // Max 5 seconds between reconnects
    '-user_agent', 'IPTV Smarters Pro/3.0.9.4 (Linux; Android 11; SM-G973F)', // Spoof IPTV player
    '-headers', 'Accept: application/vnd.apple.mpegurl,application/x-mpegurl,*/*'
  ],

  // FFmpeg Output Options (HLS with codec copy)
  outputOptions: [
    '-c copy', // Copy video and audio codecs (no transcoding)
    '-f hls', // HLS output format
    '-hls_time', '4', // 4-second segments
    '-hls_list_size', '5', // Keep 5 segments in playlist
    '-hls_flags', 'delete_segments+append_list+omit_endlist', // Auto-delete old segments, live stream
    '-hls_segment_type', 'mpegts', // MPEG-TS segments
    '-hls_segment_filename', '%v/segment_%03d.ts', // Segment naming pattern
    '-start_number', '0', // Start segment numbering from 0
    '-sc_threshold', '0', // Disable scene change detection for consistent segments
    '-g', '60', // GOP size (keyframe interval)
    '-keyint_min', '60', // Minimum keyframe interval
    '-force_key_frames', 'expr:gte(t,n_forced*2)', // Force keyframes every 2 seconds
    '-hls_allow_cache', '0', // Disable caching for live streams
    '-hls_base_url', '', // Will be set dynamically per stream
    '-movflags', '+faststart', // Enable fast start for better seeking
    '-avoid_negative_ts', 'make_zero' // Handle negative timestamps
  ],

  // Logging and Error Handling
  loglevel: process.env.NODE_ENV === 'production' ? 'error' : 'info',

  // Custom headers for provider authentication
  getProviderHeaders: (providerUrl) => {
    const headers = [
      `Referer: ${providerUrl.split('/live/')[0] || providerUrl}`,
      `Origin: ${providerUrl.split('/live/')[0] || providerUrl}`,
      'Connection: keep-alive',
      'Accept-Language: en-US,en;q=0.9',
      'Accept-Encoding: gzip, deflate'
    ];
    return headers.join('\r\n');
  },

  // Stream validation settings
  validation: {
    enabled: true,
    maxRetries: 3,
    retryDelay: 5000, // 5 seconds between retries
    healthCheckInterval: 30000 // Check stream health every 30 seconds
  },

  // Resource limits
  limits: {
    maxMemoryPerStream: 200 * 1024 * 1024, // 200MB per stream
    maxDiskSpacePerStream: 100 * 1024 * 1024, // 100MB per stream
    maxSegmentAge: 30000 // Delete segments older than 30 seconds
  },

  // Monitoring and metrics
  monitoring: {
    enabled: true,
    metricsInterval: 60000, // Report metrics every 60 seconds
    trackBitrate: true,
    trackDroppedFrames: true,
    trackErrors: true
  }
};
