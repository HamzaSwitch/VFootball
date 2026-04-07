#!/usr/bin/env node

/**
 * Quick Test Script for FFmpeg Restreaming
 * Run: node test-restream.js
 */

const axios = require('axios');

const BASE_URL = process.env.TEST_URL || 'http://localhost:5001';

// ANSI colors for terminal output
const colors = {
  reset: '\x1b[0m',
  green: '\x1b[32m',
  red: '\x1b[31m',
  yellow: '\x1b[33m',
  blue: '\x1b[34m',
  cyan: '\x1b[36m'
};

function log(message, color = 'reset') {
  console.log(`${colors[color]}${message}${colors.reset}`);
}

function success(message) {
  log(`✅ ${message}`, 'green');
}

function error(message) {
  log(`❌ ${message}`, 'red');
}

function info(message) {
  log(`ℹ️  ${message}`, 'cyan');
}

function warn(message) {
  log(`⚠️  ${message}`, 'yellow');
}

async function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

// Test 1: Check if server is running
async function testServerHealth() {
  log('\n=== Test 1: Server Health Check ===', 'blue');

  try {
    const response = await axios.get(`${BASE_URL}/api/health`);

    if (response.data.success) {
      success('Server is running');
      info(`Response: ${JSON.stringify(response.data)}`);
      return true;
    } else {
      error('Server health check failed');
      return false;
    }
  } catch (err) {
    error(`Cannot connect to server: ${err.message}`);
    error(`Make sure server is running on ${BASE_URL}`);
    return false;
  }
}

// Test 2: Check restream service status
async function testRestreamService() {
  log('\n=== Test 2: Restream Service Status ===', 'blue');

  try {
    const response = await axios.get(`${BASE_URL}/api/restream/list`);

    if (response.data.success) {
      success('Restream service is accessible');
      info(`Active restreams: ${response.data.count}`);

      if (response.data.streams && response.data.streams.length > 0) {
        info('Currently active streams:');
        response.data.streams.forEach(stream => {
          info(`  - ${stream.channelId}: ${stream.status} (uptime: ${Math.floor(stream.uptime / 1000)}s)`);
        });
      } else {
        info('No active restreams');
      }

      return true;
    }
  } catch (err) {
    error(`Restream service check failed: ${err.message}`);
    return false;
  }
}

// Test 3: Get service metrics
async function testRestreamMetrics() {
  log('\n=== Test 3: Restream Service Metrics ===', 'blue');

  try {
    const response = await axios.get(`${BASE_URL}/api/restream/metrics`);

    if (response.data.success) {
      success('Metrics retrieved successfully');
      const metrics = response.data.metrics;

      info('Service Metrics:');
      info(`  - Total started: ${metrics.totalStarted}`);
      info(`  - Total stopped: ${metrics.totalStopped}`);
      info(`  - Total errors: ${metrics.totalErrors}`);
      info(`  - Active sessions: ${metrics.activeSessions}`);

      return true;
    }
  } catch (err) {
    error(`Metrics check failed: ${err.message}`);
    return false;
  }
}

// Test 4: Start a test restream (requires valid source URL)
async function testStartRestream(channelId, sourceUrl) {
  log('\n=== Test 4: Start Test Restream ===', 'blue');

  if (!sourceUrl) {
    warn('Skipping restream start test (no source URL provided)');
    info('To test: node test-restream.js start <channelId> <sourceUrl>');
    return null;
  }

  try {
    info(`Starting restream for: ${channelId}`);
    info(`Source: ${sourceUrl.substring(0, 60)}...`);

    const response = await axios.post(
      `${BASE_URL}/api/restream/start/${channelId}`,
      {
        sourceUrl: sourceUrl,
        channelName: 'Test Channel',
        quality: 'HD'
      }
    );

    if (response.data.success) {
      success('Restream started successfully');
      info(`Channel ID: ${response.data.channelId}`);
      info(`Playlist URL: ${response.data.playlistUrl}`);
      info(`Status: ${response.data.status}`);

      return channelId;
    }
  } catch (err) {
    error(`Failed to start restream: ${err.message}`);
    if (err.response && err.response.data) {
      error(`Details: ${JSON.stringify(err.response.data)}`);
    }
    return null;
  }
}

