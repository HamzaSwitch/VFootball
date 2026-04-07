const SimpleMatches = require('../services/matches');

async function checkChannels() {
  const service = new SimpleMatches();
  const matches = await service.getTodaysMatchesLive();

  const withChannels = matches.filter(m => m.channels && m.channels.length > 0);
  const withoutChannels = matches.filter(m => !m.channels || m.channels.length === 0);

  console.log('\n📊 CHANNEL ASSIGNMENT CHECK:\n');
  console.log('Total matches:', matches.length);
  console.log('With channels:', withChannels.length);
  console.log('Without channels:', withoutChannels.length);

  console.log('\n✅ Sample match WITH channels:');
  if(withChannels[0]) {
    console.log('  Match:', withChannels[0].teams.home.name, 'vs', withChannels[0].teams.away.name);
    console.log('  Channels:', withChannels[0].channels);
    console.log('  Has EPG:', !!withChannels[0].epg);
  }

  console.log('\n❌ Sample match WITHOUT channels:');
  if(withoutChannels[0]) {
    console.log('  Match:', withoutChannels[0].teams.home.name, 'vs', withoutChannels[0].teams.away.name);
    console.log('  Channels:', withoutChannels[0].channels);
    console.log('  Has EPG:', !!withoutChannels[0].epg);
  }

  console.log('\n📋 All matches with channels:');
  withChannels.forEach((m, i) => {
    console.log(`${i+1}. ${m.teams.home.name} vs ${m.teams.away.name}`);
    console.log(`   Channels: ${m.channels.join(', ')}`);
    console.log(`   EPG: ${m.epg ? m.epg.channelName : 'N/A'}`);
  });
}

checkChannels()
  .then(() => process.exit(0))
  .catch(e => { console.error(e); process.exit(1); });
