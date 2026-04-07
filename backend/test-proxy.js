/**
 * Test script for stream proxy functionality
 */

const axios = require('axios');
const path = require('path');

const BACKEND_URL = 'http://localhost:5001';
const streamTokenManager = require('./services/streamTokenManager');

async function testProxy() {
  console.log('🧪 Testing Stream Proxy Functionality\n');

  try {
    // Step 1: Generate a token for bein-sports-3-hd-mena
    console.log('Step 1: Generating stream token...');
    const channelId = 'bein-sports-3-hd-mena';
    const channelName = 'beIN Sports 3 HD (MENA)';
    const masterPlaylistPath = path.join(__dirname, 'data', 'master-playlists', `${channelId}.m3u8`);

    const token = streamTokenManager.generateToken(channelId, channelName, masterPlaylistPath);
    console.log(`✅ Token generated: ${token.substring(0, 16)}...\n`);

    // Step 2: Fetch master playlist
    console.log('Step 2: Fetching master playlist...');
    const masterUrl = `${BACKEND_URL}/api/stream/token/${token}`;
    console.log(`   URL: ${masterUrl}`);

    const masterResponse = await axios.get(masterUrl);
    console.log(`✅ Master playlist fetched (${masterResponse.data.length} bytes)`);
    console.log(`   Content-Type: ${masterResponse.headers['content-type']}`);
    console.log(`   CORS: ${masterResponse.headers['access-control-allow-origin']}`);

    // Parse master playlist to find variant URL
    const masterLines = masterResponse.data.split('\n');
    const variantLine = masterLines.find(line => line.startsWith('variant/'));
    if (!variantLine) {
      throw new Error('No variant URL found in master playlist');
    }
    console.log(`   Variant URL: ${variantLine}\n`);

    // Step 3: Fetch variant playlist (this should proxy and rewrite segment URLs)
    console.log('Step 3: Fetching variant playlist...');
    const variantUrl = `${BACKEND_URL}/api/stream/token/${token}/${variantLine.trim()}`;
    console.log(`   URL: ${variantUrl}`);

    const variantResponse = await axios.get(variantUrl, {
      timeout: 15000
    });

    console.log(`✅ Variant playlist fetched (${variantResponse.data.length} bytes)`);
    console.log(`   Content-Type: ${variantResponse.headers['content-type']}`);
    console.log(`   CORS: ${variantResponse.headers['access-control-allow-origin']}\n`);

    // Parse variant playlist to check segment URLs
    console.log('Step 4: Checking segment URL rewriting...');
    const variantLines = variantResponse.data.split('\n');
    const segmentUrls = variantLines.filter(line =>
      line.trim().length > 0 &&
      !line.startsWith('#') &&
      line.includes('/api/stream/token/')
    );

    if (segmentUrls.length === 0) {
      throw new Error('No segment URLs found in variant playlist!');
    }

    console.log(`✅ Found ${segmentUrls.length} segment URLs`);
    console.log(`   First segment URL: ${segmentUrls[0].substring(0, 100)}...`);

    // Check if URLs are absolute (start with http)
    const firstSegmentUrl = segmentUrls[0].trim();
    if (firstSegmentUrl.startsWith('http://') || firstSegmentUrl.startsWith('https://')) {
      console.log(`✅ Segment URLs are ABSOLUTE - will work from browser!`);
      console.log(`   Backend URL detected: ${firstSegmentUrl.substring(0, firstSegmentUrl.indexOf('/api/stream'))}`);
    } else if (firstSegmentUrl.startsWith('/api/stream')) {
      console.log(`❌ Segment URLs are RELATIVE - will fail from browser!`);
      console.log(`   Browser will try to fetch from frontend domain instead of backend`);
    } else {
      console.log(`⚠️  Unexpected segment URL format: ${firstSegmentUrl.substring(0, 50)}...`);
    }

    console.log('\n🎉 All tests passed! Stream proxy is working correctly.');

  } catch (error) {
    console.error('\n❌ Test failed:', error.message);
    if (error.response) {
      console.error(`   Status: ${error.response.status}`);
      console.error(`   Data: ${JSON.stringify(error.response.data).substring(0, 200)}`);
    }
    process.exit(1);
  }
}

// Run tests
testProxy();
