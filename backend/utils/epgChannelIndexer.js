/**
 * EPG Channel Stream Indexer
 *
 * Indexes the 200 sports channels from epg-channels.json across all IPTV providers
 * Finds multiple backup streams per channel for redundancy
 * Refreshes automatically every 7 days
 */

const fs = require('fs');
const path = require('path');
const axios = require('axios');
const { loadProviders } = require('./providerConfig');
const IntelligentChannelMatcher = require('./intelligentChannelMatcher');
const streamTokenManager = require('../services/streamTokenManager');

class EPGChannelIndexer {
  constructor() {
    this.providers = loadProviders();
    this.epgChannels = this.loadEPGChannels();
    this.indexPath = path.join(__dirname, '../data/epg-stream-index.json');
    this.masterPlaylistsDir = path.join(__dirname, '../data/master-playlists');
    this.progressFile = path.join(__dirname, '../data/epg-index-progress.json');
    this.matcher = new IntelligentChannelMatcher();

    // Strategy 1: Playlist caching to avoid re-reading 110MB files 200 times
    this.playlistCache = new Map();

    console.log(`🔧 EPG Channel Indexer initialized with ${this.providers.length} providers`);
    console.log(`🧠 Using Intelligent Channel Matcher (min score: 0.8)`);
    console.log(`💾 Playlist caching enabled (prevents memory exhaustion)`);
  }

  /**
   * Load our 200 target channels from epg-channels.json
   */
  loadEPGChannels() {
    const epgPath = path.join(__dirname, '../data/epg-channels.json');

    if (!fs.existsSync(epgPath)) {
      console.error('❌ epg-channels.json not found');
      return [];
    }

    try {
      const data = JSON.parse(fs.readFileSync(epgPath, 'utf8'));
      console.log(`📚 Loaded ${data.totalChannels || data.channels?.length || 0} EPG channels`);
      return data.channels || [];
    } catch (error) {
      console.error('❌ Error loading EPG channels:', error.message);
      return [];
    }
  }

  /**
   * Fetch channel logo from EPG API
   */
  async fetchChannelLogo(epgId) {
    if (!epgId) return null;

    try {
      const response = await axios.get('https://epg.pw/api/epg.json', {
        params: { channel_id: epgId },
        timeout: 5000
      });

      if (response.data && response.data.icon) {
        return response.data.icon;
      }
      return null;
    } catch (error) {
      console.log(`      ⚠️ Logo fetch failed: ${error.message}`);
      return null;
    }
  }

  /**
   * Strategy 3: Load progress from previous indexing attempt
   */
  loadProgress() {
    if (fs.existsSync(this.progressFile)) {
      try {
        const data = JSON.parse(fs.readFileSync(this.progressFile, 'utf8'));
        console.log(`📍 Found previous progress: ${data.lastChannel}/${this.epgChannels.length} channels indexed`);
        return data;
      } catch (error) {
        console.error(`⚠️ Error loading progress: ${error.message}`);
      }
    }
    return { lastChannel: 0, results: [] };
  }

  /**
   * Strategy 3: Save progress during indexing
   */
  saveProgress(channelIndex, results) {
    try {
      fs.writeFileSync(this.progressFile, JSON.stringify({
        lastChannel: channelIndex,
        results: results,
        timestamp: Date.now(),
        date: new Date().toISOString()
      }, null, 2));
    } catch (error) {
      console.error(`⚠️ Error saving progress: ${error.message}`);
    }
  }

  /**
   * Strategy 3: Clear progress file when indexing completes successfully
   */
  clearProgress() {
    if (fs.existsSync(this.progressFile)) {
      try {
        fs.unlinkSync(this.progressFile);
        console.log(`🗑️ Progress file cleared`);
      } catch (error) {
        console.error(`⚠️ Error clearing progress: ${error.message}`);
      }
    }
  }

