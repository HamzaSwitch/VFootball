/**
 * Channel Name Parser
 * Extracts structured components from IPTV channel names
 */

class ChannelParser {
  constructor() {
    // Common quality indicators
    this.qualityPatterns = ['4K', 'UHD', 'FHD', 'HD', 'SD', 'HQ', 'LQ'];

    // Common region/country codes and names
    this.regionPatterns = [
      'MENA', 'USA', 'UK', 'France', 'Germany', 'Spain', 'Italy', 'Portugal',
      'Netherlands', 'Belgium', 'Turkey', 'Greece', 'Poland', 'Russia',
      'Canada', 'Australia', 'India', 'Indonesia', 'Malaysia', 'Thailand',
      'Arabic', 'English', 'French', 'Spanish', 'German', 'Italian',
      'Caribbean', 'Carib', 'Latin', 'Europe', 'Asia', 'Africa',
      'Serbia', 'Croatia', 'Albania', 'Romania', 'Bulgaria'
    ];

    // Language codes
    this.languageCodes = ['AR', 'EN', 'FR', 'ES', 'DE', 'IT', 'PT', 'NL', 'TR', 'EL'];

    // Network name patterns and aliases
    this.networkAliases = {
      'B_SPORT': 'beIN Sports',
      'Ar-B_SPORT': 'beIN Sports',
      'BEIN': 'beIN Sports',
      'bein': 'beIN Sports',
      'beIN': 'beIN Sports',
      'SKY_SPORT': 'Sky Sports',
      'SKY': 'Sky Sports',
      'ESPN_': 'ESPN',
      'SPORT_MAX': 'SportsMax',
      'SPORTSMAX': 'SportsMax',
      'Carib SPORT MAX': 'SportsMax',
      'Carib Sportsmax': 'SportsMax',
      'DAZN_': 'DAZN',
      'TNT_SPORT': 'TNT Sports',
      'BT_SPORT': 'BT Sport',
      'PREMIER_SPORT': 'Premier Sports',
      'ELEVEN_SPORT': 'Eleven Sports',
      'SPORTKLUB': 'Sportklub',
      'EUROSPORT': 'Eurosport',
      'ASTRO': 'Astro'
    };

    // Channel number patterns
    this.numberPatterns = /(?:\s|_)(\d+)(?:\s|$|_|\()/;
    this.namedChannelPatterns = ['Premium', 'Main Event', 'Premier League', 'Football', 'News', 'Mix'];
  }

  /**
   * Parse a channel name into structured components
   * @param {string} channelName - Raw channel name from IPTV playlist
   * @param {string} groupTitle - Optional group-title/category from M3U
   * @returns {Object} Parsed channel components
   */
  parse(channelName, groupTitle = null) {
    if (!channelName || typeof channelName !== 'string') {
      return null;
    }

    const original = channelName;
    let remaining = channelName;

    // Extract quality
    const quality = this.extractQuality(remaining);
    if (quality) {
      remaining = remaining.replace(new RegExp(`\\b${quality}\\b`, 'gi'), '').trim();
    }

    // Extract region (prioritize groupTitle, fallback to channel name)
    let region = null;
    if (groupTitle) {
      region = this.extractRegionFromGroupTitle(groupTitle);
    }
    if (!region) {
      region = this.extractRegion(remaining);
    }
    if (region) {
      remaining = remaining.replace(new RegExp(`\\b${region}\\b`, 'gi'), '').trim();
    }

    // Extract language code
    const language = this.extractLanguage(remaining);
    if (language) {
      remaining = remaining.replace(new RegExp(`\\b${language}\\b`, 'gi'), '').trim();
    }

    // Extract network and number
    const { network, number, subchannel, cleanedName } = this.extractNetworkAndNumber(remaining);

    // Detect category
    const category = this.detectCategory(original);

    // Detect character set
    const charset = this.detectCharset(original);

    return {
      original,
      network: network || null,
      number: number || null,
      subchannel: subchannel || null,
      region: region || null,
      language: language || null,
      quality: quality || null,
      category: category || null,
      charset: charset || 'latin',
      cleanedName: cleanedName || remaining.trim()
    };
  }

  /**
   * Extract quality indicator (HD, 4K, etc.)
   */
  extractQuality(name) {
    for (const quality of this.qualityPatterns) {
      const regex = new RegExp(`\\b${quality}\\b`, 'i');
      if (regex.test(name)) {
        return quality.toUpperCase();
      }
    }
    return null;
  }

  /**
   * Extract region/country
   */
  extractRegion(name) {
    // Check for region prefix with colon (e.g., "TR:", "FR:", "DE:")
    const prefixMatch = name.match(/^([A-Z]{2}):\s*/);
    if (prefixMatch) {
      const code = prefixMatch[1];
      // Map country codes to full names
      const codeMap = {
        'TR': 'Turkey', 'FR': 'France', 'DE': 'Germany', 'ES': 'Spain',
        'IT': 'Italy', 'PT': 'Portugal', 'NL': 'Netherlands', 'UK': 'UK',
        'AR': 'MENA', 'QR': 'MENA', 'EG': 'Egypt', 'SA': 'Saudi', 'AE': 'UAE'
      };
      if (codeMap[code]) {
        return codeMap[code];
      }
    }

    // Check for region in parentheses first (e.g., "(MENA)")
    const parenMatch = name.match(/\(([^)]+)\)/);
    if (parenMatch) {
      const content = parenMatch[1];
      for (const region of this.regionPatterns) {
        if (content.toLowerCase().includes(region.toLowerCase())) {
          return region;
        }
      }
    }

    // Check for region anywhere in name
    for (const region of this.regionPatterns) {
      const regex = new RegExp(`\\b${region}\\b`, 'i');
      if (regex.test(name)) {
        return region;
      }
    }

    return null;
  }

