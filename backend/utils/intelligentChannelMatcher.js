/**
 * Intelligent Channel Matcher
 * Uses multi-tier matching strategy with region/language validation
 */

const ChannelParser = require('./channelParser');
const fs = require('fs');
const path = require('path');

class IntelligentChannelMatcher {
  constructor() {
    this.parser = new ChannelParser();

    // Load normalization database
    const normalizationPath = path.join(__dirname, '../data/channel-normalization.json');
    this.normalizationData = JSON.parse(fs.readFileSync(normalizationPath, 'utf8'));

    // Minimum score threshold for accepting matches
    this.TIER1_THRESHOLD = 1.0;      // Exact match
    this.TIER2_THRESHOLD = 0.8;      // Strong match
    this.TIER3_THRESHOLD = 0.5;      // Weak match (REJECT)
    this.MIN_ACCEPT_SCORE = 0.8;     // Minimum to accept
  }

  /**
   * Find best matching IPTV channel for an EPG channel
   * @param {string} epgChannelName - EPG channel name
   * @param {Array} iptvChannels - Array of IPTV channel objects {name, streamUrl, ...}
   * @returns {Object|null} Best match with score and details
   */
  findBestMatch(epgChannelName, iptvChannels) {
    if (!epgChannelName || !iptvChannels || iptvChannels.length === 0) {
      return null;
    }

    // Parse EPG channel
    const epgParsed = this.parser.parse(epgChannelName);
    if (!epgParsed || !epgParsed.network) {
      console.log(`⚠️  Could not parse EPG channel: ${epgChannelName}`);
      return null;
    }

    let bestMatch = null;
    let bestScore = 0;

    // Try to match against each IPTV channel
    for (const iptvChannel of iptvChannels) {
      const iptvParsed = this.parser.parse(
        iptvChannel.name || iptvChannel.channelName,
        iptvChannel.groupTitle || null
      );

      if (!iptvParsed || !iptvParsed.network) {
        continue;
      }

      const score = this.calculateMatchScore(epgParsed, iptvParsed);

      if (score > bestScore) {
        bestScore = score;
        bestMatch = {
          channel: iptvChannel,
          score: score,
          tier: this.getMatchTier(score),
          epgParsed,
          iptvParsed,
          reason: this.getMatchReason(epgParsed, iptvParsed, score)
        };
      }
    }

    // Only return matches above threshold
    if (bestMatch && bestScore >= this.MIN_ACCEPT_SCORE) {
      return bestMatch;
    }

    // Log rejected match for debugging
    if (bestMatch && bestScore < this.MIN_ACCEPT_SCORE) {
      console.log(`❌ Rejected match for "${epgChannelName}": ${bestMatch.channel.name} (score: ${bestScore.toFixed(2)} < ${this.MIN_ACCEPT_SCORE})`);
    }

    return null;
  }

  /**
   * Find ALL matching IPTV channels for an EPG channel (multiple quality streams)
   * @param {string} epgChannelName - EPG channel name
   * @param {Array} iptvChannels - Array of IPTV channel objects {name, streamUrl, ...}
   * @returns {Array} All matches with score >= threshold
   */
  findAllMatches(epgChannelName, iptvChannels) {
    if (!epgChannelName || !iptvChannels || iptvChannels.length === 0) {
      return [];
    }

    // Parse EPG channel
    const epgParsed = this.parser.parse(epgChannelName);
    if (!epgParsed || !epgParsed.network) {
      console.log(`⚠️  Could not parse EPG channel: ${epgChannelName}`);
      return [];
    }

    const matches = [];

    // Try to match against each IPTV channel
    for (const iptvChannel of iptvChannels) {
      const iptvParsed = this.parser.parse(
        iptvChannel.name || iptvChannel.channelName,
        iptvChannel.groupTitle || null
      );

      if (!iptvParsed || !iptvParsed.network) {
        continue;
      }

      const score = this.calculateMatchScore(epgParsed, iptvParsed);

      // Accept all matches above threshold
      if (score >= this.MIN_ACCEPT_SCORE) {
        matches.push({
          channel: iptvChannel,
          score: score,
          tier: this.getMatchTier(score),
          epgParsed,
          iptvParsed,
          reason: this.getMatchReason(epgParsed, iptvParsed, score)
        });
      }
    }

    // Sort by score descending (best quality first)
    return matches.sort((a, b) => b.score - a.score);
  }