  /**
   * Main indexing function - finds all channels across all providers
   * OPTIMIZED: Supports resume from crash via progress persistence
   */
  async indexAllChannels() {
    console.log(`\n🔍 Starting EPG channel indexing...`);
    console.log(`   Target: ${this.epgChannels.length} channels`);
    console.log(`   Providers: ${this.providers.map(p => p.id).join(', ')}\n`);

    // Ensure master playlists directory exists
    if (!fs.existsSync(this.masterPlaylistsDir)) {
      fs.mkdirSync(this.masterPlaylistsDir, { recursive: true });
      console.log(`📁 Created master playlists directory: ${this.masterPlaylistsDir}\n`);
    }

    // Strategy 3: Load previous progress if exists
    const progress = this.loadProgress();
    let results = progress.results || [];
    const startIndex = progress.lastChannel || 0;

    if (startIndex > 0) {
      console.log(`♻️  Resuming from channel ${startIndex + 1}/${this.epgChannels.length}\n`);
    }

    let totalStreamsFound = results.reduce((sum, r) => sum + (r.streams?.length || 0), 0);

    for (let i = startIndex; i < this.epgChannels.length; i++) {
      const epgChannel = this.epgChannels[i];
      console.log(`\n[${i + 1}/${this.epgChannels.length}] 📺 ${epgChannel.name}`);

      // Find this channel across all providers
      const streams = await this.findChannelInAllProviders(epgChannel);

      // Fetch logo from EPG API
      const logo = await this.fetchChannelLogo(epgChannel.epgId);
      if (logo) {
        console.log(`      🖼️ Logo: ${logo}`);
      }

      // Don't generate tokens during indexing - they'll be generated on-demand
      // when matches are fetched (only for channels needed today)

      results.push({
        id: epgChannel.id,
        name: epgChannel.name,
        logo: logo,
        tier: epgChannel.tier || 2,
        region: epgChannel.region || 'Global',
        leagues: epgChannel.leagues || [],
        searchKeywords: epgChannel.searchKeywords || [],
        streams: streams,
        lastIndexed: new Date().toISOString()
      });

      totalStreamsFound += streams.length;

      if (streams.length > 0) {
        console.log(`   ✅ Found ${streams.length} backup stream(s)`);
        streams.forEach((s, idx) => {
          console.log(`      ${idx + 1}. ${s.provider} (${s.quality}) - Priority ${s.priority}`);
        });
      } else {
        console.log(`   ⚠️ No streams found`);
      }

      // Strategy 3: Save progress every 10 channels
      if ((i + 1) % 10 === 0 || i === this.epgChannels.length - 1) {
        this.saveProgress(i + 1, results);
        console.log(`   💾 Progress saved: ${i + 1}/${this.epgChannels.length} channels`);
      }
    }

    // Save index
    const stats = this.saveIndex(results);

    // Strategy 3: Clear progress file on successful completion
    this.clearProgress();

    console.log(`\n📊 INDEXING COMPLETE:`);
    console.log(`   Total channels: ${stats.totalChannels}`);
    console.log(`   Channels with streams: ${stats.channelsWithStreams}`);
    console.log(`   Total streams found: ${totalStreamsFound}`);
    console.log(`   Average backups per channel: ${(totalStreamsFound / stats.totalChannels).toFixed(1)}`);
    console.log(`   Success rate: ${(stats.channelsWithStreams / stats.totalChannels * 100).toFixed(1)}%`);
    console.log(`   Next refresh: ${stats.nextRefresh}\n`);

    return stats;
  }

  /**
   * Search for a channel across all providers using intelligent matching
   * Returns array of streams sorted by priority
   */
  async findChannelInAllProviders(epgChannel) {
    const streams = [];
    const excludeTerms = epgChannel.excludeKeywords || [];

    for (const provider of this.providers) {
      try {
        // Load provider's M3U playlist
        const channels = await this.loadProviderPlaylist(provider.id);

        if (channels.length === 0) {
          console.log(`   ⚠️ ${provider.id}: No channels loaded`);
          continue;
        }

        // Use intelligent matcher to find ALL matches (multiple quality streams)
        const matches = this.matcher.findAllMatches(epgChannel.name, channels);

        if (matches.length > 0) {
          // Add all matching streams from this provider
          for (const match of matches) {
            // Check if match should be excluded
            if (this.shouldExclude(match.channel.name, excludeTerms)) {
              console.log(`   ⛔ ${provider.id}: Excluded "${match.channel.name}" (matched exclude pattern)`);
              continue;
            }

            streams.push({
              provider: provider.id,
              channelName: match.channel.name,
              streamUrl: match.channel.streamUrl,
              quality: match.channel.quality || 'HD',
              priority: provider.priority || 99,
              matchScore: match.score,
              matchTier: match.tier,
              matchReason: match.reason,
              lastVerified: new Date().toISOString()
            });
          }

          console.log(`   ✅ ${provider.id}: ${matches.length} stream(s) - "${matches[0].channel.name}"${matches.length > 1 ? ' +' + (matches.length - 1) + ' more' : ''} (score: ${matches[0].score.toFixed(2)}, ${matches[0].tier})`);
        } else {
          console.log(`   ⚠️ ${provider.id}: No match found (or score < 0.8)`);
        }
      } catch (error) {
        console.error(`   ❌ ${provider.id}: Error - ${error.message}`);
      }
    }

    // Sort by priority (lower = better)
    return streams.sort((a, b) => a.priority - b.priority);
  }

