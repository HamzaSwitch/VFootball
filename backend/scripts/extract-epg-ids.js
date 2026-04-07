/**
 * Extract EPG Channel IDs from epg.pw XMLTV file
 *
 * This script downloads the global EPG XMLTV file and extracts
 * all channel IDs and display names for matching with our channels.
 */

require('dotenv').config();
const axios = require('axios');
const fs = require('fs');
const path = require('path');
const xml2js = require('xml2js');

const EPG_XML_URL = 'https://epg.pw/xmltv/epg.xml';
const OUTPUT_FILE = path.join(__dirname, '../data/epg-channel-ids.json');

async function downloadAndParseEPG() {
  console.log('🌐 Downloading EPG XML from epg.pw...');
  console.log(`   URL: ${EPG_XML_URL}`);
  console.log('   ⏳ This may take a few minutes (large file)...\n');

  try {
    const response = await axios.get(EPG_XML_URL, {
      timeout: 300000, // 5 minute timeout
      responseType: 'text',
      maxContentLength: Infinity,
      maxBodyLength: Infinity
    });

    console.log('✅ EPG XML downloaded successfully');
    console.log(`   Size: ${(response.data.length / 1024 / 1024).toFixed(2)} MB\n`);

    console.log('🔍 Parsing XML...');
    const parser = new xml2js.Parser();
    const result = await parser.parseStringPromise(response.data);

    if (!result.tv || !result.tv.channel) {
      throw new Error('Invalid XML format - no channels found');
    }

    const channels = result.tv.channel;
    console.log(`✅ Found ${channels.length} channels in EPG\n`);

    // Extract channel information
    const channelMap = {};
    let sportsChannels = 0;

    for (const channel of channels) {
      const id = channel.$.id;
      const displayName = channel['display-name'] && channel['display-name'][0];

      if (displayName && typeof displayName === 'object') {
        // Handle nested display-name structure
        channelMap[id] = displayName._ || displayName;
      } else {
        channelMap[id] = displayName || id;
      }

      // Count sports channels
      const name = channelMap[id].toLowerCase();
      if (name.includes('sport') || name.includes('espn') || name.includes('bein') ||
          name.includes('sky') || name.includes('tnt') || name.includes('dazn')) {
        sportsChannels++;
      }
    }

    console.log(`📊 Channel Statistics:`);
    console.log(`   Total channels: ${Object.keys(channelMap).length}`);
    console.log(`   Sports-related channels: ${sportsChannels}`);

    // Save to JSON
    const output = {
      source: 'epg.pw',
      downloadedAt: new Date().toISOString(),
      totalChannels: Object.keys(channelMap).length,
      sportsChannels: sportsChannels,
      channels: channelMap
    };

    fs.writeFileSync(OUTPUT_FILE, JSON.stringify(output, null, 2));
    console.log(`\n💾 Channel IDs saved to: ${OUTPUT_FILE}`);

    // Show some examples
    console.log(`\n📺 Sample Sports Channels:`);
    let count = 0;
    for (const [id, name] of Object.entries(channelMap)) {
      const nameLower = name.toLowerCase();
      if ((nameLower.includes('sky sports') || nameLower.includes('bein')) && count < 10) {
        console.log(`   ${id} → ${name}`);
        count++;
      }
    }

    return output;

  } catch (error) {
    console.error('❌ Error:', error.message);

    if (error.code === 'ECONNABORTED') {
      console.error('   Timeout - the EPG file is too large to download');
    } else if (error.response) {
      console.error(`   HTTP ${error.response.status}: ${error.response.statusText}`);
    }

    throw error;
  }
}

// Run if executed directly
if (require.main === module) {
  downloadAndParseEPG()
    .then(() => {
      console.log('\n✅ EPG ID extraction complete!');
      process.exit(0);
    })
    .catch((error) => {
      console.error('\n❌ EPG ID extraction failed');
      process.exit(1);
    });
}

module.exports = { downloadAndParseEPG };
