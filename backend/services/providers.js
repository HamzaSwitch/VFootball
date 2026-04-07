const axios = require('axios');
const fs = require('fs');
const path = require('path');
const Fuse = require('fuse.js');
const { loadProviders } = require('../utils/providerConfig');

class SimpleProviders {
  constructor() {
    this.cache = new Map();
    this.stats = {
      providers: 0
    };
    this.loadProviders();
  }

  // Load provider configurations from environment
  loadProviders() {
    this.providers = loadProviders();
    this.stats.providers = this.providers.length;
    console.log(`🔐 Loaded ${this.providers.length} secure providers from environment`);
    this.providers.forEach(provider => {
      console.log(`   ✅ ${provider.name} (configured)`);
    });
  }

  // Find a channel across ALL providers - REAL-TIME API QUERY
  async findChannelAcrossAllProviders(channelName) {
    if (!channelName || typeof channelName !== 'string') {
      return null;
    }

    const searchKey = channelName.toLowerCase().trim();
    console.log(`🔍 Searching across ${this.providers.length} providers for: "${channelName}"`);

    const allStreams = [];

    // Query all providers in parallel
    const providerPromises = this.providers.map(async (provider) => {
      try {
        const stream = await this.searchProviderRealtime(provider, searchKey);
        if (stream) {
          allStreams.push(stream);
          console.log(`✅ Found in ${provider.id}: ${stream.streamUrl}`);
        }
      } catch (error) {
        console.error(`❌ ${provider.id} search failed:`, error.message);
      }
    });

    await Promise.all(providerPromises);

    if (allStreams.length === 0) {
      console.log(`❌ Channel not found in any provider: "${channelName}"`);
      return null;
    }

    console.log(`📊 Found ${allStreams.length} streams across providers`);

    return {
      channelName: channelName,
      totalStreamsFound: allStreams.length,
      streams: allStreams,
      needsHealthCheck: true
    };
  }

  // Legacy method - finds first matching channel (for backwards compatibility)
  async findChannel(channelName) {
    if (!channelName || typeof channelName !== 'string') {
      return null;
    }

    const searchKey = channelName.toLowerCase().trim();
    console.log(`🔍 Real-time search for: "${channelName}"`);

    // Try each provider in order
    for (const provider of this.providers) {
      try {
        const channel = await this.searchProviderRealtime(provider, searchKey);
        if (channel) {
          console.log(`✅ Found in ${provider.id}: ${channel.name}`);
          return channel;
        }
      } catch (error) {
        console.error(`❌ ${provider.id} search failed:`, error.message);
      }
    }

    console.log(`❌ Channel not found: "${channelName}"`);
    return null;
  }

  // Search provider API in real-time
  async searchProviderRealtime(provider, searchKey) {
    const apiUrl = `${provider.baseUrl}/player_api.php?username=${provider.username}&password=${provider.password}&action=get_live_streams`;

    console.log(`📡 Querying ${provider.id} API...`);
    const response = await axios.get(apiUrl, { timeout: 5000 });

    const channels = response.data;
    if (!Array.isArray(channels)) {
      return null;
    }

    console.log(`📊 ${provider.id}: ${channels.length} channels available`);

    // Exact match first
    let match = channels.find(ch => ch.name.toLowerCase().trim() === searchKey);

    // Fuzzy match if no exact match
    if (!match) {
      const fuse = new Fuse(channels, {
        keys: ['name'],
        threshold: 0.3,
        includeScore: true
      });
      const results = fuse.search(searchKey);
      if (results.length > 0) {
        match = results[0].item;
      }
    }

    if (!match) {
      return null;
    }

    // Build proper Xtream Codes HLS URL
    const streamUrl = `${provider.baseUrl}/live/${provider.username}/${provider.password}/${match.stream_id}.m3u8`;

    return {
      name: match.name,
      provider: provider.id,
      streamUrl: streamUrl,
      logo: match.stream_icon || null,
      quality: 'HD',
      format: 'HLS',
      score: 1.0,
      streamId: match.stream_id
    };
  }

  // Get all providers (for external use)
  getProviders() {
    return this.providers;
  }

  // Get stats
  getStats() {
    return this.stats;
  }

  // Track provider health
  trackProviderHealth(provider, success, error = null) {
    // Simple health tracking
    const timestamp = new Date().toISOString();
    if (success) {
      console.log(`✅ Provider ${provider} health: OK (${timestamp})`);
    } else {
      console.log(`❌ Provider ${provider} health: FAILED - ${error} (${timestamp})`);
    }
  }

  // Clear cache
  clearCache() {
    this.cache.clear();
    console.log('🧹 Provider cache cleared');
  }
}

module.exports = SimpleProviders;