  /**
   * Load and parse M3U playlist for a provider
   * OPTIMIZED: Uses cache to avoid re-reading 110MB files 200 times
   */
  async loadProviderPlaylist(providerId) {
    // Strategy 1: Check cache first
    if (this.playlistCache.has(providerId)) {
      console.log(`   📦 Using cached playlist for ${providerId} (${this.playlistCache.get(providerId).length} channels)`);
      return this.playlistCache.get(providerId);
    }

    const playlistPath = path.join(__dirname, '../data/Playlists', `${providerId}.m3u`);

    if (!fs.existsSync(playlistPath)) {
      console.warn(`   ⚠️ Playlist not found: ${providerId}.m3u`);
      return [];
    }

    try {
      console.log(`   📂 Loading ${providerId}.m3u for first time...`);
      const m3uContent = fs.readFileSync(playlistPath, 'utf8');
      const channels = this.parseM3U(m3uContent);

      // Cache the parsed result
      this.playlistCache.set(providerId, channels);
      console.log(`   💾 Cached ${channels.length} channels for ${providerId} (memory optimized)`);

      return channels;
    } catch (error) {
      console.error(`   ❌ Error reading ${providerId}.m3u:`, error.message);
      return [];
    }
  }

  /**
   * Parse M3U file format
   * OPTIMIZED: Pre-filters sports channels to reduce memory from 358K to ~2K channels
   */
  parseM3U(content) {
    const channels = [];
    const lines = content.split('\n').map(l => l.trim()).filter(l => l);

    for (let i = 0; i < lines.length; i++) {
      if (lines[i].startsWith('#EXTINF:')) {
        // Extract group-title (category) for sports filtering
        const groupTitleMatch = lines[i].match(/group-title="([^"]+)"/);
        const groupTitle = groupTitleMatch ? groupTitleMatch[1] : '';

        // Strategy 2: Only process sports channels (reduces IP96 from 358K to ~2K)
        if (!this.isSportsCategory(groupTitle)) {
          i++; // Skip the channel URL line
          continue;
        }

        // Extract channel name (after the comma)
        const nameMatch = lines[i].match(/,(.+)$/);
        const nextLine = lines[i + 1];

        if (nameMatch && nextLine && !nextLine.startsWith('#')) {
          const name = nameMatch[1].trim();
          const streamUrl = nextLine;

          // Extract quality from name
          const quality = name.includes('FHD') || name.includes('PREMIUM') ? 'FHD' :
                         name.includes('4K') ? '4K' :
                         name.includes('HD') ? 'HD' : 'SD';

          channels.push({
            name: name,
            streamUrl: streamUrl,
            quality: quality,
            groupTitle: groupTitle
          });

          i++; // Skip the URL line
        }
      }
    }

