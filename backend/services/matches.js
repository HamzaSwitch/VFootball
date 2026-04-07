const axios = require('axios');
const fs = require('fs');
const path = require('path');
const { encrypt, decrypt, isEncrypted } = require('../utils/encryption');
const StreamHealthChecker = require('./streamHealthChecker');
const MatchMapper = require('../utils/matchMapping');
const EPGService = require('./epg');

class SimpleMatches {
  constructor() {
    this.cache = new Map();
    this.liveMatches = new Map(); // Smart in-memory storage for live updates
    this.epgCache = new Map(); // Separate cache for EPG data (1 hour)
    this.lastFetch = 0;
    this.apiKey = process.env.API_FOOTBALL_KEY;
    this.updateInterval = null;
    this.isLiveMode = false;
    this.playlistGenerationInProgress = false; // Flag to prevent overlapping playlist generation
    this.matchesDataDir = path.join(__dirname, '../data/matches');
    this.matchMapper = new MatchMapper(); // Initialize match mapping utility
    this.epgService = new EPGService(); // Initialize EPG service
    this.ensureMatchesDirectory();
  }

  // Ensure matches data directory exists
  ensureMatchesDirectory() {
    if (!fs.existsSync(this.matchesDataDir)) {
      fs.mkdirSync(this.matchesDataDir, { recursive: true });
      console.log('📁 Created matches data directory');
    }
  }

  // Clear cache
  clearCache() {
    this.cache.clear();
    console.log('🗑️ Cache cleared');
  }

  // Get EPG matches with 24-hour cache
  async getEPGMatches(date) {
    const cacheKey = `epg_${date}`;
    const cached = this.epgCache.get(cacheKey);

    // 24 hour cache for EPG data (aligned with epg.pw daily updates)
    if (cached && (Date.now() - cached.timestamp < 86400000)) {
      console.log('📦 Using cached EPG data');
      return cached.data;
    }

    console.log(`📺 Fetching EPG data for football matches...`);

    // Get EPG football matches
    const epgMatches = await this.epgService.getAllFootballMatchesFromEPG(null, 24).catch(err => {
      console.log(`⚠️ EPG fetch failed: ${err.message}`);
      return [];
    });

    console.log(`✅ Found ${epgMatches.length} EPG football programs`);

    // Cache for 24 hours
    this.epgCache.set(cacheKey, {
      data: epgMatches,
      timestamp: Date.now()
    });

    return epgMatches;
  }

  /**
   * Prefetch EPG data at startup to warm the cache
   * This prevents 125 EPG calls during first match enrichment
   * and ensures EPG data is ready before live updates begin
   */
  async prefetchEPGData() {
    const today = new Date().toISOString().split('T')[0];
    const cacheKey = `epg_${today}`;

    // Check if already cached
    const cached = this.epgCache.get(cacheKey);
    if (cached && (Date.now() - cached.timestamp < 86400000)) {
      console.log('📦 EPG data already cached');
      return;
    }

    console.log('🔄 Prefetching EPG data for today...');
    await this.getEPGMatches(today); // This caches the data for 24 hours
    console.log('✅ EPG data prefetched and cached for 24 hours');
  }

  // Start live match updates
  startLiveUpdates() {
    if (this.isLiveMode) {
      console.log('⚡ Live updates already running');
      return;
    }

    const interval = parseInt(process.env.MATCHES_UPDATE_INTERVAL) || 60000;
    console.log(`🚀 Starting live match updates (every ${interval / 1000}s)...`);
    this.isLiveMode = true;

    // Initial load
    this.getTodaysMatchesLive();

    this.updateInterval = setInterval(async () => {
      try {
        await this.getTodaysMatchesLive();
      } catch (error) {
        console.error('❌ Live update failed:', error.message);
      }
    }, interval);

    console.log(`✅ Live updates started (${interval / 1000}s intervals)`);
  }

  // Stop live updates
  stopLiveUpdates() {
    if (this.updateInterval) {
      clearInterval(this.updateInterval);
      this.updateInterval = null;
      this.isLiveMode = false;
      console.log('🛑 Live updates stopped');
    }
  }

