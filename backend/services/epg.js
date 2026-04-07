const axios = require('axios');
const ChannelMapper = require('../utils/channelMapping');

/**
 * EPG Service
 * Fetches Electronic Program Guide data from epg.pw
 */
class EPGService {
  constructor() {
    this.baseUrl = 'https://epg.pw/api';
    this.channelMapper = new ChannelMapper();
    this.cache = new Map();
    this.cacheTimeout = 86400000; // 24 hour cache (aligned with epg.pw daily updates)
    console.log('📺 EPG Service initialized');
  }

  /**
   * Fetch EPG schedule for a specific channel
   * @param {string} channelId - EPG channel ID
   * @returns {Promise<Object>} EPG schedule data
   */
  async getChannelSchedule(channelId) {
    if (!channelId) {
      throw new Error('Channel ID is required');
    }

    // Check cache
    const cacheKey = `epg_${channelId}`;
    const cached = this.cache.get(cacheKey);
    if (cached && (Date.now() - cached.timestamp < this.cacheTimeout)) {
      console.log(`📦 EPG cache hit for channel ${channelId}`);
      return cached.data;
    }

    try {
      console.log(`🔍 Fetching EPG for channel ${channelId}...`);
      const response = await axios.get(`${this.baseUrl}/epg.json`, {
        params: { channel_id: channelId },
        timeout: 10000
      });

      const schedule = response.data;

      // Normalize the response - API returns 'epg_list' array, rename to 'programmes'
      if (schedule.epg_list && !schedule.programmes) {
        schedule.programmes = schedule.epg_list.map(prog => ({
          ...prog,
          start: prog.start_date || prog.start,
          stop: prog.end_date || prog.stop,
          title: prog.title,
          desc: prog.desc,
          category: prog.category
        }));
      }

      // Cache the result
      this.cache.set(cacheKey, {
        data: schedule,
        timestamp: Date.now()
      });

      console.log(`✅ EPG fetched for channel ${channelId}: ${schedule.programmes?.length || 0} programs`);
      return schedule;
    } catch (error) {
      console.error(`❌ Failed to fetch EPG for channel ${channelId}:`, error.message);
      throw error;
    }
  }

  /**
   * Get current/upcoming program for a channel
   * @param {string} channelId - EPG channel ID
   * @returns {Promise<Object>} Current program info
   */
  async getCurrentProgram(channelId) {
    const schedule = await this.getChannelSchedule(channelId);

    if (!schedule || !schedule.programmes) {
      return null;
    }

    const now = Date.now();
    const currentProgram = schedule.programmes.find(prog => {
      const start = new Date(prog.start).getTime();
      const end = new Date(prog.stop).getTime();
      return now >= start && now <= end;
    });

    return currentProgram || null;
  }

  /**
   * Get upcoming programs for a channel
   * @param {string} channelId - EPG channel ID
   * @param {number} hours - How many hours ahead to look
   * @returns {Promise<Array>} Upcoming programs
   */
  async getUpcomingPrograms(channelId, hours = 24) {
    const schedule = await this.getChannelSchedule(channelId);

    if (!schedule || !schedule.programmes) {
      return [];
    }

    const now = Date.now();
    const maxTime = now + (hours * 3600000);

    return schedule.programmes.filter(prog => {
      const start = new Date(prog.start).getTime();
      return start >= now && start <= maxTime;
    });
  }

  /**
   * Find football matches in EPG for a specific channel
   * @param {string} channelId - EPG channel ID
   * @param {number} hours - How many hours ahead to look
   * @returns {Promise<Array>} Football matches from EPG
   */
  async getFootballMatchesFromEPG(channelId, hours = 24) {
    const programs = await this.getUpcomingPrograms(channelId, hours);

    // Football-related keywords
    const footballKeywords = [
      'football', 'soccer', 'premier league', 'champions league', 'europa league',
      'la liga', 'serie a', 'bundesliga', 'ligue 1', 'liga mx',
      'copa', 'uefa', 'fifa', 'world cup', 'euro', 'vs', 'v.',
      'match', 'live', 'derby'
    ];

    return programs.filter(prog => {
      const title = (prog.title || '').toLowerCase();
      const desc = (prog.desc || '').toLowerCase();
      const combined = `${title} ${desc}`;

      return footballKeywords.some(keyword => combined.includes(keyword));
    }).map(prog => ({
      title: prog.title,
      description: prog.desc,
      start: prog.start,
      stop: prog.stop,
      channelId: channelId,
      category: prog.category
    }));
  }

