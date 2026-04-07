const fs = require('fs');
const path = require('path');
const Fuse = require('fuse.js');

/**
 * Channel Mapping Utility
 * Loads EPG channel data and maps channels to search keywords
 */
class ChannelMapper {
  constructor() {
    this.channels = [];
    this.channelsByTier = {};
    this.channelsByRegion = {};
    this.channelsByLeague = {};
    this.loadChannels();
  }

  /**
   * Load channels from epg-channels.json
   */
  loadChannels() {
    try {
      const dataPath = path.join(__dirname, '../data/epg-channels.json');
      const rawData = fs.readFileSync(dataPath, 'utf8');
      const data = JSON.parse(rawData);

      this.channels = data.channels;
      this.buildIndexes();

      console.log(`📺 Loaded ${this.channels.length} EPG channels from database`);
      console.log(`   Tiers: ${Object.keys(this.channelsByTier).length}, Regions: ${Object.keys(this.channelsByRegion).length}`);
    } catch (error) {
      console.error('❌ Failed to load EPG channels:', error.message);
      this.channels = [];
    }
  }

  /**
   * Build indexes for fast lookup
   */
  buildIndexes() {
    // Index by tier
    this.channels.forEach(channel => {
      const tier = channel.tier || 4;
      if (!this.channelsByTier[tier]) {
        this.channelsByTier[tier] = [];
      }
      this.channelsByTier[tier].push(channel);
    });

    // Index by region
    this.channels.forEach(channel => {
      const region = channel.region || 'Unknown';
      if (!this.channelsByRegion[region]) {
        this.channelsByRegion[region] = [];
      }
      this.channelsByRegion[region].push(channel);
    });

    // Index by league
    this.channels.forEach(channel => {
      (channel.leagues || []).forEach(league => {
        if (!this.channelsByLeague[league]) {
          this.channelsByLeague[league] = [];
        }
        this.channelsByLeague[league].push(channel);
      });
    });
  }

  /**
   * Get all channels
   * @returns {Array} All channels
   */
  getAllChannels() {
    return this.channels;
  }

  /**
   * Get channels by tier
   * @param {number} tier - Tier number (1-4)
   * @returns {Array} Channels in that tier
   */
  getChannelsByTier(tier) {
    return this.channelsByTier[tier] || [];
  }

  /**
   * Get channels by region
   * @param {string} region - Region name
   * @returns {Array} Channels in that region
   */
  getChannelsByRegion(region) {
    return this.channelsByRegion[region] || [];
  }

  /**
   * Get channels by league
   * @param {string} league - League name
   * @returns {Array} Channels that broadcast this league
   */
  getChannelsByLeague(league) {
    return this.channelsByLeague[league] || [];
  }

  /**
   * Get channel by ID
   * @param {number} id - Channel ID
   * @returns {Object|null} Channel object
   */
  getChannelById(id) {
    return this.channels.find(ch => ch.id === id) || null;
  }

  /**
   * Get channel by EPG ID
   * @param {string} epgId - EPG channel ID
   * @returns {Object|null} Channel object
   */
  getChannelByEpgId(epgId) {
    return this.channels.find(ch => ch.epgId === epgId) || null;
  }

  /**
   * Get search keywords for a channel name
   * Uses fuzzy matching to find the channel in our database
   * @param {string} channelName - Channel name to search for
   * @returns {Array|null} Search keywords or null
   */
  getSearchKeywords(channelName) {
    if (!channelName) return null;

    const searchKey = channelName.toLowerCase().trim();

    // Exact name match first
    let channel = this.channels.find(ch =>
      ch.name.toLowerCase() === searchKey
    );

    // Fuzzy match if no exact match
    if (!channel) {
      const fuse = new Fuse(this.channels, {
        keys: ['name', 'searchKeywords'],
        threshold: 0.3,
        includeScore: true
      });
      const results = fuse.search(searchKey);

      if (results.length > 0) {
        channel = results[0].item;
      }
    }

    return channel ? channel.searchKeywords : null;
  }

  /**
   * Get optimized search keywords for a match based on competition
   * Returns channels sorted by relevance to the competition
   * @param {string} competition - Competition/league name
   * @param {number} maxChannels - Maximum channels to return
   * @returns {Array} Array of {name, searchKeywords, tier}
   */
  getChannelsForCompetition(competition, maxChannels = 20) {
    if (!competition) {
      // Return top tier channels if no competition specified
      return this.getChannelsByTier(1).slice(0, maxChannels).map(ch => ({
        name: ch.name,
        searchKeywords: ch.searchKeywords,
        tier: ch.tier,
        epgId: ch.epgId
      }));
    }

    const normalized = this.normalizeCompetition(competition);

    // Get channels that broadcast this competition
    let relevantChannels = this.getChannelsByLeague(normalized);

    // If no exact league match, try partial matching
    if (relevantChannels.length === 0) {
      relevantChannels = this.channels.filter(ch =>
        (ch.leagues || []).some(league =>
          league.toLowerCase().includes(normalized) ||
          normalized.includes(league.toLowerCase())
        )
      );
    }

    // Sort by tier (lower tier = higher priority)
    relevantChannels.sort((a, b) => a.tier - b.tier);

    // Return limited results
    return relevantChannels.slice(0, maxChannels).map(ch => ({
      name: ch.name,
      searchKeywords: ch.searchKeywords,
      tier: ch.tier,
      epgId: ch.epgId,
      region: ch.region
    }));
  }

  /**
   * Normalize competition name
   * @param {string} name
   * @returns {string}
   */
  normalizeCompetition(name) {
    const aliases = {
      'epl': 'Premier League',
      'pl': 'Premier League',
      'premier league': 'Premier League',
      'ucl': 'Champions League',
      'cl': 'Champions League',
      'champions league': 'Champions League',
      'uel': 'Europa League',
      'el': 'Europa League',
      'europa league': 'Europa League',
      'la liga': 'La Liga',
      'laliga': 'La Liga',
      'serie a': 'Serie A',
      'bundesliga': 'Bundesliga',
      'ligue 1': 'Ligue 1',
      'liga mx': 'Liga MX',
      'copa libertadores': 'Copa Libertadores',
      'saudi pro league': 'Saudi Pro League'
    };

    const normalized = name.toLowerCase().trim();
    return aliases[normalized] || name;
  }

  /**
   * Get statistics
   * @returns {Object} Stats about the channel database
   */
  getStats() {
    return {
      totalChannels: this.channels.length,
      tierBreakdown: Object.keys(this.channelsByTier).reduce((acc, tier) => {
        acc[`tier${tier}`] = this.channelsByTier[tier].length;
        return acc;
      }, {}),
      regions: Object.keys(this.channelsByRegion).length,
      leagues: Object.keys(this.channelsByLeague).length,
      channelsWithEpgId: this.channels.filter(ch => ch.epgId).length
    };
  }

  /**
   * Find channels with EPG IDs for a competition
   * @param {string} competition - Competition name
   * @returns {Array} Channels with EPG IDs
   */
  getEpgChannelsForCompetition(competition) {
    const channels = this.getChannelsForCompetition(competition, 50);
    return channels.filter(ch => ch.epgId !== null);
  }
}

module.exports = ChannelMapper;
