/**
 * Run EPG Channel Indexing
 *
 * This script indexes the 200 sports channels from epg-channels.json
 * across all IPTV providers and saves the results with backup streams.
 *
 * Usage: node scripts/index-epg-channels.js
 */

const path = require('path');

// Load environment variables
require('dotenv').config();

// Add parent directory to require path
require('module').Module._initPaths();

const EPGChannelIndexer = require('../utils/epgChannelIndexer');

async function main() {
  console.log('🚀 EPG Channel Indexing Script\n');
  console.log('=' .repeat(60));

  const indexer = new EPGChannelIndexer();

  // Check if refresh is needed
  console.log('\n📋 Checking current index status...');
  const needsRefresh = indexer.needsRefresh();

  if (!needsRefresh) {
    console.log('\n✅ Index is still fresh!');
    const stats = indexer.getStats();
    console.log('\n📊 Current Index Stats:');
    console.log(`   Last Updated: ${stats.lastUpdated}`);
    console.log(`   Next Refresh: ${stats.nextRefresh}`);
    console.log(`   Total Channels: ${stats.totalChannels}`);
    console.log(`   Channels with Streams: ${stats.channelsWithStreams}`);
    console.log(`   Total Streams: ${stats.totalStreams}`);
    console.log(`   Success Rate: ${stats.successRate}`);

    console.log('\n❓ Do you want to force re-index anyway? (run with --force flag)');

    if (!process.argv.includes('--force')) {
      process.exit(0);
    }
  }

  console.log('\n🔄 Starting indexing process...\n');
  console.log('=' .repeat(60));

  try {
    const results = await indexer.indexAllChannels();

    console.log('\n' + '='.repeat(60));
    console.log('✅ INDEXING SUCCESSFUL!\n');
    console.log(`   Total Channels: ${results.totalChannels}`);
    console.log(`   Channels with Streams: ${results.channelsWithStreams}`);
    console.log(`   Total Streams: ${results.totalStreams}`);
    console.log(`   Next Refresh: ${results.nextRefresh}`);
    console.log('\n' + '='.repeat(60));

  } catch (error) {
    console.error('\n' + '='.repeat(60));
    console.error('❌ INDEXING FAILED!');
    console.error(`   Error: ${error.message}`);
    console.error('\n' + '='.repeat(60));
    process.exit(1);
  }
}

main();
