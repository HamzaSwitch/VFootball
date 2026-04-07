const axios = require('axios');
const fs = require('fs');
const path = require('path');
const Fuse = require('fuse.js');
const { loadProviders } = require('../utils/providerConfig');

class IndexerScheduler {
  constructor() {
    this.providers = this.loadProviders();
    this.channelIndex = new Map();
    this.stats = {
      providers: 0,
      totalChannels: 0,
      categories: {
        sports: 0,
        bein: 0,
        premier: 0,
        football: 0
      }
    };
    this.autoIndexInterval = null;
  }

  // Load providers from environment
  loadProviders() {
    const providers = loadProviders();
    console.log(`🔧 Configured axios with advanced browser simulation for Cloudflare bypass`);
    return providers;
  }

  // Run initial indexing
  async runInitialIndexing() {
    console.log('🚀 Running initial provider indexing...');
    const results = await this.autoIndexProviders();
    this.updateStats();
    return results;
  }

  // Auto index providers
  async autoIndexProviders() {
    console.log('🔍 Auto-indexing providers...');
    console.log(`📡 Found ${this.providers.length} providers: ${this.providers.map(p => p.id).join(', ')}`);

    const allChannels = [];

    for (const provider of this.providers) {
      try {
        console.log(`📡 Indexing provider: ${provider.id}`);

        // Check if we have cached data
        const cachedChannels = this.loadCachedChannels(provider.id);
        if (cachedChannels.length > 0) {
          console.log(`⚡ Using cached index for ${provider.id}`);
          allChannels.push(...cachedChannels);
          continue;
        }

        // Fetch fresh data if no cache
        const channels = await this.fetchProviderChannels(provider);
        if (channels.length > 0) {
          allChannels.push(...channels);
          this.saveCachedChannels(provider.id, channels);
        }

      } catch (error) {
        console.error(`❌ Error indexing provider ${provider.id}:`, error.message);
      }
    }

    // Deduplicate channels and create unified structure
    const unifiedChannels = this.deduplicateChannels(allChannels);

    // Save unified index
    this.saveUnifiedChannelIndex(unifiedChannels);

    console.log(`💾 Saved unified channel index: ${unifiedChannels.length} unique channels (from ${allChannels.length} total)`);
    console.log('✅ Auto-indexing complete');

    this.updateStats();

    return {
      providers: this.providers.length,
      totalChannels: allChannels.length,
      categories: this.stats.categories
    };
  }

  // Load cached channels for a provider
  loadCachedChannels(providerId) {
    const cachePath = path.join(__dirname, '../data/index', `${providerId.toLowerCase()}-channels.json`);

    if (fs.existsSync(cachePath)) {
      try {
        const data = JSON.parse(fs.readFileSync(cachePath, 'utf8'));
        if (data.channels && Array.isArray(data.channels)) {
          return data.channels;
        }
      } catch (error) {
        console.error(`❌ Error loading cached channels for ${providerId}:`, error.message);
      }
    }

    return [];
  }

  // Save cached channels for a provider
  saveCachedChannels(providerId, channels) {
    const indexDir = path.join(__dirname, '../data/index');
    if (!fs.existsSync(indexDir)) {
      fs.mkdirSync(indexDir, { recursive: true });
    }

    const cachePath = path.join(indexDir, `${providerId.toLowerCase()}-channels.json`);

    try {
      fs.writeFileSync(cachePath, JSON.stringify({
        provider: providerId,
        channels: channels,
        lastUpdated: new Date().toISOString(),
        count: channels.length
      }, null, 2));
    } catch (error) {
      console.error(`❌ Error saving cached channels for ${providerId}:`, error.message);
    }
  }

