const EPGService = require('../services/epg');

async function checkEPGPrograms() {
  const epg = new EPGService();
  const matches = await epg.getAllFootballMatchesFromEPG(null, 24);

  console.log('Total EPG football programs:', matches.length);
  console.log('\n📺 Sample EPG programs:\n');

  matches.slice(0, 20).forEach((m, i) => {
    console.log(`${i+1}. ${m.title}`);
    console.log(`   Channel: ${m.channelName}`);
    console.log(`   Time: ${new Date(m.start).toLocaleString()}`);

    // Try to parse teams
    const EPGService = require('../services/epg');
    const epgSvc = new EPGService();
    const teams = epgSvc.parseMatchTitle(m.title);
    if (teams) {
      console.log(`   Teams: ${teams.homeTeam} vs ${teams.awayTeam}`);
    } else {
      console.log(`   Teams: Could not parse`);
    }
    console.log('');
  });
}

checkEPGPrograms()
  .then(() => process.exit(0))
  .catch(e => { console.error(e); process.exit(1); });