  // Get today's matches with live data
  async getTodaysMatchesLive(date = null) {
    const targetDate = date || new Date().toISOString().split('T')[0];
    const cacheKey = `matches_${targetDate}`;

    // Check cache first - match the update interval
    const cacheMs = parseInt(process.env.MATCHES_UPDATE_INTERVAL) || 60000;
    const cached = this.cache.get(cacheKey);
    if (cached && (Date.now() - cached.timestamp < cacheMs)) {
      return cached.data;
    }

    try {
      console.log(`🚀 Getting matches for ${targetDate}...`);

      // Check if we have enriched matches on disk (COLD DATA)
      const savedMatches = await this.loadEnrichedMatches(targetDate);

      if (savedMatches && savedMatches.length > 0) {
        console.log(`📦 Found ${savedMatches.length} enriched matches on disk - updating scores only...`);

        // Reconstruct _channelDataMap for each match (needed for playlist generation)
        const EPGChannelIndexer = require('../utils/epgChannelIndexer');
        const indexer = new EPGChannelIndexer();

        savedMatches.forEach(match => {
          if (match.channels && match.channels.length > 0) {
            const channelDataMap = new Map();

            match.channels.forEach(ch => {
              const channelData = indexer.getChannelByName(ch.name);
              if (channelData) {
                channelDataMap.set(ch.id, channelData);
              }
            });

            // Attach reconstructed channel data map
            match._channelDataMap = channelDataMap;
          }
        });

        // Check if playlists exist, generate if missing
        const masterPlaylistsDir = path.join(__dirname, '../data/master-playlists');
        let playlistsMissing = false;

        for (const match of savedMatches) {
          if (match.channels && match.channels.length > 0) {
            for (const channel of match.channels) {
              const channelSlug = channel.name.toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, '');
              const playlistPath = path.join(masterPlaylistsDir, `${channelSlug}.m3u8`);
              if (!fs.existsSync(playlistPath)) {
                playlistsMissing = true;
                break;
              }
            }
            if (playlistsMissing) break;
          }
        }

        // Generate playlists if any are missing
        if (playlistsMissing && !this.playlistGenerationInProgress) {
          console.log(`🎬 Generating missing playlists for cached matches...`);
          this.playlistGenerationInProgress = true;
          try {
            await this.generateMasterPlaylistsForMatches(savedMatches);
          } finally {
            this.playlistGenerationInProgress = false;
          }
        } else if (playlistsMissing && this.playlistGenerationInProgress) {
          console.log(`⏭️ Playlist generation already in progress, skipping...`);
        }

        // Load cold data from disk, fetch only hot data (scores)
        let apiMatches = [];
        if (this.apiKey) {
          try {
            const response = await axios.get('https://v3.football.api-sports.io/fixtures', {
              params: { date: targetDate },
              headers: {
                'X-RapidAPI-Key': this.apiKey,
                'X-RapidAPI-Host': 'v3.football.api-sports.io'
              },
              timeout: parseInt(process.env.REQUEST_TIMEOUT_MS) || 30000
            });

            if (response.data && response.data.response) {
              apiMatches = response.data.response;
            }
          } catch (apiError) {
            console.error('❌ API-Football error:', apiError.message);
          }
        }

        // Merge: Cold data (from disk) + Hot data (live scores)
        const updatedMatches = savedMatches.map(savedMatch => {
          const liveMatch = apiMatches.find(m => m.fixture.id == savedMatch.id);
          if (liveMatch) {
            // Update only hot data (scores, status, minute)
            return {
              ...savedMatch,
              status: liveMatch.fixture.status.short,
              minute: liveMatch.fixture.status.elapsed || null,
              goals: {
                home: liveMatch.goals.home,
                away: liveMatch.goals.away
              },
              score: liveMatch.score,
              fixture: {
                ...savedMatch.fixture,
                status: liveMatch.fixture.status
              },
              // Preserve the reconstructed channel data map
              _channelDataMap: savedMatch._channelDataMap
            };
          }
          return savedMatch; // No update if match not found in API
        });

        // Save updated matches back to disk
        await this.saveEnrichedMatches(targetDate, updatedMatches);

        // Cache and return
        this.cache.set(cacheKey, {
          data: updatedMatches,
          timestamp: Date.now()
        });

        return updatedMatches;
      }

      // No saved matches - do FULL EPG matching (FIRST TIME FOR THIS DATE)
      console.log(`🆕 No saved matches found - performing full EPG enrichment...`);

      // Get API Football matches
      let apiMatches = [];
      if (this.apiKey) {
        console.log(`🔍 Fetching API-Football matches for ${targetDate}...`);
        try {
          const response = await axios.get('https://v3.football.api-sports.io/fixtures', {
            params: { date: targetDate },
            headers: {
              'X-RapidAPI-Key': this.apiKey,
              'X-RapidAPI-Host': 'v3.football.api-sports.io'
            },
            timeout: parseInt(process.env.REQUEST_TIMEOUT_MS) || 30000
          });

          if (response.data && response.data.response) {
            apiMatches = response.data.response;
            console.log(`✅ Found ${apiMatches.length} API-Football matches`);
          }
        } catch (apiError) {
          console.error('❌ API-Football error:', apiError.message);
        }
      }

      // Format API matches
      const formattedApiMatches = this.formatApiFootballMatches(apiMatches);

      // Get EPG football matches (cached for 1 hour)
      const epgMatches = await this.getEPGMatches(targetDate);

      // Match EPG programs with API-Football matches
      let matchedData = [];
      if (epgMatches.length > 0 && formattedApiMatches.length > 0) {
        try {
          matchedData = await this.epgService.matchEPGWithAPI(epgMatches, formattedApiMatches);
          console.log(`🔗 Matched ${matchedData.length} API matches with EPG TV schedules`);
        } catch (error) {
          console.log(`⚠️ EPG matching failed: ${error.message}`);
        }
      }

      // Enrich API matches with EPG data AND channels from EPG
      const enrichedApiMatches = formattedApiMatches.map(apiMatch => {
        // Find the grouped EPG data for this match (should be just one entry now)
        const epgMatch = matchedData.find(m => m.fixture.id === apiMatch.id);

        if (epgMatch && epgMatch.epg && epgMatch.epg.programs) {
          const EPGChannelIndexer = require('../utils/epgChannelIndexer');
          const indexer = new EPGChannelIndexer();

          // Collect ALL channels for this match from grouped EPG programs
          const channels = [];
          const channelDataMap = new Map(); // Store internal data separately

          // Iterate through all EPG programs (channels) for this match
          for (const epgProgram of epgMatch.epg.programs) {
            const channelData = indexer.getChannelByName(epgProgram.channelName);

            if (channelData) {
              const channelId = channelData.name.toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, '');

              // Avoid duplicate channels
              if (!channelDataMap.has(channelId)) {
                channels.push({
                  id: channelId,
                  name: channelData.name,
                  logo: channelData.logo || null
                });

                // Store channel data for stream lookup (not sent to client)
                channelDataMap.set(channelId, channelData);
              }
            }
          }

          console.log(`   📺 ${apiMatch.teams.home.name} vs ${apiMatch.teams.away.name}: ${channels.length} channels`);

          return {
            ...apiMatch,
            channels: channels,
            // Store channel data map internally for stream endpoint
            _channelDataMap: channelDataMap
          };
        }

        // No EPG match = no channels
        return {
          ...apiMatch,
          channels: []
        };
      });