// Test 5: Check restream status
async function testRestreamStatus(channelId) {
  log('\n=== Test 5: Check Restream Status ===', 'blue');

  if (!channelId) {
    warn('Skipping status check (no channel ID)');
    return false;
  }

  try {
    info(`Checking status for: ${channelId}`);

    const response = await axios.get(`${BASE_URL}/api/restream/status/${channelId}`);

    if (response.data.success && response.data.active) {
      success('Restream is active');
      info(`Status: ${response.data.status}`);
      info(`Uptime: ${Math.floor(response.data.uptime / 1000)} seconds`);
      info(`Restart count: ${response.data.restartCount}`);

      if (response.data.progress) {
        info(`Progress: ${response.data.progress.timemark || 'N/A'}`);
      }

      return true;
    } else {
      warn('Restream is not active');
      return false;
    }
  } catch (err) {
    error(`Status check failed: ${err.message}`);
    return false;
  }
}

// Test 6: Access playlist
async function testRestreamPlaylist(channelId) {
  log('\n=== Test 6: Access Restream Playlist ===', 'blue');

  if (!channelId) {
    warn('Skipping playlist check (no channel ID)');
    return false;
  }

  try {
    info(`Fetching playlist for: ${channelId}`);

    // Wait a few seconds for playlist to be generated
    info('Waiting 5 seconds for playlist generation...');
    await sleep(5000);

    const response = await axios.get(
      `${BASE_URL}/api/restream/${channelId}/playlist.m3u8`,
      { responseType: 'text' }
    );

    if (response.data && response.data.includes('#EXTM3U')) {
      success('Playlist retrieved successfully');

      // Count segments in playlist
      const segments = response.data.split('\n').filter(line =>
        line.trim() && !line.startsWith('#')
      );

      info(`Playlist contains ${segments.length} segments`);

      if (segments.length > 0) {
        info(`First segment: ${segments[0]}`);
      }

      return true;
    } else {
      error('Invalid playlist format');
      return false;
    }
  } catch (err) {
    error(`Playlist access failed: ${err.message}`);

    if (err.response) {
      if (err.response.status === 503) {
        warn('Playlist not ready yet (stream initializing)');
      } else if (err.response.status === 404) {
        warn('Restream not found');
      }

      if (err.response.data) {
        info(`Response: ${JSON.stringify(err.response.data)}`);
      }
    }

    return false;
  }
}

// Test 7: Stop restream
async function testStopRestream(channelId) {
  log('\n=== Test 7: Stop Restream ===', 'blue');

  if (!channelId) {
    warn('Skipping stop test (no channel ID)');
    return false;
  }

  try {
    info(`Stopping restream: ${channelId}`);

    const response = await axios.post(`${BASE_URL}/api/restream/stop/${channelId}`);

    if (response.data.success) {
      success('Restream stopped successfully');
      info(`Message: ${response.data.message}`);
      return true;
    } else {
      warn('Restream not found or already stopped');
      return false;
    }
  } catch (err) {
    error(`Stop failed: ${err.message}`);
    return false;
  }
}