  /**
   * Extract region from group-title/category
   * Detects region codes like |TR|, |FR|, |AR|, etc.
   */
  extractRegionFromGroupTitle(groupTitle) {
    if (!groupTitle) return null;

    // Check for region code patterns: |XX| or |XX:
    const regionCodeMatch = groupTitle.match(/\|([A-Z]{2})\|?/);
    if (regionCodeMatch) {
      const code = regionCodeMatch[1];
      // Map country codes to full names
      const codeMap = {
        'TR': 'Turkey',
        'FR': 'France',
        'DE': 'Germany',
        'ES': 'Spain',
        'IT': 'Italy',
        'PT': 'Portugal',
        'NL': 'Netherlands',
        'UK': 'UK',
        'AR': 'MENA',
        'QA': 'MENA',
        'EG': 'MENA',
        'SA': 'MENA',
        'AE': 'MENA',
        'US': 'USA',
        'CA': 'Canada',
        'AU': 'Australia',
        'SP': null  // Special category marker, not a region
      };

      if (codeMap[code] !== undefined) {
        return codeMap[code];
      }
    }

    // Check for Arabic text (indicates MENA region)
    if (/[\u0600-\u06FF]/.test(groupTitle)) {
      return 'MENA';
    }

    // Check for region names in category
    for (const region of this.regionPatterns) {
      const regex = new RegExp(`\\b${region}\\b`, 'i');
      if (regex.test(groupTitle)) {
        return region;
      }
    }

    return null;
  }

  /**
   * Extract language code
   */
  extractLanguage(name) {
    // Check for language codes like "AR", "EN", etc.
    for (const lang of this.languageCodes) {
      const regex = new RegExp(`\\b${lang}\\b`, 'i');
      if (regex.test(name)) {
        return lang.toUpperCase();
      }
    }

    // Also check prefix patterns like "Ar-"
    const prefixMatch = name.match(/^([A-Z]{2})-/);
    if (prefixMatch) {
      return prefixMatch[1].toUpperCase();
    }

    return null;
  }

