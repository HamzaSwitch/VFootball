const axios = require('axios');

/**
 * Stream Health Checker Service
 * Tests IPTV streams to verify they're working before serving to users
 */
class StreamHealthChecker {
  /**
   * Test a single stream URL
   * @param {string} streamUrl - The M3U8 stream URL to test
   * @param {string} provider - Provider ID (e.g., 'IP96', 'XXIP9')
   * @returns {Promise<Object>} Test result with status, responseTime, etc.
   */
  async testStream(streamUrl, provider) {
    const startTime = Date.now();

    try {
      console.log(`🧪 Testing ${provider}: ${streamUrl}`);

      const response = await axios({
        method: 'GET',
        url: streamUrl,
        timeout: 10000,
        maxRedirects: 5,  // Follow redirects (IP96 uses 302 redirects)
        validateStatus: (status) => status < 500,
        headers: {
          'User-Agent': 'IPTV Smarters Pro/3.0.9.4 (Linux; Android 11; SM-G973F)'
        }
      });

      const responseTime = Date.now() - startTime;

      // Validate M3U8 content
      const hasValidContent = response.data &&
                             response.data.length > 0 &&
                             (response.data.includes('#EXTM3U') ||
                              response.data.includes('#EXTINF'));

      if (!hasValidContent) {
        console.log(`❌ ${provider} failed: Empty or invalid M3U8 (${responseTime}ms)`);
        return {
          provider,
          url: streamUrl,
          status: 'FAILED',
          error: 'Empty or invalid M3U8',
          responseTime
        };
      }

      // Analyze stream quality
      const quality = this.analyzeM3U8Quality(response.data);

      console.log(`✅ ${provider} working: ${quality} quality (${responseTime}ms)`);

      return {
        provider,
        url: streamUrl,
        status: 'WORKING',
        responseTime,
        quality
      };

    } catch (error) {
      const responseTime = Date.now() - startTime;
      console.log(`❌ ${provider} failed: ${error.message} (${responseTime}ms)`);

      return {
        provider,
        url: streamUrl,
        status: 'FAILED',
        error: error.code === 'ECONNABORTED' ? 'Timeout' : error.message,
        responseTime
      };
    }
  }

  /**
   * Test all streams in parallel and return sorted results
   * @param {Array} streams - Array of stream objects with streamUrl and provider
   * @returns {Promise<Object>} Results with working and failed streams
   */
  async testAllStreams(streams) {
    console.log(`🧪 Testing ${streams.length} streams in parallel...`);

    const testPromises = streams.map(stream =>
      this.testStream(stream.streamUrl, stream.provider)
    );

    const results = await Promise.all(testPromises);

    const workingStreams = results.filter(r => r.status === 'WORKING');
    const failedStreams = results.filter(r => r.status === 'FAILED');

    // Sort working streams by response time (fastest first)
    workingStreams.sort((a, b) => a.responseTime - b.responseTime);

    console.log(`📊 Results: ${workingStreams.length} working, ${failedStreams.length} failed`);

    return {
      working: workingStreams,
      failed: failedStreams,
      summary: {
        total: streams.length,
        working: workingStreams.length,
        failed: failedStreams.length,
        successRate: ((workingStreams.length / streams.length) * 100).toFixed(1) + '%'
      }
    };
  }

  /**
   * Analyze M3U8 content to determine quality
   * @param {string} m3u8Content - The M3U8 playlist content
   * @returns {string} Quality indicator (HD, SD, etc.)
   */
  analyzeM3U8Quality(m3u8Content) {
    // Count segments to estimate quality
    const segments = (m3u8Content.match(/#EXTINF/g) || []).length;

    // Check for resolution indicators
    if (m3u8Content.includes('1920x1080') || m3u8Content.includes('RESOLUTION=1920')) {
      return 'FHD';
    }
    if (m3u8Content.includes('1280x720') || m3u8Content.includes('RESOLUTION=1280')) {
      return 'HD';
    }
    if (m3u8Content.includes('720x480') || m3u8Content.includes('RESOLUTION=720')) {
      return 'SD';
    }

    // Fallback: estimate based on segment count
    return segments > 5 ? 'HD' : 'SD';
  }

  /**
   * Quick health check - just verify stream responds
   * @param {string} streamUrl
   * @returns {Promise<boolean>}
   */
  async quickCheck(streamUrl) {
    try {
      const response = await axios({
        method: 'GET',
        url: streamUrl,
        timeout: 5000,
        maxRedirects: 5,
        validateStatus: (status) => status < 500
      });

      return response.data &&
             response.data.length > 0 &&
             (response.data.includes('#EXTM3U') || response.data.includes('#EXTINF'));
    } catch (error) {
      return false;
    }
  }
}

module.exports = StreamHealthChecker;
