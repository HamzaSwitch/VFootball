# Channel Normalization Architecture

## Problem Statement
Each IPTV provider has its own channel naming conventions:
- **XXIP9**: "beIN Sports 1 HD English"
- **BEST4U**: "BEIN SPORT 1 EN"
- **LUNAR**: "BeIN Sport 1 (English)"

## Solution Architecture

### 1. Multi-Layer Normalization System

```
Provider Channel → Parser → Normalizer → Matcher → Unified Channel
```

### 2. Database Schema

```sql
-- Master channels table (canonical names)
CREATE TABLE channels (
  id INT PRIMARY KEY,
  canonical_name VARCHAR(100),  -- "beIN Sports 1 English"
  channel_type VARCHAR(50),     -- "sports", "news", "entertainment"
  language VARCHAR(10),         -- "EN", "AR", "FR"
  channel_number INT,           -- 1, 2, 3
  broadcaster VARCHAR(50),      -- "beIN", "Sky", "ESPN"
  created_at TIMESTAMP
);

-- Channel aliases (all known variations)
CREATE TABLE channel_aliases (
  id INT PRIMARY KEY,
  channel_id INT REFERENCES channels(id),
  alias_name VARCHAR(100),      -- "BEIN SPORT 1 EN", "BeIN Sport 1 (English)"
  provider VARCHAR(50),          -- "XXIP9", "BEST4U", "LUNAR"
  confidence_score FLOAT,        -- 0.0 to 1.0
  created_at TIMESTAMP,
  INDEX idx_alias_name (alias_name),
  INDEX idx_provider (provider)
);

-- Provider channel mappings
CREATE TABLE provider_channels (
  id INT PRIMARY KEY,
  provider VARCHAR(50),
  original_name VARCHAR(200),    -- Raw name from provider
  channel_id INT REFERENCES channels(id),
  stream_url TEXT,
  quality VARCHAR(20),
  last_seen TIMESTAMP,
  active BOOLEAN,
  INDEX idx_provider_name (provider, original_name)
);

-- Fuzzy matching rules
CREATE TABLE matching_rules (
  id INT PRIMARY KEY,
  pattern VARCHAR(200),          -- Regex or fuzzy pattern
  channel_id INT REFERENCES channels(id),
  rule_type VARCHAR(50),         -- "regex", "fuzzy", "exact"
  priority INT,
  created_at TIMESTAMP
);
```

### 3. Channel Normalization Algorithm

```javascript
class ChannelNormalizer {
  // Step 1: Basic normalization
  normalizeBasic(channelName) {
    return channelName
      .toLowerCase()
      .replace(/\s+/g, ' ')           // Normalize spaces
      .replace(/[^\w\s]/g, '')        // Remove special chars
      .replace(/\bhd\b/gi, '')        // Remove HD indicators
      .replace(/\b4k\b/gi, '')        // Remove 4K indicators
      .replace(/\bfhd\b/gi, '')       // Remove FHD indicators
      .replace(/\buhd\b/gi, '')       // Remove UHD indicators
      .replace(/\((.*?)\)/g, '')      // Remove parentheses content
      .trim();
  }

  // Step 2: Extract components
  extractComponents(channelName) {
    const patterns = {
      broadcaster: /(bein|sky|espn|fox|nbc|cbs|abc|dazn|bt|supersport)/i,
      number: /\b(\d+|one|two|three|four|five|six|seven|eight|nine|ten)\b/i,
      language: /\b(english|arabic|spanish|french|german|italian|portuguese)\b/i,
      sport: /\b(sports?|sport)\b/i,
      league: /\b(premier league|la liga|bundesliga|serie a|ligue 1|champions league)\b/i
    };

    return {
      broadcaster: this.extractPattern(channelName, patterns.broadcaster),
      number: this.normalizeNumber(this.extractPattern(channelName, patterns.number)),
      language: this.normalizeLanguage(this.extractPattern(channelName, patterns.language)),
      sport: this.extractPattern(channelName, patterns.sport),
      league: this.extractPattern(channelName, patterns.league)
    };
  }

  // Step 3: Fuzzy matching
  fuzzyMatch(input, candidates, threshold = 0.8) {
    const results = [];

    for (const candidate of candidates) {
      // Levenshtein distance
      const levScore = this.levenshteinSimilarity(input, candidate.name);

      // Jaro-Winkler distance
      const jwScore = this.jaroWinklerSimilarity(input, candidate.name);

      // Token-based similarity
      const tokenScore = this.tokenSimilarity(input, candidate.name);

      // Weighted average
      const finalScore = (levScore * 0.3 + jwScore * 0.3 + tokenScore * 0.4);

      if (finalScore >= threshold) {
        results.push({
          ...candidate,
          score: finalScore
        });
      }
    }

    return results.sort((a, b) => b.score - a.score);
  }

  // Convert number words to digits
  normalizeNumber(number) {
    const numberMap = {
      'one': '1', 'two': '2', 'three': '3', 'four': '4', 'five': '5',
      'six': '6', 'seven': '7', 'eight': '8', 'nine': '9', 'ten': '10'
    };
    return numberMap[number?.toLowerCase()] || number;
  }

  // Normalize language codes
  normalizeLanguage(language) {
    const languageMap = {
      'english': 'EN', 'arabic': 'AR', 'spanish': 'ES',
      'french': 'FR', 'german': 'DE', 'italian': 'IT',
      'portuguese': 'PT'
    };
    return languageMap[language?.toLowerCase()] || language?.toUpperCase();
  }
}
```

### 4. Provider-Specific Parsers