  /**
   * Extract network name, channel number, and subchannel
   */
  extractNetworkAndNumber(name) {
    let network = null;
    let number = null;
    let subchannel = null;
    let cleanedName = name;

    // Check against known network aliases
    for (const [alias, standardName] of Object.entries(this.networkAliases)) {
      if (name.toLowerCase().includes(alias.toLowerCase())) {
        network = standardName;
        // Remove the alias from the name
        cleanedName = cleanedName.replace(new RegExp(alias, 'gi'), standardName).trim();
        break;
      }
    }

    // If no alias match, try to extract network from common patterns
    if (!network) {
      // Pattern: "NetworkName Number" or "NetworkName_Number"
      const networkMatch = name.match(/^([A-Za-z\s]+?)(?:\s+|_)(\d+)/);
      if (networkMatch) {
        network = networkMatch[1].trim();
        number = networkMatch[2];
      } else {
        // Try to extract just the network name (before any number or special char)
        const networkOnly = name.match(/^([A-Za-z\s]+)/);
        if (networkOnly) {
          network = networkOnly[1].trim();
        }
      }
    }

    // Extract channel number if not already found
    if (!number) {
      const numberMatch = cleanedName.match(this.numberPatterns);
      if (numberMatch) {
        number = numberMatch[1];
      }
    }

    // Check for named subchannels
    for (const namedChannel of this.namedChannelPatterns) {
      const regex = new RegExp(`\\b${namedChannel}\\b`, 'i');
      if (regex.test(cleanedName)) {
        subchannel = namedChannel;
        break;
      }
    }

    // Clean up network name
    if (network) {
      network = network
        .replace(/[_-]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();

      // Capitalize properly
      network = this.capitalizeNetwork(network);
    }

    return { network, number, subchannel, cleanedName };
  }

  /**
   * Detect content category
   */
  detectCategory(name) {
    const lowerName = name.toLowerCase();

    if (lowerName.includes('sport')) return 'Sports';
    if (lowerName.includes('news')) return 'News';
    if (lowerName.includes('movie') || lowerName.includes('cinema')) return 'Movies';
    if (lowerName.includes('kids') || lowerName.includes('cartoon')) return 'Kids';
    if (lowerName.includes('music')) return 'Music';
    if (lowerName.includes('documentary') || lowerName.includes('doc')) return 'Documentary';
    if (lowerName.includes('entertainment')) return 'Entertainment';

    return 'General';
  }

  /**
   * Detect character set
   */
  detectCharset(name) {
    // Check for Arabic characters
    if (/[\u0600-\u06FF]/.test(name)) return 'arabic';

    // Check for Cyrillic
    if (/[\u0400-\u04FF]/.test(name)) return 'cyrillic';

    // Check for Chinese/Japanese/Korean
    if (/[\u4E00-\u9FFF\u3040-\u309F\u30A0-\u30FF\uAC00-\uD7AF]/.test(name)) return 'cjk';

    // Default to Latin
    return 'latin';
  }

  /**
   * Capitalize network name properly
   */
  capitalizeNetwork(name) {
    // Special cases
    const specialCases = {
      'bein sports': 'beIN Sports',
      'dazn': 'DAZN',
      'espn': 'ESPN',
      'sky sports': 'Sky Sports',
      'tnt sports': 'TNT Sports',
      'bt sport': 'BT Sport',
      'eurosport': 'Eurosport',
      'sportsmax': 'SportsMax'
    };

    const lower = name.toLowerCase();
    if (specialCases[lower]) {
      return specialCases[lower];
    }

    // Default: Title Case
    return name
      .split(' ')
      .map(word => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
      .join(' ');
  }

  /**
   * Generate a normalized key for channel matching
   */
  generateMatchKey(parsed) {
    if (!parsed || !parsed.network) return null;

    const parts = [
      parsed.network.toLowerCase().replace(/\s+/g, ''),
      parsed.number || '',
      parsed.subchannel ? parsed.subchannel.toLowerCase() : '',
      parsed.region ? parsed.region.toLowerCase() : ''
    ];

    return parts.filter(p => p).join('_');
  }
}

module.exports = ChannelParser;