  /**
   * Get football matches from all channels in our database
   * @param {string} competition - Optional competition filter
   * @param {number} hours - How many hours ahead to look
   * @returns {Promise<Array>} All football matches from EPG
   */
  async getAllFootballMatchesFromEPG(competition = null, hours = 24) {
    console.log(`🔍 Fetching EPG football matches${competition ? ` for ${competition}` : ''}...`);

    // Load stream index to check which channels have streams
    const fs = require('fs');
    const path = require('path');
    const indexPath = path.join(__dirname, '../data/epg-stream-index.json');

    let streamIndex = null;
    try {
      if (fs.existsSync(indexPath)) {
        streamIndex = JSON.parse(fs.readFileSync(indexPath, 'utf8'));
      }
    } catch (error) {
      console.warn('⚠️ Could not load stream index:', error.message);
    }

    // Get relevant channels
    let channels;
    if (competition) {
      channels = this.channelMapper.getEpgChannelsForCompetition(competition);
    } else {
      // Get all channels with EPG IDs
      channels = this.channelMapper.getAllChannels()
        .filter(ch => ch.epgId !== null)
        .map(ch => ({
          name: ch.name,
          epgId: ch.epgId,
          tier: ch.tier,
          region: ch.region
        }));
    }

    // Filter to only channels that have streams in the index
    if (streamIndex && streamIndex.channels) {
      const channelsWithStreams = streamIndex.channels
        .filter(ch => ch.streams && ch.streams.length > 0)
        .map(ch => ch.name);

      const beforeCount = channels.length;
      channels = channels.filter(ch => channelsWithStreams.includes(ch.name));

      console.log(`📊 Filtered to ${channels.length}/${beforeCount} channels with available streams`);
    }

    console.log(`📺 Checking ${channels.length} channels with EPG data and streams...`);

    // Fetch EPG data for all channels in parallel
    const promises = channels.map(async (channel) => {
      try {
        const matches = await this.getFootballMatchesFromEPG(channel.epgId, hours);
        return matches.map(match => ({
          ...match,
          channelName: channel.name,
          channelTier: channel.tier,
          channelRegion: channel.region
        }));
      } catch (error) {
        console.error(`❌ EPG fetch failed for ${channel.name}:`, error.message);
        return [];
      }
    });

    const results = await Promise.all(promises);
    const allMatches = results.flat();

    console.log(`✅ Found ${allMatches.length} football programs in EPG`);
    return allMatches;
  }

  /**
   * Parse EPG match title to extract teams
   * @param {string} title - EPG program title
   * @returns {Object|null} {homeTeam, awayTeam} or null
   */
  parseMatchTitle(title) {
    if (!title) return null;

    // Common patterns: "Team A vs Team B", "Team A v Team B", "Team A - Team B"
    const patterns = [
      /(.+?)\s+vs\.?\s+(.+)/i,
      /(.+?)\s+v\.?\s+(.+)/i,
      /(.+?)\s+-\s+(.+)/,
      /(.+?)\s+x\s+(.+)/i
    ];

    for (const pattern of patterns) {
      const match = title.match(pattern);
      if (match) {
        return {
          homeTeam: match[1].trim(),
          awayTeam: match[2].trim()
        };
      }
    }

    return null;
  }

  /**
   * Match EPG programs with API-Football fixtures
   * Uses GROUP BY aggregation to collect all channels per match
   * @param {Array} epgMatches - Matches from EPG (from multiple channels)
   * @param {Array} apiMatches - Matches from API-Football
   * @returns {Array} Merged match data with channels grouped by fixture
   */
  async matchEPGWithAPI(epgMatches, apiMatches) {
    console.log(`🔍 Matching ${epgMatches.length} EPG programs with ${apiMatches.length} API fixtures...`);

    const MatchMapper = require('../utils/matchMapping');
    const mapper = new MatchMapper();

    // Parse EPG titles to extract teams
    const parsedEPG = epgMatches.map(epg => {
      const teams = this.parseMatchTitle(epg.title);
      if (!teams) return null;

      return {
        teams: {
          home: { name: teams.homeTeam },
          away: { name: teams.awayTeam }
        },
        date: epg.start,
        league: { name: epg.category || 'Unknown' },
        epgData: epg
      };
    }).filter(m => m !== null);

    // Use MatchMapper to find matches (many-to-one mapping enabled)
    const mapped = mapper.mapMatches(parsedEPG, apiMatches, 0.5);

    console.log(`✅ Matched ${mapped.length}/${parsedEPG.length} EPG programs to API fixtures`);

    // GROUP BY: Aggregate multiple EPG programs (channels) per API fixture
    const grouped = new Map();

    mapped.forEach(item => {
      const fixtureId = item.target.fixture.id;

      if (!grouped.has(fixtureId)) {
        // First occurrence: create base entry
        grouped.set(fixtureId, {
          ...item.target, // API-Football data
          epg: {
            channelName: item.source.epgData.channelName,
            programs: [item.source.epgData] // Array of all EPG programs for this match
          },
          matchScore: item.score
        });
      } else {
        // Additional channel: add to existing entry
        const existing = grouped.get(fixtureId);
        existing.epg.programs.push(item.source.epgData);
      }
    });

    const result = Array.from(grouped.values());

    console.log(`📺 Grouped into ${result.length} unique fixtures`);
    result.forEach(match => {
      const channelCount = match.epg.programs.length;
      if (channelCount > 1) {
        console.log(`   ${match.teams.home.name} vs ${match.teams.away.name}: ${channelCount} channels`);
      }
    });

    return result;
  }

  /**
   * Clear EPG cache
   */
  clearCache() {
    this.cache.clear();
    console.log('🗑️ EPG cache cleared');
  }

  /**
   * Get cache statistics
   * @returns {Object} Cache stats
   */
  getCacheStats() {
    return {
      cachedChannels: this.cache.size,
      cacheTimeoutMinutes: this.cacheTimeout / 60000
    };
  }
}

module.exports = EPGService;