    return channels;
  }

  /**
   * Check if a category is sports-related
   * Strategy 2: Pre-filter to reduce memory consumption by 95%
   * @param {string} category - Group title from M3U
   * @returns {boolean} - True if category is sports-related
   */
  isSportsCategory(category) {
    if (!category) return false;
    const lower = category.toLowerCase();

    const sportsKeywords = [
      'sport', 'football', 'soccer', 'bein', 'sky sports',
      'espn', 'premier', 'champions', 'liga', 'serie a',
      'bundesliga', 'ligue 1', 'fox sports', 'eurosport',
      'supersport', 'fanatic', 'tsn', 'dazn', 'nba', 'nfl',
      'cricket', 'tennis', 'rugby', 'boxing', 'mma', 'ufc',
      'f1', 'formula', 'racing', 'golf', 'hockey', 'mlb'
    ];

    return sportsKeywords.some(keyword => lower.includes(keyword));
  }

  /**
   * Check if a channel name should be excluded based on exclude patterns
   * @param {string} channelName - Name of the channel from M3U playlist
   * @param {Array} excludeTerms - Array of patterns to exclude
   * @returns {boolean} - True if channel should be excluded
   */
  shouldExclude(channelName, excludeTerms) {
    if (!excludeTerms || excludeTerms.length === 0) {
      return false;
    }

    // Check each exclude term
    for (const term of excludeTerms) {
      if (channelName.includes(term)) {
        return true;
      }
    }

    return false;
  }

  /**
   * Fix Xtream Codes URL format by adding .m3u8 extension
   * @param {string} url - Original stream URL
   * @returns {string} - Fixed URL with .m3u8 extension
   */
  fixXtreamCodesUrl(url) {
    // Add .m3u8 extension if missing
    if (!url.endsWith('.m3u8') && !url.includes('.m3u8?')) {
      url += '.m3u8';
    }

    return url;
  }

  /**
   * Generate master M3U8 playlist for a channel with all quality variants
   */
  generateMasterPlaylist(channelId, channelName, streams, token) {
    if (!streams || streams.length === 0) {
      return null;
    }

    const lines = ['#EXTM3U', '#EXT-X-VERSION:3'];

    // Quality order mapping
    const qualityOrder = { '8K': 1, '6K': 2, '4K': 3, 'FHD': 4, 'HD': 5, 'SD': 6 };

    // Sort streams by quality (best first) then by priority (lowest first)
    const sortedStreams = [...streams].sort((a, b) => {
      const qualityA = qualityOrder[a.quality] || 99;
      const qualityB = qualityOrder[b.quality] || 99;
      if (qualityA !== qualityB) return qualityA - qualityB;
      return a.priority - b.priority;
    });

    // Add each stream as a variant
    sortedStreams.forEach((stream, index) => {
      // Determine bandwidth based on quality
      let bandwidth;
      let resolution;
      switch (stream.quality) {
        case '8K': bandwidth = 20000000; resolution = '7680x4320'; break;
        case '6K': bandwidth = 15000000; resolution = '5120x2880'; break;
        case '4K': bandwidth = 10000000; resolution = '3840x2160'; break;
        case 'FHD': bandwidth = 5000000; resolution = '1920x1080'; break;
        case 'HD': bandwidth = 3000000; resolution = '1280x720'; break;
        case 'SD': bandwidth = 1500000; resolution = '854x480'; break;
        default: bandwidth = 3000000; resolution = '1280x720';
      }

      // Add stream info line
      lines.push(
        `#EXT-X-STREAM-INF:BANDWIDTH=${bandwidth},RESOLUTION=${resolution},NAME="${stream.quality} - ${stream.provider}"`
      );

      // Use token-based variant URL (hides provider source completely)
      // Real provider URL will be looked up internally by the token system
      const variantUrl = `/api/stream/token/${token}/variant?quality=${encodeURIComponent(stream.quality)}&provider=${encodeURIComponent(stream.provider)}`;
      lines.push(variantUrl);
    });

    return lines.join('\n');
  }

  /**
   * Generate simple M3U playlist for VLC playback (one stream per quality)
   */
  generateSimpleM3U(channelId, channelName, streams) {
    if (!streams || streams.length === 0) {
      return null;
    }

    const lines = ['#EXTM3U'];

    // Quality order mapping
    const qualityOrder = { '8K': 1, '6K': 2, '4K': 3, 'FHD': 4, 'HD': 5, 'SD': 6 };

    // Sort streams by quality (best first) then by priority (lowest first)
    const sortedStreams = [...streams].sort((a, b) => {
      const qualityA = qualityOrder[a.quality] || 99;
      const qualityB = qualityOrder[b.quality] || 99;
      if (qualityA !== qualityB) return qualityA - qualityB;
      return a.priority - b.priority;
    });

    // Add each stream in simple M3U format (VLC-compatible)
    sortedStreams.forEach((stream, index) => {
      // Simple M3U format: #EXTINF:-1,Channel Name
      lines.push(
        `#EXTINF:-1 tvg-name="${channelName} ${stream.quality}",${channelName} ${stream.quality} - ${stream.provider}`
      );

      // Add PROXIED provider URL for authentication bypass
      // Fix URL format first (add /live/ and .m3u8) so HLS proxy can parse it correctly
      const fixedUrl = this.fixXtreamCodesUrl(stream.streamUrl);
      const proxiedUrl = `/api/hls/proxy/${fixedUrl}`;
      lines.push(proxiedUrl);
    });

    return lines.join('\n');
  }

  /**
   * Save index to JSON file
   */
  saveIndex(channels) {
    const now = new Date();
    const nextRefresh = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000); // 7 days from now

    const index = {
      version: '1.0',
      lastUpdated: now.toISOString(),
      nextRefresh: nextRefresh.toISOString(),
      totalChannels: channels.length,
      channelsWithStreams: channels.filter(c => c.streams.length > 0).length,
      totalStreams: channels.reduce((sum, c) => sum + c.streams.length, 0),
      providers: this.providers.map(p => ({
        id: p.id,
        priority: p.priority,
        enabled: p.enabled
      })),
      channels: channels
    };

    // Ensure directory exists
    const indexDir = path.dirname(this.indexPath);
    if (!fs.existsSync(indexDir)) {
      fs.mkdirSync(indexDir, { recursive: true });
    }

    fs.writeFileSync(this.indexPath, JSON.stringify(index, null, 2));
    console.log(`\n💾 Index saved to: ${this.indexPath}`);

    return {
      totalChannels: index.totalChannels,
      channelsWithStreams: index.channelsWithStreams,
      totalStreams: index.totalStreams,
      nextRefresh: nextRefresh.toISOString()
    };
  }

  /**
   * Load existing index from file
   */
  loadIndex() {
    if (fs.existsSync(this.indexPath)) {
      try {
        return JSON.parse(fs.readFileSync(this.indexPath, 'utf8'));
      } catch (error) {
        console.error('❌ Error loading index:', error.message);
        return null;
      }
    }
    return null;
  }

  /**
   * Check if index needs refresh (every 7 days)
   */
  needsRefresh() {
    const index = this.loadIndex();

    if (!index) {
      console.log('⚠️ No index found, refresh needed');
      return true;
    }

    const nextRefresh = new Date(index.nextRefresh);
    const now = new Date();

    if (now >= nextRefresh) {
      console.log('⏰ Index expired, refresh needed');
      return true;
    }

    const daysUntilRefresh = Math.ceil((nextRefresh - now) / (1000 * 60 * 60 * 24));
    console.log(`✅ Index is fresh, next refresh in ${daysUntilRefresh} day(s)`);
    return false;
  }

  /**
   * Get channels for a specific competition/league
   */
  getChannelsForCompetition(competition, maxChannels = 10) {
    const index = this.loadIndex();

    if (!index) {
      console.warn('⚠️ No index available');
      return [];
    }

    // Find channels that cover this competition
    let relevantChannels = index.channels.filter(ch =>
      ch.leagues && ch.leagues.some(league =>
        league.toLowerCase().includes(competition.toLowerCase()) ||
        competition.toLowerCase().includes(league.toLowerCase())
      )
    );

    // No fallback - only return channels that explicitly support this competition
    if (relevantChannels.length === 0) {
      console.log(`⚠️ No channels found for "${competition}"`);
      return [];
    }

    // Only return channels that have streams
    const channelsWithStreams = relevantChannels.filter(ch => ch.streams && ch.streams.length > 0);

    return channelsWithStreams.slice(0, maxChannels);
  }

  /**
   * Get a specific channel by name from the index
   */
  getChannelByName(channelName) {
    const index = this.loadIndex();

    if (!index || !index.channels) {
      return null;
    }

    return index.channels.find(ch => ch.name === channelName);
  }

  /**
   * Get statistics about the index
   */
  getStats() {
    const index = this.loadIndex();

    if (!index) {
      return {
        exists: false,
        message: 'No index found'
      };
    }

    return {
      exists: true,
      lastUpdated: index.lastUpdated,
      nextRefresh: index.nextRefresh,
      totalChannels: index.totalChannels,
      channelsWithStreams: index.channelsWithStreams,
      totalStreams: index.totalStreams,
      successRate: (index.channelsWithStreams / index.totalChannels * 100).toFixed(1) + '%',
      providers: index.providers
    };
  }
}

module.exports = EPGChannelIndexer;
