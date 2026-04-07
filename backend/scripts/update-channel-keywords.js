/**
 * Update EPG Channels with Verified Keywords
 *
 * This script updates epg-channels.json with verified channel names
 * from actual M3U playlists based on agent verification results.
 */

require('dotenv').config();
const fs = require('fs');
const path = require('path');

// Load current EPG channels
const epgPath = path.join(__dirname, '../data/epg-channels.json');
const epgData = JSON.parse(fs.readFileSync(epgPath, 'utf8'));

// Verified channel keywords from agent research
const verifiedKeywords = {
  // ===== SKY SPORTS UK =====
  "Sky Sports Main Event HD": {
    searchKeywords: ["UK-Sky Sports Main Event", "UK-Sky Sports Main Event HD", "Sky Sports Main Event", "UK: SKY SPORTS MAIN EVENT HD"],
    excludeKeywords: ["DE:", "IT:", "NZ:", "Arena"]
  },
  "Sky Sports Premier League HD": {
    searchKeywords: ["UK-Sky Sports Premier League", "Sky Sports Premier League", "UK: SKY SPORTS PREMIER LEAGUE HD"],
    excludeKeywords: ["DE:", "IT:", "Hub Premier"]
  },
  "Sky Sports Football HD": {
    searchKeywords: ["UK-Sky Sports Football HD", "Sky Sports Football", "UK: SKY SPORTS FOOTBALL HD"],
    excludeKeywords: ["IT:", "DE:"]
  },
  "Sky Sports Cricket HD": {
    searchKeywords: ["UK-Sky Sports Cricket", "Sky Sports Cricket", "UK: SKY SPORTS CRICKET HD"],
    excludeKeywords: ["IN:", "AU:", "NZ:"]
  },
  "Sky Sports Golf HD": {
    searchKeywords: ["UK-Sky Sports Golf", "Sky Sports Golf", "UK: SKY SPORTS GOLF HD"],
    excludeKeywords: ["US:", "DE:"]
  },
  "Sky Sports F1 HD": {
    searchKeywords: ["UK-Sky Sports F1", "Sky Sports F1", "UK: SKY SPORTS F1 HD"],
    excludeKeywords: ["IT:", "DE:"]
  },
  "Sky Sports Arena HD": {
    searchKeywords: ["UK-Sky Sports Arena", "Sky Sports Arena", "UK: SKY SPORTS ARENA HD"],
    excludeKeywords: ["DE:", "IT:"]
  },
  "Sky Sports News HD": {
    searchKeywords: ["UK-Sky Sports News", "Sky Sports News", "UK: SKY SPORTS NEWS HD"],
    excludeKeywords: ["DE:", "IT:"]
  },
  "Sky Sports Mix HD": {
    searchKeywords: ["UK-Sky Sports Mix", "Sky Sports Mix", "UK: SKY SPORTS MIX HD"],
    excludeKeywords: ["DE:", "IT:"]
  },

  // ===== TNT/BT SPORT UK =====
  "TNT Sports 1 HD": {
    searchKeywords: ["UK-TNT Sports 1", "TNT Sports 1", "BT Sport 1", "UK: TNT SPORTS 1 HD"],
    excludeKeywords: ["DE:", "IT:"]
  },
  "TNT Sports 2 HD": {
    searchKeywords: ["UK-TNT Sports 2", "TNT Sports 2", "BT Sport 2", "UK: TNT SPORTS 2 HD"],
    excludeKeywords: ["DE:", "IT:"]
  },
  "TNT Sports 3 HD": {
    searchKeywords: ["UK-TNT Sports 3", "TNT Sports 3", "BT Sport 3", "UK: TNT SPORTS 3 HD"],
    excludeKeywords: ["DE:", "IT:"]
  },
  "TNT Sports 4 HD": {
    searchKeywords: ["UK-TNT Sports 4", "TNT Sports 4", "BT Sport ESPN", "UK: TNT SPORTS 4 HD"],
    excludeKeywords: ["DE:", "IT:"]
  },

  // ===== beIN SPORTS MENA ARABIC =====
  "beIN Sports 1 HD (MENA)": {
    searchKeywords: ["Ar-B_SPORT1", "B_Sports_HD1", "beIN.1.4K", "beIN Sports 1", "beIN Sports 1 Premium"],
    excludeKeywords: ["FR:", "UK:", "US:", "Turkey", "PT:", "Eleven", "English"]
  },
  "beIN Sports 2 HD (MENA)": {
    searchKeywords: ["Ar-B_SPORT2", "B_Sports_HD2", "beIN.2.4K", "beIN Sports 2", "beIN Sports 2 Premium"],
    excludeKeywords: ["FR:", "UK:", "US:", "Turkey", "PT:", "English"]
  },
  "beIN Sports 3 HD (MENA)": {
    searchKeywords: ["Ar-B_SPORT3", "B_Sports_HD3", "beIN.3.4K", "beIN Sports 3", "beIN Sports Premium 3"],
    excludeKeywords: ["FR:", "UK:", "US:", "Turkey", "PT:", "English"]
  },
  "beIN Sports 4 HD (MENA)": {
    searchKeywords: ["Ar-B_SPORT4", "B_Sports_HD4", "beIN.4.4K", "beIN Sports 4"],
    excludeKeywords: ["FR:", "UK:", "US:", "Turkey", "PT:", "English"]
  },
  "beIN Sports 5 HD (MENA)": {
    searchKeywords: ["Ar-B_SPORT5", "B_Sports_HD5", "beIN.5.4K", "beIN Sports 5"],
    excludeKeywords: ["FR:", "UK:", "US:", "Turkey", "PT:", "English"]
  },
  "beIN Sports 6 HD (MENA)": {
    searchKeywords: ["Ar-B_SPORT6", "B_Sports_HD6", "beIN.6.4K", "beIN Sports 6"],
    excludeKeywords: ["FR:", "UK:", "US:", "Turkey", "PT:", "English"]
  },
  "beIN Sports 7 HD (MENA)": {
    searchKeywords: ["Ar-B_SPORT7", "B_Sports_HD7", "beIN.7.4K", "beIN Sports 7"],
    excludeKeywords: ["FR:", "UK:", "US:", "Turkey", "PT:", "English"]
  },

  // ===== beIN SPORTS ENGLISH MENA =====
  "beIN Sports English 1": {
    searchKeywords: ["beIN.English.1.FHD", "beIN.English.1.SD", "beIN.English.1.4K", "beIN-SPORTS 1 English"],
    excludeKeywords: ["FR:", "Turkey", "US:", "AR|"]
  },
  "beIN Sports English 2": {
    searchKeywords: ["beIN.English.2.FHD", "beIN.English.2.SD", "beIN.English.2.4K", "beIN-SPORTS 2 English"],
    excludeKeywords: ["FR:", "Turkey", "US:", "AR|"]
  },
  "beIN Sports English 3": {
    searchKeywords: ["beIN.English.3.FHD", "beIN.English.3.HD", "beIN.English.3.SD", "beIN.English.3.4K", "beIN-SPORTS 3 English"],
    excludeKeywords: ["FR:", "Turkey", "US:", "AR|"]
  },

  // ===== beIN SPORTS PREMIUM =====
  "beIN Sports Premium 1 HD": {
    searchKeywords: ["beIN Sports 1 Premium", "beIN.8.4K", "Ar-B_SPORT_P1"],
    excludeKeywords: ["FR:", "Turkey", "English"]
  },
  "beIN Sports Premium 2 HD": {
    searchKeywords: ["beIN Sports 2 Premium", "beIN.9.4K", "Ar-B_SPORT_P2"],
    excludeKeywords: ["FR:", "Turkey", "English"]
  },
  "beIN Sports Premium 3 HD": {
    searchKeywords: ["beIN Sports Premium 3", "beIN Sports 3 Premium", "Ar-B_SPORT_P3"],
    excludeKeywords: ["FR:", "Turkey", "English"]
  },

  // ===== beIN SPORTS FRENCH =====
  "beIN Sports 1 (France)": {
    searchKeywords: ["Fr-B_Sport1_(b)", "beIN.French.1.FHD", "FR: beIN Sports 1"],
    excludeKeywords: ["UK:", "AR|", "MENA", "Turkey"]
  },
  "beIN Sports 2 (France)": {
    searchKeywords: ["Fr-B_Sport2_(b)", "beIN.French.2.FHD", "FR: beIN Sports 2"],
    excludeKeywords: ["UK:", "AR|", "MENA", "Turkey"]
  },
  "beIN Sports 3 (France)": {
    searchKeywords: ["Fr-B_Sport3_(b)", "beIN.French.3.FHD", "FR: beIN Sports 3"],
    excludeKeywords: ["UK:", "AR|", "MENA", "Turkey"]
  },

  // ===== ESPN US =====
  "ESPN USA": {
    searchKeywords: ["US: ESPN", "ESPN USA", "US-ESPN"],
    excludeKeywords: ["UK:", "BR:", "AR|", "MEX:"]
  },
  "ESPN 2 USA": {
    searchKeywords: ["US: ESPN 2", "ESPN2 USA", "US-ESPN2"],
    excludeKeywords: ["UK:", "BR:", "AR|", "MEX:"]
  },
  "ESPN Deportes": {
    searchKeywords: ["US: ESPN Deportes", "ESPN Deportes USA"],
    excludeKeywords: ["MEX:", "AR|", "BR:"]
  },

  // ===== DAZN =====
  "DAZN 1 (Germany)": {
    searchKeywords: ["DE: DAZN 1", "DAZN 1 DE", "DE-DAZN 1"],
    excludeKeywords: ["UK:", "IT:", "ES:", "CA:"]
  },
  "DAZN 2 (Germany)": {
    searchKeywords: ["DE: DAZN 2", "DAZN 2 DE", "DE-DAZN 2"],
    excludeKeywords: ["UK:", "IT:", "ES:", "CA:"]
  },
  "DAZN LaLiga (Spain)": {
    searchKeywords: ["ES: DAZN LaLiga", "DAZN LaLiga", "ES-DAZN LaLiga"],
    excludeKeywords: ["UK:", "DE:", "IT:"]
  },

  // ===== SUPERSPORT AFRICA =====
  "SuperSport Premier League": {
    searchKeywords: ["SuperSport Premier League", "SS Premier League", "SSport PL"],
    excludeKeywords: ["UK:", "beIN"]
  },
  "SuperSport Football": {
    searchKeywords: ["SuperSport Football", "SS Football", "SSport Football"],
    excludeKeywords: ["UK:", "Sky"]
  },
  "SuperSport LaLiga": {
    searchKeywords: ["SuperSport LaLiga", "SS LaLiga", "SSport LaLiga"],
    excludeKeywords: ["ES:", "UK:"]
  },

  // ===== CANAL+ =====
  "Canal+ Sport (Poland)": {
    searchKeywords: ["PL: Canal+ Sport", "Canal+ Sport PL"],
    excludeKeywords: ["FR:", "ES:", "PT:"]
  },
  "Canal+ Foot (France)": {
    searchKeywords: ["FR: Canal+ Foot", "Canal+ Foot"],
    excludeKeywords: ["PL:", "ES:", "PT:"]
  },

  // ===== MOVISTAR =====
  "Movistar LaLiga": {
    searchKeywords: ["ES: Movistar LaLiga", "Movistar LaLiga", "M. LaLiga"],
    excludeKeywords: ["UK:", "PT:", "AR|"]
  },
  "Movistar Champions League": {
    searchKeywords: ["ES: Movistar Liga de Campeones", "Movistar Champions", "M. Champions"],
    excludeKeywords: ["UK:", "PT:", "AR|"]
  },

  // ===== ZIGGO SPORT (Netherlands) =====
  "Ziggo Sport Voetbal": {
    searchKeywords: ["NL: Ziggo Sport Voetbal", "Ziggo Sport Football"],
    excludeKeywords: ["UK:", "DE:", "BE:"]
  },
  "Ziggo Sport Racing": {
    searchKeywords: ["NL: Ziggo Sport Racing", "Ziggo Racing"],
    excludeKeywords: ["UK:", "DE:", "BE:"]
  }
};

// Update channels
let updated = 0;
for (const channel of epgData.channels) {
  if (verifiedKeywords[channel.name]) {
    channel.searchKeywords = verifiedKeywords[channel.name].searchKeywords;
    channel.excludeKeywords = verifiedKeywords[channel.name].excludeKeywords;
    updated++;
    console.log(`✅ Updated: ${channel.name}`);
  }
}

// Save updated file
epgData.lastUpdated = new Date().toISOString().split('T')[0];
epgData.version = "2.0";
fs.writeFileSync(epgPath, JSON.stringify(epgData, null, 2));

console.log(`\n📊 Update Complete:`);
console.log(`   Channels updated: ${updated}/${epgData.channels.length}`);
console.log(`   Remaining: ${epgData.channels.length - updated}`);
console.log(`\n💾 Saved to: ${epgPath}`);