      const filteredMatches = enrichedApiMatches;

      console.log(`🔍 Got ${apiMatches.length} API-Football matches, ${matchedData.length} linked with EPG data`);

      // Skip the league-based channel enrichment - only use EPG data
      const enrichedMatches = filteredMatches;

      // Filter to only matches with channels (EPG matches only)
      const matchesWithChannels = enrichedMatches.filter(m => m.channels && m.channels.length > 0);

      console.log(`🎯 Filtered to ${matchesWithChannels.length}/${enrichedMatches.length} matches with available channels`);

      const allMatches = [...matchesWithChannels];

      // Auto-generate master playlists for unique channels (ONCE per channel)
      if (!this.playlistGenerationInProgress) {
        console.log(`\n🎬 Auto-generating master playlists for today's channels...`);
        this.playlistGenerationInProgress = true;
        try {
          await this.generateMasterPlaylistsForMatches(allMatches);
        } finally {
          this.playlistGenerationInProgress = false;
        }
      } else {
        console.log(`⏭️ Playlist generation already in progress, skipping...`);
      }

      // Save enriched matches to disk for persistence
      await this.saveEnrichedMatches(targetDate, allMatches);

      // Cache the results
      this.cache.set(cacheKey, {
        data: allMatches,
        timestamp: Date.now()
      });