```javascript
class ProviderParser {
  constructor(provider) {
    this.provider = provider;
    this.patterns = this.getProviderPatterns();
  }

  getProviderPatterns() {
    const patterns = {
      'XXIP9': {
        format: /^(.+?)\s+(\d+)?\s*(HD|SD|FHD|4K)?\s*(.+)?$/,
        language: /\((.*?)\)|\b(English|Arabic|French)\b/i
      },
      'BEST4U': {
        format: /^(.+?)\s+SPORT?\s*(\d+)?\s*(.+)?$/,
        language: /\b(EN|AR|FR|ES|DE)\b/
      },
      'LUNAR': {
        format: /^(.+?)\s+Sport?\s*(\d+)?\s*\((.*?)\)?$/,
        language: /\((.*?)\)/
      }
    };
    return patterns[this.provider] || patterns['XXIP9'];
  }

  parse(channelName) {
    // Provider-specific parsing logic
    const components = {};

    // Extract using provider patterns
    const formatMatch = channelName.match(this.patterns.format);
    if (formatMatch) {
      components.broadcaster = formatMatch[1];
      components.number = formatMatch[2];
      components.quality = formatMatch[3];
    }

    const languageMatch = channelName.match(this.patterns.language);
    if (languageMatch) {
      components.language = languageMatch[1] || languageMatch[2];
    }

    return components;
  }
}
```

### 5. Channel Mapping Service

```javascript
class ChannelMappingService {
  constructor() {
    this.normalizer = new ChannelNormalizer();
    this.cache = new Map();
  }

  async mapChannel(providerChannel, provider) {
    // Check cache first
    const cacheKey = `${provider}:${providerChannel}`;
    if (this.cache.has(cacheKey)) {
      return this.cache.get(cacheKey);
    }

    // Step 1: Try exact match in aliases
    let match = await this.findExactAlias(providerChannel, provider);

    // Step 2: If no exact match, normalize and try again
    if (!match) {
      const normalized = this.normalizer.normalizeBasic(providerChannel);
      match = await this.findNormalizedMatch(normalized);
    }

    // Step 3: If still no match, use fuzzy matching
    if (!match) {
      const candidates = await this.getAllChannels();
      const fuzzyMatches = this.normalizer.fuzzyMatch(providerChannel, candidates);

      if (fuzzyMatches.length > 0 && fuzzyMatches[0].score > 0.85) {
        match = fuzzyMatches[0];

        // Save this new alias for future use
        await this.saveAlias(providerChannel, match.id, provider, fuzzyMatches[0].score);
      }
    }

    // Step 4: If still no match, try component matching
    if (!match) {
      const components = this.normalizer.extractComponents(providerChannel);
      match = await this.findByComponents(components);
    }

    // Cache the result
    if (match) {
      this.cache.set(cacheKey, match);
    }

    return match;
  }

  async findByComponents(components) {
    // Build query based on components
    const query = {
      broadcaster: components.broadcaster,
      number: components.number,
      language: components.language
    };

    // Remove null values
    Object.keys(query).forEach(key => {
      if (!query[key]) delete query[key];
    });

    // Find channels matching these components
    return await this.db.findChannel(query);
  }

  async createChannelMapping(providers) {
    const mapping = new Map();

    for (const provider of providers) {
      const channels = await provider.getChannels();

      for (const channel of channels) {
        const mapped = await this.mapChannel(channel.name, provider.name);

        if (mapped) {
          if (!mapping.has(mapped.id)) {
            mapping.set(mapped.id, {
              canonical: mapped.canonical_name,
              providers: []
            });
          }

          mapping.get(mapped.id).providers.push({
            name: provider.name,
            originalName: channel.name,
            url: channel.url,
            quality: channel.quality
          });
        }
      }
    }

    return mapping;
  }
}
```

### 6. Implementation Strategy

#### Phase 1: Manual Mapping (Quick Start)
1. Create initial mappings for top 100 channels
2. Focus on sports channels (beIN, Sky Sports, ESPN)
3. Use exact string matching

#### Phase 2: Semi-Automated
1. Implement fuzzy matching
2. Human review for matches below 90% confidence
3. Build alias database

#### Phase 3: Fully Automated
1. Machine learning model trained on confirmed mappings
2. Auto-learn new patterns
3. Provider-specific adapters

### 7. Usage Example

```javascript
// Initialize the service
const mappingService = new ChannelMappingService();

// Provider sends: "BEIN SPORT 1 EN"
const channel = await mappingService.mapChannel("BEIN SPORT 1 EN", "BEST4U");

// Returns:
{
  id: 1,
  canonical_name: "beIN Sports 1 English",
  providers: [
    { name: "BEST4U", url: "...", originalName: "BEIN SPORT 1 EN" },
    { name: "XXIP9", url: "...", originalName: "beIN Sports 1 HD English" },
    { name: "LUNAR", url: "...", originalName: "BeIN Sport 1 (English)" }
  ]
}
```

## Benefits

1. **Unified Channel List**: Users see consistent channel names
2. **Provider Failover**: If one provider fails, switch to another for same channel
3. **Better Search**: Users can search once and find channel across all providers
4. **Quality Selection**: Choose best quality stream from available providers
5. **Analytics**: Track which channels are most popular across providers

## Implementation Priorities

1. **High Priority Channels**:
   - beIN Sports (1-10)
   - Sky Sports (Main Event, Premier League, Football, F1, Cricket)
   - ESPN (1-3)
   - BT Sport (1-4)
   - DAZN channels

2. **Medium Priority**:
   - National sports channels (Fox Sports, NBC Sports)
   - News channels (CNN, BBC, Sky News)
   - Entertainment (HBO, Netflix channels)

3. **Low Priority**:
   - Regional channels
   - Niche content channels