  // Fetch channels from a provider M3U playlist
  async fetchProviderChannels(provider) {
    console.log(`📡 Fetching channels from ${provider.id}...`);

    try {
      // Read M3U playlist file
      const playlistPath = path.join(__dirname, '../data/Playlists', `${provider.id}.m3u`);

      if (!fs.existsSync(playlistPath)) {
        console.log(`⚠️ No playlist found for ${provider.id} at ${playlistPath}`);
        return [];
      }

      const m3uContent = fs.readFileSync(playlistPath, 'utf8');
      const channels = this.parseM3U(m3uContent, provider);

      console.log(`✅ Parsed ${channels.length} channels from ${provider.id}`);
      return channels;

    } catch (error) {
      console.error(`❌ Error fetching channels from ${provider.id}:`, error.message);
      return [];
    }
  }

  // Parse M3U content and extract channel information
  parseM3U(content, provider) {
    const channels = [];
    const lines = content.split('\n').map(line => line.trim()).filter(line => line);

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];

      // Look for EXTINF lines
      if (line.startsWith('#EXTINF:')) {
        const nextLine = lines[i + 1];
        if (nextLine && !nextLine.startsWith('#')) {
          const streamUrl = nextLine;

          // Extract channel information
          const channelInfo = this.parseEXTINF(line, streamUrl, provider);
          if (channelInfo) {
            channels.push(channelInfo);
          }

          i++; // Skip the stream URL line
        }
      }
    }

    return channels;
  }

  // Parse EXTINF line to extract channel details
  parseEXTINF(extinfLine, streamUrl, provider) {
    try {
      // Extract tvg-logo
      const logoMatch = extinfLine.match(/tvg-logo="([^"]+)"/);
      const logo = logoMatch ? logoMatch[1] : null;

      // Extract tvg-id
      const tvgIdMatch = extinfLine.match(/tvg-id="([^"]+)"/);
      const tvgId = tvgIdMatch ? tvgIdMatch[1] : null;

      // Extract tvg-name
      const tvgNameMatch = extinfLine.match(/tvg-name="([^"]+)"/);
      const tvgName = tvgNameMatch ? tvgNameMatch[1] : null;

      // Extract group-title (category)
      const groupMatch = extinfLine.match(/group-title="([^"]+)"/);
      const category = groupMatch ? groupMatch[1] : null;

      // Only process sports channels
      if (!this.isSportsCategory(category)) {
        return null;
      }

      // Extract channel name (after the last comma)
      const nameMatch = extinfLine.match(/,(.+)$/);
      const name = nameMatch ? nameMatch[1].trim() : null;

      if (!name || !streamUrl) {
        return null;
      }

      // Generate search terms
      const searchTerms = this.generateSearchTerms(name);

      return {
        id: `${provider.id}-${Buffer.from(name).toString('base64').slice(0, 10)}`,
        name: name,
        tvgId: tvgId,
        tvgName: tvgName,
        category: category,
        provider: provider.id,
        streamUrl: streamUrl,
        logo: logo,
        quality: this.extractQuality(name),
        searchTerms: searchTerms,
        indexed: Date.now()
      };

    } catch (error) {
      console.error('Error parsing EXTINF line:', error.message);
      return null;
    }
  }

  // Generate search terms for a channel name
  generateSearchTerms(name) {
    const terms = [name.toLowerCase()];

    // Add variations without common suffixes
    const cleanName = name.toLowerCase()
      .replace(/\s*(hd|fhd|4k|sd)\s*$/i, '')
      .replace(/\s*\([^)]*\)\s*/g, '')
      .trim();

    if (cleanName !== name.toLowerCase()) {
      terms.push(cleanName);
    }

    // Add individual words
    const words = cleanName.split(/\s+/).filter(word => word.length > 2);
    terms.push(...words);

    return [...new Set(terms)]; // Remove duplicates
  }

  // Extract quality from channel name
  extractQuality(name) {
    const nameLower = name.toLowerCase();
    if (nameLower.includes('4k')) return '4K';
    if (nameLower.includes('fhd')) return 'FHD';
    if (nameLower.includes('hd')) return 'HD';
    if (nameLower.includes('sd')) return 'SD';
    return 'HD'; // Default
  }

  // Deduplicate channels by merging providers for the same channel
  deduplicateChannels(allChannels) {
    const channelMap = new Map();

    for (const channel of allChannels) {
      const normalizedName = this.normalizeChannelName(channel.name);

      if (channelMap.has(normalizedName)) {
        // Add this provider as an additional source
        const existingChannel = channelMap.get(normalizedName);
        existingChannel.providers.push({
          provider: channel.provider,
          streamUrl: channel.streamUrl,
          quality: channel.quality,
          priority: this.getProviderPriority(channel.provider)
        });

        // Update logo if this one is better
        if (this.isBetterLogo(channel.logo, existingChannel.logo)) {
          existingChannel.logo = channel.logo;
        }

        // Update other metadata if needed
        if (channel.tvgId && !existingChannel.tvgId) {
          existingChannel.tvgId = channel.tvgId;
        }
        if (channel.category && !existingChannel.category) {
          existingChannel.category = channel.category;
        }

      } else {
        // Create new unified channel entry
        channelMap.set(normalizedName, {
          name: channel.name,
          logo: channel.logo,
          tvgId: channel.tvgId,
          tvgName: channel.tvgName,
          category: channel.category,
          searchTerms: channel.searchTerms,
          providers: [{
            provider: channel.provider,
            streamUrl: channel.streamUrl,
            quality: channel.quality,
            priority: this.getProviderPriority(channel.provider)
          }],
          indexed: channel.indexed
        });
      }
    }

    // Sort providers by priority for each channel
    const unifiedChannels = Array.from(channelMap.values());
    unifiedChannels.forEach(channel => {
      channel.providers.sort((a, b) => a.priority - b.priority);
    });

    return unifiedChannels;
  }

  // Normalize channel name for deduplication
  normalizeChannelName(name) {
    return name.toLowerCase()
      .replace(/\s*(hd|fhd|4k|sd)\s*/gi, '')
      .replace(/\s*\([^)]*\)\s*/g, '')
      .replace(/[^\w\s]/g, '')
      .replace(/\s+/g, ' ')
      .trim();
  }

  // Get provider priority (lower number = higher priority)
  getProviderPriority(provider) {
    const priorities = {
      'XXIP9': 1,
      'BEST4U': 2,
      'LUNAR': 3
    };
    return priorities[provider] || 99;
  }

  // Check if a logo is better quality than another
  isBetterLogo(newLogo, currentLogo) {
    if (!currentLogo && newLogo) return true;
    if (!newLogo) return false;

    // Prefer https over http
    if (newLogo.startsWith('https://') && currentLogo.startsWith('http://')) {
      return true;
    }

    // Prefer higher resolution indicators
    const newHasHd = /\d{2,4}x\d{2,4}/.test(newLogo);
    const currentHasHd = /\d{2,4}x\d{2,4}/.test(currentLogo);

    if (newHasHd && !currentHasHd) return true;

    return false;
  }

  // Save unified channel index
  saveUnifiedChannelIndex(unifiedChannels) {
    const indexDir = path.join(__dirname, '../data/index');
    if (!fs.existsSync(indexDir)) {
      fs.mkdirSync(indexDir, { recursive: true });
    }

    const indexPath = path.join(indexDir, 'channel-index.json');

    try {
      // Keep old format for backward compatibility, but also add unified
      const oldFormatChannels = [];
      const providerStats = {};

      // Convert unified format back to old format for compatibility
      unifiedChannels.forEach(unifiedChannel => {
        unifiedChannel.providers.forEach(providerInfo => {
          oldFormatChannels.push({
            id: `${providerInfo.provider}-${Buffer.from(unifiedChannel.name).toString('base64').slice(0, 10)}`,
            name: unifiedChannel.name,
            tvgId: unifiedChannel.tvgId,
            tvgName: unifiedChannel.tvgName,
            category: unifiedChannel.category,
            provider: providerInfo.provider,
            streamUrl: providerInfo.streamUrl,
            logo: unifiedChannel.logo,
            quality: providerInfo.quality,
            searchTerms: unifiedChannel.searchTerms,
            indexed: unifiedChannel.indexed
          });

          // Update provider stats
          if (!providerStats[providerInfo.provider]) {
            providerStats[providerInfo.provider] = {
              lastIndexed: Date.now(),
              totalChannels: 0,
              channels: []
            };
          }
          providerStats[providerInfo.provider].totalChannels++;
        });
      });

      // Create backward-compatible structure
      fs.writeFileSync(indexPath, JSON.stringify({
        lastUpdated: Date.now(),
        providers: providerStats,
        unified: {
          channels: unifiedChannels,
          totalUnique: unifiedChannels.length,
          totalSources: oldFormatChannels.length
        }
      }, null, 2));

      console.log(`✅ Saved ${unifiedChannels.length} unified channels with ${oldFormatChannels.length} total provider sources`);
    } catch (error) {
      console.error('❌ Error saving unified channel index:', error.message);
    }
  }

  // Legacy method for backward compatibility
  saveChannelIndex(allChannels) {
    // This method is kept for any legacy code that might call it
    console.log('⚠️ Using legacy saveChannelIndex method');
    const unifiedChannels = this.deduplicateChannels(allChannels);
    this.saveUnifiedChannelIndex(unifiedChannels);
  }

  // Update statistics
  updateStats() {
    this.stats.providers = this.providers.length;

    // Load from saved index
    const indexPath = path.join(__dirname, '../data/index/channel-index.json');
    if (fs.existsSync(indexPath)) {
      try {
        const data = JSON.parse(fs.readFileSync(indexPath, 'utf8'));
        if (data.channels && Array.isArray(data.channels)) {
          this.stats.totalChannels = data.channels.length;

          // Count categories
          this.stats.categories = {
            sports: data.channels.filter(ch => this.isSportsChannel(ch.name)).length,
            bein: data.channels.filter(ch => ch.name.toLowerCase().includes('bein')).length,
            premier: data.channels.filter(ch => ch.name.toLowerCase().includes('premier')).length,
            football: data.channels.filter(ch => ch.name.toLowerCase().includes('football')).length
          };
        }
      } catch (error) {
        console.error('❌ Error updating stats:', error.message);
      }
    }
  }

  // Check if channel is sports-related
  isSportsChannel(name) {
    if (!name) return false;
    const nameLower = name.toLowerCase();
    const sportsKeywords = ['sport', 'football', 'soccer', 'espn', 'fox sports', 'sky sports', 'bein', 'eurosport'];
    return sportsKeywords.some(keyword => nameLower.includes(keyword));
  }

  // Check if category is sports-related
  isSportsCategory(category) {
    if (!category) return false;
    const categoryLower = category.toLowerCase();

    // Generic sports keywords that work across providers
    const sportsKeywords = [
      'sport',
      'bein',
      'espn',
      'fox sports',
      'sky sports',
      'eurosport',
      'supersport',
      'fanatic',
      'football',
      'soccer'
    ];

    return sportsKeywords.some(keyword => categoryLower.includes(keyword));
  }

  // Start auto-indexing scheduler
  startAutoIndexing(hours = 6) {
    console.log(`⏰ Starting auto-indexing scheduler: every ${hours} hours`);
    console.log('✅ Auto-indexing scheduler started');

    // Set up interval for auto-indexing
    this.autoIndexInterval = setInterval(async () => {
      console.log('🔄 Running scheduled provider indexing...');
      try {
        await this.autoIndexProviders();
        console.log('✅ Scheduled indexing completed');
      } catch (error) {
        console.error('❌ Scheduled indexing failed:', error.message);
      }
    }, hours * 60 * 60 * 1000);

    return true;
  }

  // Get status
  getStatus() {
    return {
      providers: this.providers.length,
      totalChannels: this.stats.totalChannels,
      categories: this.stats.categories,
      autoIndexing: !!this.autoIndexInterval
    };
  }
}

module.exports = IndexerScheduler;