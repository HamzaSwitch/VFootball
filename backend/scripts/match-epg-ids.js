/**
 * Match EPG Channel IDs to Our Channels
 *
 * This script uses fuzzy matching to find the best EPG ID
 * for each of our 200 channels.
 */

require('dotenv').config();
const fs = require('fs');
const path = require('path');
const Fuse = require('fuse.js');

const EPG_IDS_FILE = path.join(__dirname, '../data/epg-channel-ids.json');
const EPG_CHANNELS_FILE = path.join(__dirname, '../data/epg-channels.json');

function matchEPGIds() {
  console.log('🔍 Matching EPG IDs to our channels...\n');

  // Load EPG channel IDs from epg.pw
  if (!fs.existsSync(EPG_IDS_FILE)) {
    console.error('❌ EPG IDs file not found. Run extract-epg-ids.js first.');
    process.exit(1);
  }

  const epgIds = JSON.parse(fs.readFileSync(EPG_IDS_FILE, 'utf8'));
  console.log(`📚 Loaded ${epgIds.totalChannels} channels from EPG`);
  console.log(`   Sports channels: ${epgIds.sportsChannels}\n`);

  // Load our channel definitions
  const ourChannels = JSON.parse(fs.readFileSync(EPG_CHANNELS_FILE, 'utf8'));
  console.log(`📺 Our channels: ${ourChannels.totalChannels}\n`);

  // Convert EPG channels to array for fuzzy search
  const epgChannelArray = Object.entries(epgIds.channels).map(([id, name]) => ({
    id,
    name
  }));

  // Initialize fuzzy search
  const fuse = new Fuse(epgChannelArray, {
    keys: ['name'],
    threshold: 0.4, // Allow some flexibility
    includeScore: true
  });

  let matched = 0;
  let perfect = 0;
  let notFound = 0;

  console.log('============================================================');
  console.log('MATCHING RESULTS:');
  console.log('============================================================\n');

  for (const channel of ourChannels.channels) {
    // Try exact match first
    const exactMatch = Object.entries(epgIds.channels).find(([id, name]) =>
      name.toLowerCase() === channel.name.toLowerCase()
    );

    if (exactMatch) {
      channel.epgId = exactMatch[0];
      perfect++;
      matched++;
      console.log(`✅ PERFECT: ${channel.name}`);
      console.log(`   → EPG ID: ${exactMatch[0]} (${exactMatch[1]})\n`);
      continue;
    }

    // Try fuzzy matching
    const searchTerms = [
      channel.name,
      ...(channel.searchKeywords || [])
    ];

    let bestMatch = null;
    let bestScore = Infinity;

    for (const term of searchTerms) {
      const results = fuse.search(term);
      if (results.length > 0 && results[0].score < bestScore) {
        bestMatch = results[0];
        bestScore = results[0].score;
      }
    }

    if (bestMatch && bestScore < 0.4) {
      channel.epgId = bestMatch.item.id;
      matched++;
      console.log(`🔍 FUZZY: ${channel.name}`);
      console.log(`   → EPG ID: ${bestMatch.item.id} (${bestMatch.item.name})`);
      console.log(`   → Score: ${bestScore.toFixed(3)}\n`);
    } else {
      notFound++;
      console.log(`❌ NOT FOUND: ${channel.name}`);
      if (bestMatch) {
        console.log(`   → Best match: ${bestMatch.item.name} (score: ${bestScore.toFixed(3)} - too low)`);
      }
      console.log('');
    }
  }

  // Save updated channels
  ourChannels.lastUpdated = new Date().toISOString().split('T')[0];
  fs.writeFileSync(EPG_CHANNELS_FILE, JSON.stringify(ourChannels, null, 2));

  console.log('============================================================');
  console.log('📊 MATCHING SUMMARY:');
  console.log('============================================================');
  console.log(`   Total channels: ${ourChannels.totalChannels}`);
  console.log(`   Perfect matches: ${perfect}`);
  console.log(`   Fuzzy matches: ${matched - perfect}`);
  console.log(`   Total matched: ${matched} (${((matched / ourChannels.totalChannels) * 100).toFixed(1)}%)`);
  console.log(`   Not found: ${notFound}`);
  console.log('============================================================\n');

  console.log(`💾 Updated: ${EPG_CHANNELS_FILE}`);

  return {
    total: ourChannels.totalChannels,
    matched,
    perfect,
    notFound
  };
}

// Run if executed directly
if (require.main === module) {
  try {
    const stats = matchEPGIds();
    console.log('\n✅ EPG ID matching complete!');
    process.exit(0);
  } catch (error) {
    console.error('\n❌ EPG ID matching failed:', error.message);
    process.exit(1);
  }
}

module.exports = { matchEPGIds };