  /**
   * Calculate match score between two parsed channels
   */
  calculateMatchScore(epgParsed, iptvParsed) {
    let score = 0;
    const weights = {
      network: 0.4,        // 40% - Network name must match
      number: 0.25,        // 25% - Channel number is critical
      region: 0.15,        // 15% - Region compatibility
      subchannel: 0.1,     // 10% - Subchannel name
      category: 0.05,      // 5%  - Category validation
      quality: 0.05        // 5%  - Quality indicator
    };

    // 1. Network name match (CRITICAL)
    const networkScore = this.compareNetworks(epgParsed.network, iptvParsed.network);
    if (networkScore === 0) {
      // Different networks = instant rejection
      return 0;
    }
    score += networkScore * weights.network;

    // 2. Channel number match (CRITICAL)
    const numberScore = this.compareNumbers(epgParsed.number, iptvParsed.number, epgParsed.subchannel, iptvParsed.subchannel);
    score += numberScore * weights.number;

    // 3. Region compatibility
    const regionScore = this.compareRegions(
      epgParsed.network,
      epgParsed.region,
      iptvParsed.region,
      epgParsed.language,
      iptvParsed.language
    );
    if (regionScore === 0) {
      // Incompatible regions = instant rejection
      return 0;
    }
    score += regionScore * weights.region;

    // 4. Subchannel match
    if (epgParsed.subchannel || iptvParsed.subchannel) {
      const subchannelScore = this.compareSubchannels(epgParsed.subchannel, iptvParsed.subchannel);
      score += subchannelScore * weights.subchannel;
    } else {
      // No subchannel specified = full points
      score += weights.subchannel;
    }

    // 5. Category validation
    const categoryScore = this.compareCategories(epgParsed.category, iptvParsed.category);
    score += categoryScore * weights.category;

    // 6. Quality (nice to have, not critical)
    score += weights.quality; // Always give quality points (doesn't affect match)

    return Math.min(score, 1.0); // Cap at 1.0
  }

  /**
   * Compare network names
   */
  compareNetworks(epgNetwork, iptvNetwork) {
    if (!epgNetwork || !iptvNetwork) return 0;

    // Normalize both
    const epg = this.normalizeNetworkName(epgNetwork);
    const iptv = this.normalizeNetworkName(iptvNetwork);

    // Exact match
    if (epg === iptv) return 1.0;

    // Check if they're aliases of the same network
    const epgStandard = this.normalizationData.networkAliases[epgNetwork] || epg;
    const iptvStandard = this.normalizationData.networkAliases[iptvNetwork] || iptv;

    if (epgStandard === iptvStandard) return 1.0;

    // Partial match (for networks with extra words)
    if (epg.includes(iptv) || iptv.includes(epg)) {
      return 0.85;
    }

    // No match
    return 0;
  }

  /**
   * Normalize network name for comparison
   */
  normalizeNetworkName(name) {
    return name
      .toLowerCase()
      .replace(/[^a-z0-9]/g, '')
      .trim();
  }

  /**
   * Compare channel numbers
   */
  compareNumbers(epgNumber, iptvNumber, epgSubchannel, iptvSubchannel) {
    // If both have numbers, they must match exactly
    if (epgNumber && iptvNumber) {
      if (epgNumber === iptvNumber) {
        return 1.0;
      }

      // Check equivalents (e.g., "1" = "01" = "One")
      if (this.areNumbersEquivalent(epgNumber, iptvNumber)) {
        return 1.0;
      }

      // Different numbers = no match
      return 0;
    }

    // If EPG has number but IPTV doesn't (or vice versa)
    if (epgNumber || iptvNumber) {
      // Only acceptable if both have named subchannels that match
      if (epgSubchannel && iptvSubchannel) {
        return 0.5; // Partial credit
      }
      return 0;
    }

    // Neither has numbers - rely on subchannel/network
    return 0.7;
  }

  /**
   * Check if two numbers are equivalent
   */
  areNumbersEquivalent(num1, num2) {
    if (num1 === num2) return true;

    // Check normalization database
    for (const [standard, variants] of Object.entries(this.normalizationData.channelNumberEquivalents)) {
      if (variants.includes(num1) && variants.includes(num2)) {
        return true;
      }
    }

    return false;
  }

  /**
   * Compare regions with compatibility rules
   */
  compareRegions(network, epgRegion, iptvRegion, epgLang, iptvLang) {
    // If no region specified in either, give benefit of the doubt
    if (!epgRegion && !iptvRegion) {
      return 0.8;
    }

    // Same region = perfect
    if (epgRegion && iptvRegion && epgRegion === iptvRegion) {
      return 1.0;
    }

    // Check regional compatibility matrix
    if (network && epgRegion && iptvRegion) {
      const compatibility = this.normalizationData.regionalCompatibility[network];

      if (compatibility && compatibility[epgRegion]) {
        // Check if IPTV region is compatible
        if (compatibility[epgRegion].compatible.includes(iptvRegion)) {
          return 0.9;
        }

        // Check if IPTV region is incompatible
        if (compatibility[epgRegion].incompatible.includes(iptvRegion)) {
          return 0; // Instant rejection
        }
      }
    }

    // Check if regions are aliases
    if (this.areRegionsAliases(epgRegion, iptvRegion)) {
      return 0.95;
    }

    // Different regions but same language = might be compatible
    if (epgLang && iptvLang && epgLang === iptvLang) {
      return 0.6;
    }

    // Different regions with no compatibility info = low score
    if (epgRegion && iptvRegion) {
      return 0.3;
    }

    // One has region, other doesn't = medium score
    return 0.5;
  }