// Test 8: Get matches and test match streaming endpoint
async function testMatchStreaming() {
  log('\n=== Test 8: Match Streaming Endpoint ===', 'blue');

  try {
    info('Fetching today\'s matches...');

    const matchesResponse = await axios.get(`${BASE_URL}/api/matches`);

    if (!matchesResponse.data.success || matchesResponse.data.count === 0) {
      warn('No matches available today');
      return false;
    }

    success(`Found ${matchesResponse.data.count} matches`);

    // Get first match with channels
    const match = matchesResponse.data.matches.find(m =>
      m.channels && m.channels.length > 0
    );

    if (!match) {
      warn('No matches with available channels');
      return false;
    }

    info(`Testing match: ${match.teams.home.name} vs ${match.teams.away.name}`);

    // Get first channel
    const channel = match.channels[0];
    const channelId = typeof channel === 'object' ? channel.id : channel;
    const channelName = typeof channel === 'object' ? channel.name : channel;

    info(`Testing channel: ${channelName} (ID: ${channelId})`);

    // Get stream URL
    const streamResponse = await axios.get(
      `${BASE_URL}/api/stream/${match.id}/${channelId}`
    );

    if (streamResponse.data.success) {
      success('Stream endpoint responded successfully');

      const stream = streamResponse.data.stream;
      info(`Stream URL: ${stream.url}`);
      info(`Quality: ${stream.quality}`);
      info(`Provider: ${stream.provider}`);
      info(`Restream: ${stream.restream ? 'Yes' : 'No'}`);

      if (stream.restream) {
        success('Match streaming is using restream! ✨');
        return true;
      } else {
        warn('Match streaming is NOT using restream (fallback mode)');
        return false;
      }
    }

  } catch (err) {
    error(`Match streaming test failed: ${err.message}`);
    return false;
  }
}

// Main test runner
async function runTests() {
  log('╔════════════════════════════════════════════════════╗', 'blue');
  log('║   FFmpeg Restreaming Implementation Test Suite    ║', 'blue');
  log('╚════════════════════════════════════════════════════╝', 'blue');

  const results = {
    passed: 0,
    failed: 0,
    skipped: 0
  };

  // Parse command line args for optional restream test
  const args = process.argv.slice(2);
  const command = args[0];
  const channelId = args[1] || 'test-channel-' + Date.now();
  const sourceUrl = args[2];

  // Run basic tests
  if (await testServerHealth()) results.passed++; else results.failed++;
  if (await testRestreamService()) results.passed++; else results.failed++;
  if (await testRestreamMetrics()) results.passed++; else results.failed++;

  // Optional: Start actual restream
  let testChannelId = null;
  if (command === 'start' && sourceUrl) {
    testChannelId = await testStartRestream(channelId, sourceUrl);
    if (testChannelId) {
      results.passed++;

      // Test status and playlist
      if (await testRestreamStatus(testChannelId)) results.passed++; else results.failed++;
      if (await testRestreamPlaylist(testChannelId)) results.passed++; else results.failed++;

      // Cleanup
      if (await testStopRestream(testChannelId)) results.passed++; else results.failed++;
    } else {
      results.failed++;
    }
  } else {
    results.skipped += 4;
  }

  // Test match streaming integration
  if (await testMatchStreaming()) results.passed++; else results.failed++;

  // Print summary
  log('\n╔════════════════════════════════════════════════════╗', 'blue');
  log('║                  Test Summary                      ║', 'blue');
  log('╚════════════════════════════════════════════════════╝', 'blue');

  log(`\n✅ Passed: ${results.passed}`, 'green');
  if (results.failed > 0) {
    log(`❌ Failed: ${results.failed}`, 'red');
  }
  if (results.skipped > 0) {
    log(`⏭️  Skipped: ${results.skipped}`, 'yellow');
  }

  const total = results.passed + results.failed;
  const successRate = total > 0 ? Math.round((results.passed / total) * 100) : 0;

  log(`\n📊 Success Rate: ${successRate}%`, successRate >= 80 ? 'green' : 'red');

  if (results.skipped > 0) {
    info('\n💡 To test full restream functionality, run:');
    info('   node test-restream.js start <channelId> <sourceUrl>');
    info('   Example:');
    info('   node test-restream.js start test-1 "http://your-provider.com/stream.m3u8"');
  }

  if (results.passed === total && total > 0) {
    log('\n🎉 All tests passed! Restream implementation is working correctly!', 'green');
    process.exit(0);
  } else if (results.failed > 0) {
    log('\n⚠️  Some tests failed. Check the errors above.', 'red');
    process.exit(1);
  } else {
    log('\n✅ Basic tests passed!', 'green');
    process.exit(0);
  }
}

// Handle errors
process.on('unhandledRejection', (error) => {
  error(`Unhandled error: ${error.message}`);
  process.exit(1);
});

// Run tests
runTests().catch(err => {
  error(`Test suite failed: ${err.message}`);
  process.exit(1);
});