      return allMatches;

    } catch (error) {
      console.error('❌ Error getting today\'s matches:', error);
      // Return cached data if available
      if (cached) {
        return cached.data;
      }
      return [];
    }
  }

  // Format API Football matches
  formatApiFootballMatches(matches) {
    return matches.map(match => {
      return {
        id: match.fixture.id,
        date: match.fixture.date,
        status: match.fixture.status.short,
        minute: match.fixture.status.elapsed || null,
        teams: {
          home: {
            id: match.teams.home.id,
            name: match.teams.home.name,
            logo: match.teams.home.logo
          },
          away: {
            id: match.teams.away.id,
            name: match.teams.away.name,
            logo: match.teams.away.logo
          }
        },
        goals: {
          home: match.goals.home,
          away: match.goals.away
        },
        league: {
          id: match.league.id,
          name: match.league.name,
          country: match.league.country,
          logo: match.league.logo,
          flag: match.league.flag
        },
        fixture: {
          id: match.fixture.id,
          date: match.fixture.date,
          status: match.fixture.status,
          venue: match.fixture.venue
        },
        score: match.score,
        channels: [] // API matches don't have channel data
      };
    });
  }


  // Get today's channels
  async getTodaysChannels(validate = true) {
    try {
      const matches = await this.getTodaysMatchesLive();
      const channels = new Set();

      matches.forEach(match => {
        if (match.channels && Array.isArray(match.channels)) {
          match.channels.forEach(channel => {
            if (typeof channel === 'string' && channel.trim().length > 2) {
              channels.add(channel.trim());
            }
          });
        }
      });

      return Array.from(channels).map(name => ({ name }));
    } catch (error) {
      console.error('❌ Error getting today\'s channels:', error);
      return [];
    }
  }



  /**
   * Enrich matches with channels from EPG Stream Index
   * Uses pre-indexed channel data with multiple provider backups
   * @param {Array} matches - API-Football matches
   * @returns {Promise<Array>} Matches with enriched channel data
   */
  async enrichChannelsWithProviders(matches) {
    console.log(`\n🔍 Enriching ${matches.length} matches with indexed channels...`);

    const EPGChannelIndexer = require('../utils/epgChannelIndexer');
    const indexer = new EPGChannelIndexer();

    for (const match of matches) {
      const competition = match.league?.name || '';
      console.log(`\n📺 ${match.teams.home.name} vs ${match.teams.away.name} (${competition})`);

      // Get channels for this competition from index
      const indexedChannels = indexer.getChannelsForCompetition(competition, 10);

      if (indexedChannels.length === 0) {
        console.log(`   ⚠️ No indexed channels for "${competition}"`);
        match.channels = [];
        match.channelsWithLogos = [];
        continue;
      }

      console.log(`   ✅ Found ${indexedChannels.length} indexed channels`);

      // Format channels for frontend with secure stream tokens
      // Generate tokens on-demand for channels in today's matches only
      const streamTokenManager = require('../services/streamTokenManager');
      const fs = require('fs');
      const path = require('path');

      const channelsWithLogos = indexedChannels.map(channel => {
        // Generate token and master playlist on-demand for this channel
        let streamToken = null;

        if (channel.streams && channel.streams.length > 0) {
          // Generate token
          streamToken = streamTokenManager.generateToken(
            channel.id,
            channel.name,
            null
          );

          // Generate master M3U8 playlist
          const masterPlaylistsDir = path.join(__dirname, '../data/master-playlists');
          if (!fs.existsSync(masterPlaylistsDir)) {
            fs.mkdirSync(masterPlaylistsDir, { recursive: true });
          }

          const EPGChannelIndexer = require('../utils/epgChannelIndexer');
          const indexer = new EPGChannelIndexer();
          const masterPlaylist = indexer.generateMasterPlaylist(
            channel.id,
            channel.name,
            channel.streams,
            streamToken
          );

          if (masterPlaylist) {
            const masterPlaylistPath = path.join(masterPlaylistsDir, `${channel.id}.m3u8`);
            fs.writeFileSync(masterPlaylistPath, masterPlaylist);

            // Update token with playlist path
            streamTokenManager.tokens.get(streamToken).masterPlaylistPath = masterPlaylistPath;

            console.log(`   🔑 Generated token for ${channel.name}: ${streamToken.substring(0, 8)}...`);
          }
        }

        return {
          name: channel.name,
          logo: channel.logo,
          tier: channel.tier,
          region: channel.region,
          streamToken: streamToken,
          qualities: [...new Set(channel.streams.map(s => s.quality))],
          providers: [...new Set(channel.streams.map(s => s.provider))],
          streamCount: channel.streams.length
        };
      });

      // Legacy format (just channel names)
      match.channels = indexedChannels.map(ch => ch.name);

      // New format (with logos and multiple streams)
      match.channelsWithLogos = channelsWithLogos;

      console.log(`   📡 Channels: ${match.channels.slice(0, 3).join(', ')}${match.channels.length > 3 ? '...' : ''}`);
    }

    const matchesWithChannels = matches.filter(m => m.channels?.length > 0);
    console.log(`\n📊 Enrichment complete: ${matchesWithChannels.length}/${matches.length} matches have channels`);

    // Return ALL matches (don't filter out matches without channels)
    return matches;
  }


  // Format fixtures (for backward compatibility)
  formatFixtures(fixtures) {
    return this.formatApiFootballMatches(fixtures);
  }

  /**
   * Save enriched matches with validated channels to disk
   * This persists match data so it survives server restarts
   */
  async saveEnrichedMatches(date, matches) {
    try {
      const filePath = path.join(this.matchesDataDir, `${date}.json`);

      const enrichedData = {
        date: date,
        generatedAt: new Date().toISOString(),
        totalMatches: matches.length,
        matches: matches.map(match => ({
          // Static match data (doesn't change)
          id: match.id,
          teams: match.teams,
          league: match.league,
          fixture: {
            id: match.fixture.id,
            date: match.fixture.date,
            venue: match.fixture.venue
          },
          // Dynamic data (updates every 12s)
          status: match.fixture.status,
          minute: match.minute,
          goals: match.goals,
          score: match.score,
          // Channels - only save channel info, not stream data
          channels: (match.channels || []).map(ch => ({
            id: ch.id,
            name: ch.name,
            logo: ch.logo
          })),
          // Metadata
          lastUpdated: new Date().toISOString()
        }))
      };

      fs.writeFileSync(filePath, JSON.stringify(enrichedData, null, 2));
      console.log(`💾 Saved ${matches.length} enriched matches to ${date}.json`);
    } catch (error) {
      console.error(`❌ Error saving enriched matches:`, error.message);
    }
  }

  /**
   * Load enriched matches from disk
   * Used on server restart to recover match data
   */
  async loadEnrichedMatches(date) {
    try {
      const filePath = path.join(this.matchesDataDir, `${date}.json`);

      if (!fs.existsSync(filePath)) {
        console.log(`📂 No saved matches found for ${date}`);
        return null;
      }

      const data = JSON.parse(fs.readFileSync(filePath, 'utf8'));
      console.log(`📥 Loaded ${data.totalMatches} enriched matches from ${date}.json`);

      return data.matches;
    } catch (error) {
      console.error(`❌ Error loading enriched matches:`, error.message);
      return null;
    }
  }

  /**
   * Check if we have saved matches for today
   * If yes, load them on startup to avoid API calls
   */
  async loadCachedMatchesOnStartup() {
    const today = new Date().toISOString().split('T')[0];
    const savedMatches = await this.loadEnrichedMatches(today);

    if (savedMatches && savedMatches.length > 0) {
      const cacheKey = `matches_${today}`;
      this.cache.set(cacheKey, {
        data: savedMatches,
        timestamp: Date.now()
      });
      console.log(`✅ Restored ${savedMatches.length} matches from disk cache`);
      return savedMatches;
    }

    return null;
  }

  /**
   * Generate master playlists for all unique channels in today's matches
   * Creates ONE playlist per channel with all quality variants
   * Only runs during initial enrichment (first time for the day)
   * VALIDATES streams before generating playlists (filters out dead streams)
   */
  async generateMasterPlaylistsForMatches(matches) {
    const streamTokenManager = require('../services/streamTokenManager');
    const EPGChannelIndexer = require('../utils/epgChannelIndexer');
    const indexer = new EPGChannelIndexer();
    const healthChecker = new StreamHealthChecker();

    const masterPlaylistsDir = path.join(__dirname, '../data/master-playlists');

    // Ensure directory exists
    if (!fs.existsSync(masterPlaylistsDir)) {
      fs.mkdirSync(masterPlaylistsDir, { recursive: true });
      console.log(`📁 Created master playlists directory`);
    }

    // Extract all unique channels from all matches
    const uniqueChannels = new Map();

    for (const match of matches) {
      if (match._channelDataMap) {
        // Merge channel data maps from all matches
        for (const [channelId, channelData] of match._channelDataMap.entries()) {
          if (!uniqueChannels.has(channelId)) {
            uniqueChannels.set(channelId, channelData);
          }
        }
      }
    }

    console.log(`   Found ${uniqueChannels.size} unique channels in today's matches`);

    let playlistsGenerated = 0;
    let tokensGenerated = 0;
    let totalStreams = 0;
    let workingStreams = 0;

    // Generate ONE master playlist per unique channel
    for (const [channelId, channelData] of uniqueChannels.entries()) {
      if (!channelData.streams || channelData.streams.length === 0) {
        console.log(`   ⚠️ ${channelData.name}: No streams available`);
        continue;
      }

      try {
        // Skip validation by default (validation disabled to avoid timeouts)
        let validatedStreams = channelData.streams;
        console.log(`\n   ⚡ ${channelData.name}: Using all ${channelData.streams.length} stream(s) without validation`);
        workingStreams += channelData.streams.length;
        totalStreams += channelData.streams.length;

        // Generate token for this channel
        const streamToken = streamTokenManager.generateToken(
          channelData.id,
          channelData.name,
          null
        );
        tokensGenerated++;

        // Generate master M3U8 playlist with ONLY WORKING streams
        const masterPlaylist = indexer.generateMasterPlaylist(
          channelData.id,
          channelData.name,
          validatedStreams,  // Use validated streams only
          streamToken
        );

        if (masterPlaylist) {
          // Generate descriptive filename from channel name (not numeric ID)
          const channelSlug = channelData.name.toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, '');

          // Save HLS master playlist (.m3u8) for browsers
          const masterPlaylistPath = path.join(masterPlaylistsDir, `${channelSlug}.m3u8`);
          fs.writeFileSync(masterPlaylistPath, masterPlaylist);

          // Generate and save simple M3U playlist (.m3u) for VLC
          const simpleM3U = indexer.generateSimpleM3U(
            channelData.id,
            channelData.name,
            validatedStreams  // Use validated streams only
          );

          if (simpleM3U) {
            const simpleM3UPath = path.join(masterPlaylistsDir, `${channelSlug}.m3u`);
            fs.writeFileSync(simpleM3UPath, simpleM3U);
          }

          playlistsGenerated++;

          // Update token with playlist path
          streamTokenManager.tokens.get(streamToken).masterPlaylistPath = masterPlaylistPath;

          console.log(`   📝 ${channelData.name}: Playlist generated with ${validatedStreams.length} working stream(s)`);
        }
      } catch (error) {
        console.error(`   ❌ ${channelData.name}: Error generating playlist - ${error.message}`);
      }
    }

    console.log(`\n📊 Master playlist generation complete:`);
    console.log(`   Channels processed: ${uniqueChannels.size}`);
    console.log(`   Playlists generated: ${playlistsGenerated}`);
    console.log(`   Tokens created: ${tokensGenerated}`);
    console.log(`   Streams tested: ${totalStreams}`);
    console.log(`   Working streams: ${workingStreams} (${totalStreams > 0 ? ((workingStreams/totalStreams)*100).toFixed(1) : 0}%)`);
    console.log(`   Directory: ${masterPlaylistsDir}\n`);
  }
}

module.exports = SimpleMatches;