  /**
   * Check if two regions are aliases of each other
   */
  areRegionsAliases(region1, region2) {
    if (!region1 || !region2) return false;

    for (const [standard, aliases] of Object.entries(this.normalizationData.regionAliases)) {
      const allNames = [standard, ...aliases];
      if (allNames.includes(region1) && allNames.includes(region2)) {
        return true;
      }
    }

    return false;
  }

  /**
   * Compare subchannel names
   */
  compareSubchannels(epgSubchannel, iptvSubchannel) {
    if (!epgSubchannel && !iptvSubchannel) return 1.0;
    if (!epgSubchannel || !iptvSubchannel) return 0;

    // Exact match
    if (epgSubchannel.toLowerCase() === iptvSubchannel.toLowerCase()) {
      return 1.0;
    }

    // Partial match
    if (epgSubchannel.toLowerCase().includes(iptvSubchannel.toLowerCase()) ||
        iptvSubchannel.toLowerCase().includes(epgSubchannel.toLowerCase())) {
      return 0.8;
    }

    return 0;
  }

  /**
   * Compare categories
   */
  compareCategories(epgCategory, iptvCategory) {
    if (!epgCategory || !iptvCategory) return 0.5;

    if (epgCategory === iptvCategory) return 1.0;

    // Different categories = suspicious
    return 0;
  }

  /**
   * Get match tier based on score
   */
  getMatchTier(score) {
    if (score >= this.TIER1_THRESHOLD) return 'Tier 1 (Exact)';
    if (score >= this.TIER2_THRESHOLD) return 'Tier 2 (Strong)';
    if (score >= this.TIER3_THRESHOLD) return 'Tier 3 (Weak - REJECTED)';
    return 'Tier 4 (No Match)';
  }

  /**
   * Get human-readable match reason
   */
  getMatchReason(epgParsed, iptvParsed, score) {
    const reasons = [];

    if (epgParsed.network === iptvParsed.network) {
      reasons.push('exact network match');
    }

    if (epgParsed.number === iptvParsed.number) {
      reasons.push('same channel number');
    }

    if (epgParsed.region === iptvParsed.region) {
      reasons.push('same region');
    }

    if (epgParsed.subchannel === iptvParsed.subchannel) {
      reasons.push('same subchannel');
    }

    if (score < this.MIN_ACCEPT_SCORE) {
      reasons.push('SCORE TOO LOW');
    }

    return reasons.join(', ') || 'unknown';
  }

  /**
   * Batch match multiple EPG channels against IPTV channels
   */
  batchMatch(epgChannels, iptvChannels) {
    const results = {
      matched: [],
      unmatched: [],
      rejected: []
    };

    for (const epgChannel of epgChannels) {
      const match = this.findBestMatch(epgChannel.name, iptvChannels);

      if (match) {
        results.matched.push({
          epgChannel: epgChannel.name,
          iptvChannel: match.channel.name,
          score: match.score,
          tier: match.tier,
          streamUrl: match.channel.streamUrl,
          reason: match.reason
        });
      } else {
        // Check if there was a low-score match that was rejected
        const epgParsed = this.parser.parse(epgChannel.name);
        let hadLowMatch = false;

        for (const iptvChannel of iptvChannels) {
          const iptvParsed = this.parser.parse(
        iptvChannel.name || iptvChannel.channelName,
        iptvChannel.groupTitle || null
      );
          if (iptvParsed && iptvParsed.network) {
            const score = this.calculateMatchScore(epgParsed, iptvParsed);
            if (score > 0 && score < this.MIN_ACCEPT_SCORE) {
              results.rejected.push({
                epgChannel: epgChannel.name,
                iptvChannel: iptvChannel.name,
                score: score,
                reason: 'Score below threshold'
              });
              hadLowMatch = true;
              break;
            }
          }
        }

        if (!hadLowMatch) {
          results.unmatched.push(epgChannel.name);
        }
      }
    }

    return results;
  }
}

module.exports = IntelligentChannelMatcher;
