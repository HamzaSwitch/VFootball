/**
 * URL Builder Utility
 * Builds relative URLs for multi-frontend compatibility
 * @module utils/urlBuilder
 */

class URLBuilder {
  /**
   * Build stream URL
   * @param {string} channelId - Channel ID
   * @param {string} [streamType='restream'] - Stream type (restream, direct, proxy)
   * @returns {string} Relative stream URL
   */
  static buildStreamURL(channelId, streamType = 'restream') {
    return `/api/v1/streams/${streamType}/${encodeURIComponent(channelId)}/playlist.m3u8`;
  }

  /**
   * Build segment URL
   * @param {string} channelId - Channel ID
   * @param {string} segmentName - Segment filename
   * @returns {string} Relative segment URL
   */
  static buildSegmentURL(channelId, segmentName) {
    return `/api/v1/streams/restream/${encodeURIComponent(channelId)}/segment/${encodeURIComponent(segmentName)}`;
  }

  /**
   * Build HLS proxy URL
   * @param {string} originalUrl - Original stream URL to proxy
   * @returns {string} Relative proxy URL
   */
  static buildProxyURL(originalUrl) {
    const encoded = encodeURIComponent(originalUrl);
    return `/api/v1/streams/proxy/${encoded}`;
  }

  /**
   * Convert M3U8 playlist to use relative URLs
   * Replaces absolute URLs with relative API URLs
   * @param {string} playlist - M3U8 playlist content
   * @param {string} channelId - Channel ID
   * @param {string} [baseUrl] - Optional base URL for external segments
   * @returns {string} Modified playlist with relative URLs
   */
  static normalizeM3U8URLs(playlist, channelId, baseUrl = null) {
    return playlist.split('\n').map(line => {
      const trimmedLine = line.trim();

      // Skip comments and empty lines
      if (trimmedLine.startsWith('#') || !trimmedLine) {
        return line;
      }

      // Handle absolute HTTP(S) URLs
      if (trimmedLine.startsWith('http://') || trimmedLine.startsWith('https://')) {
        // Proxy external URLs through our API
        return this.buildProxyURL(trimmedLine);
      }

      // Handle segment files (.ts, .m4s, etc.)
      if (this.isSegmentFile(trimmedLine)) {
        const segmentName = trimmedLine.split('/').pop();
        return this.buildSegmentURL(channelId, segmentName);
      }

      // Handle relative paths with ../
      if (trimmedLine.startsWith('../') || trimmedLine.startsWith('./')) {
        const resolvedUrl = baseUrl
          ? new URL(trimmedLine, baseUrl).href
          : trimmedLine;
        return this.buildProxyURL(resolvedUrl);
      }

      // Return unchanged (already relative or not a URL)
      return line;
    }).join('\n');
  }

  /**
   * Check if a line is a segment file
   * @param {string} line - Line from M3U8 playlist
   * @returns {boolean} True if it's a segment file
   */
  static isSegmentFile(line) {
    const segmentExtensions = ['.ts', '.m4s', '.mp4', '.m3u8'];
    return segmentExtensions.some(ext => line.toLowerCase().endsWith(ext));
  }

  /**
   * Build match stream URL
   * @param {number} matchId - Match ID
   * @param {string} channelId - Channel ID
   * @returns {string} Relative match stream URL
   */
  static buildMatchStreamURL(matchId, channelId) {
    return `/api/v1/matches/${matchId}/streams/${encodeURIComponent(channelId)}`;
  }

  /**
   * Build master playlist URL for a channel
   * @param {string} channelId - Channel ID
   * @returns {string} Relative master playlist URL
   */
  static buildMasterPlaylistURL(channelId) {
    return `/api/v1/channels/${encodeURIComponent(channelId)}/master.m3u8`;
  }
}

module.exports = URLBuilder;
