# VFootball Backend Architecture

## Overview
VFootball is a sophisticated IPTV streaming platform that aggregates football match data with live streaming channels from multiple IPTV providers.

## Data Collection Schedule - File Mapping

### File Structure Overview
Each data collection step involves specific files in the backend. Here's the complete mapping:

### 1. API-Football Data - Smart 12-Second Update System

#### Files Involved:
```
backend/
├── services/
│   └── matches.js                    # Main API-Football integration
│       ├── Line 6-11: Constructor with cache setup
│       ├── Line 19-86: getTodaysMatchesLive() - Main fetch function
│       ├── Line 33-54: API-Football HTTP request
│       ├── Line 88-129: formatApiFootballMatches() - Data formatting
│       └── Line 70-74: Cache storage (30min TTL)
├── routes/
│   └── api.js                        # API endpoints
│       ├── Line 11-29: GET /api/matches endpoint
│       └── Line 31-53: GET /api/matches/:date endpoint
├── server.js
│   └── Line 47: matches.getTodaysMatchesLive() initialization
└── .env
    └── API_FOOTBALL_KEY              # API key configuration
```

#### Implementation Details:
- **Frequency**: Every 12 seconds (optimal for our rate limits)
- **Rate Limit Calculation**:
  - 7,500 requests/day available
  - 12s interval = 7,200 requests/day
  - 300 requests buffer for other needs
- **Source**: API-Football API service
- **Purpose**: Real-time match data, scores, fixtures, team information
- **Smart Updates**: Only refreshes dynamic fields, preserves static data

#### Static Data (Set Once - Never Changes):
```javascript
// These fields are cached permanently for each match
{
  fixture: {
    id: 867936,           // Match ID - permanent
    date: "2024-03-15",   // Kickoff time - fixed
    venue: {              // Stadium - doesn't change
      name: "Old Trafford",
      city: "Manchester"
    }
  },
  teams: {
    home: {
      id: 33,            // Team IDs never change
      name: "Manchester United",
      logo: "https://..."
    },
    away: {
      id: 34,
      name: "Newcastle",
      logo: "https://..."
    }
  },
  league: {
    id: 39,              // League info static
    name: "Premier League",
    country: "England",
    logo: "https://...",
    flag: "https://..."
  }
}
```

#### Dynamic Data (Updates Every 12 Seconds):
```javascript
// Only these fields get updated in memory
{
  fixture: {
    status: {
      short: "2H",        // NS → 1H → HT → 2H → FT
      long: "Second Half",
      elapsed: 67         // Current minute (ticks up)
    }
  },
  goals: {
    home: 2,              // Live score updates
    away: 1
  },
  score: {
    halftime: { home: 1, away: 0 },
    fulltime: { home: 2, away: 1 },
    extratime: null,
    penalty: null
  },
  events: [              // If tracked: goals, cards, subs
    { time: 23, type: "Goal", player: "Rashford" },
    { time: 45, type: "Card", player: "Bruno", detail: "Yellow" }
  ],
  statistics: [         // If needed: possession, shots, etc
    { team: "home", possession: 58 }
  ]
}
```

#### Implementation Strategy:
```javascript
class LiveMatchTracker {
  constructor() {
    this.liveMatches = new Map();  // In-memory match storage
    this.updateInterval = null;
    this.isRunning = false;
  }

  start() {
    if (this.isRunning) return;

    // Initial load - get all today's matches
    this.loadTodaysMatches();

    // Start 12-second intelligent updates
    this.updateInterval = setInterval(() => {
      this.intelligentUpdate();
    }, 12000);

    this.isRunning = true;
  }

  async intelligentUpdate() {
    const freshData = await this.fetchFromAPIFootball();
    const changes = [];

    freshData.forEach(fresh => {
      const matchId = fresh.fixture.id;
      const existing = this.liveMatches.get(matchId);

      if (!existing) {
        // New match found - store complete data
        this.liveMatches.set(matchId, fresh);
        changes.push({ type: 'NEW_MATCH', data: fresh });
      } else {
        // Existing match - only update dynamic fields
        const hasChanges = this.updateDynamicFields(existing, fresh);
        if (hasChanges) {
          changes.push({ type: 'MATCH_UPDATE', matchId, data: existing });
        }
      }
    });

    // Only emit if something actually changed
    if (changes.length > 0) {
      this.broadcastUpdates(changes);
    }
  }

  updateDynamicFields(existing, fresh) {
    let hasChanges = false;

    // Check status change
    if (existing.fixture.status.short !== fresh.fixture.status.short) {
      existing.fixture.status = fresh.fixture.status;
      hasChanges = true;
    }

    // Check score change
    if (existing.goals.home !== fresh.goals.home ||
        existing.goals.away !== fresh.goals.away) {
      existing.goals = fresh.goals;
      existing.score = fresh.score;
      hasChanges = true;
    }

    // Update events if tracked
    if (fresh.events && fresh.events.length !== existing.events?.length) {
      existing.events = fresh.events;
      hasChanges = true;
    }

    return hasChanges;
  }
}
```

### 2. Manual LiveSoccerTV Data

#### Files Involved:
```
backend/
├── services/
│   └── matches.js                    # LiveSoccerTV integration
│       ├── Line 132-272: getManualMatches() - Parse HTML files
│       ├── Line 152-267: HTML parsing with JSDOM
│       ├── Line 297-341: Team name normalization functions
│       ├── Line 356-425: filterMatchesByChannelAvailability() - Fuzzy matching
│       └── Line 427-477: fetchLiveSoccerTVData() - Auto-fetch from website
├── data/
│   └── manual-data/                  # Storage location
│       └── {date}.html               # Daily HTML files (e.g., 2024-03-15.html)
├── routes/
│   └── api.js
│       └── Line 56: Calls getManualMatches()
└── package.json
    └── jsdom                          # HTML parsing dependency
```

#### Implementation Details:
- **Frequency**: Once per day (on-demand when file missing)
- **Source**: LiveSoccerTV website scraping
- **Purpose**: Channel broadcasting information (PRIMARY source, not backup)
- **Storage**: `data/manual-data/{date}.html`
- **Auto-fetch**: Triggers when requested date file doesn't exist

### 3. IPTV Provider M3U Playlists - Multi-Provider Architecture

#### Best Practices for Multi-Provider Management (2024)

##### Provider-Agnostic Architecture
```javascript
// WRONG: Hardcoded provider dependency
if (process.env.XXIP9_USERNAME) { ... }
if (process.env.BEST4U_USERNAME) { ... }

// RIGHT: Generic provider pool
const providers = [
  { id: 1, url: "any-provider.com", auth: {...}, metrics: {} },
  { id: 2, url: "another-provider.net", auth: {...}, metrics: {} },
  { id: 3, url: "backup-provider.tv", auth: {...}, metrics: {} }
];
```

##### Quality-Based Provider Selection
**Service Quality Metrics:**
- **Uptime**: Track provider availability (99.9% vs 95%)
- **Latency**: Response time for channel switching (< 500ms ideal)
- **Stability**: Connection drops per hour
- **Bandwidth**: Available throughput for streaming
- **Buffer Rate**: Frequency of buffering events

**Dynamic Scoring System:**
```javascript
providerScores = {
  provider1: {
    uptime: 0.999,      // 99.9% uptime
    latency: 250,       // 250ms average
    stability: 0.98,    // 98% stable connections
    bandwidth: 100,     // 100 Mbps available
    score: 95           // Calculated composite score
  }
}
```

##### Channel Deduplication Strategy
With 658+ channels across providers, deduplication is critical:

**Fuzzy Matching for Channel Names:**
- Normalize variations: "beIN Sports 1 HD" = "Bein Sport 1" = "beinsports1"
- Remove quality markers: HD, FHD, 4K, SD
- Handle language variants: "Sky Sports UK" = "Sky Sports English"
- Match score threshold: 0.85 similarity minimum

**Multi-Source Channel Object:**
```javascript
{
  channelName: "beIN Sports 1",
  sources: [
    { provider: 1, url: "...", quality: "FHD", score: 95 },
    { provider: 2, url: "...", quality: "HD", score: 82 },
    { provider: 3, url: "...", quality: "HD", score: 71 }
  ],
  bestSource: 0  // Index of current best provider
}
```

##### Load Balancing & Failover
**Intelligent Provider Selection:**
1. **Primary Selection**: Choose provider with highest quality score
2. **Load Distribution**: Spread users across providers (prevent overload)
3. **Auto-Failover**: Switch to backup if primary fails
4. **Geographic Routing**: Select nearest provider for user location

**Health Monitoring:**
```javascript
setInterval(() => {
  providers.forEach(provider => {
    // Test stream availability
    testStream(provider.testChannel)
      .then(result => updateScore(provider, result))
      .catch(() => markAsDown(provider));
  });
}, 60000); // Check every minute
```

#### Files Involved:
```
backend/
├── services/
│   ├── scheduler.js                  # Main M3U processing engine
│   │   ├── Line 5-20: Constructor & initialization
│   │   ├── Line 24-62: loadProviders() - Load from .env
│   │   ├── Line 64-119: autoIndexProviders() - Main indexing
│   │   ├── Line 160-183: fetchProviderChannels() - Read M3U files
│   │   ├── Line 185-211: parseM3U() - Parse playlist content
│   │   ├── Line 213-266: parseEXTINF() - Extract channel info
│   │   ├── Line 299-356: deduplicateChannels() - Merge providers
│   │   ├── Line 397-455: saveUnifiedChannelIndex() - Save to JSON
│   │   └── Line 521-538: startAutoIndexing() - 7-day scheduler
│   ├── providers.js                  # Provider management
│   │   ├── Line 6-17: Constructor with channel index
│   │   ├── Line 20-76: loadProviders() - Provider config
│   │   ├── Line 79-118: loadChannelIndex() - Load cached index
│   │   ├── Line 121-151: findChannel() - Fuzzy search
│   │   └── Line 192-228: channelExists() - Validation
│   └── m3uParser.js                  # M3U parsing utilities
│       └── Line 1-195: Full M3U parser implementation
├── data/
│   ├── Playlists/                    # M3U storage
│   │   ├── XXIP9.m3u                 # Provider 1 playlist
│   │   ├── BEST4U.m3u                # Provider 2 playlist
│   │   └── LUNAR.m3u                 # Provider 3 playlist
│   └── index/                        # Processed indexes
│       ├── channel-index.json        # Unified channel list
│       ├── xxip9-channels.json       # Provider 1 cache
│       ├── best4u-channels.json      # Provider 2 cache
│       └── lunar-channels.json       # Provider 3 cache
├── routes/
│   ├── api.js
│   │   ├── Line 73-86: GET /api/channels endpoint
│   │   └── Line 88-108: GET /api/channel/search endpoint
│   └── admin.js
│       ├── Line 25-45: POST /admin/indexer/run - Manual index
│       └── Line 47-58: GET /admin/indexer/status
├── server.js
│   └── Line 35-36: scheduler.runInitialIndexing()
└── .env
    ├── XXIP9_USERNAME/PASSWORD       # Provider 1 credentials
    ├── BEST4U_USERNAME/PASSWORD      # Provider 2 credentials
    └── LUNAR_USERNAME/PASSWORD       # Provider 3 credentials
```

#### Implementation Details:
- **Frequency**: Once every 7 days (or on-demand)
- **Sources**: 3 IPTV providers
  - XXIP9 (Priority 1)
  - BEST4U (Priority 2)
  - LUNAR (Priority 3)
- **Purpose**: Channel stream URLs and metadata
- **Storage**: `data/Playlists/*.m3u`
- **Processing**: Auto-download → Parse → Normalize → Index

## Processing Engine

### Channel Normalization (`services/scheduler.js`)
- Deduplicates channels across providers
- Creates unified channel index
- Fuzzy matching for channel names
- Priority-based provider selection
- Sports category filtering

### Match-Channel Correlation (`services/matches.js`)
- Fuzzy matching between API-Football and LiveSoccerTV
- Team name normalization
- Time-based correlation (±15 min tolerance)
- League matching for accuracy

## Storage Layer

### File Structure
```
backend/
├── data/
│   ├── manual-data/        # Daily LiveSoccerTV HTML
│   │   └── 2024-03-15.html
│   ├── Playlists/          # Provider M3U files
│   │   ├── XXIP9.m3u
│   │   ├── BEST4U.m3u
│   │   └── LUNAR.m3u
│   └── index/              # Processed indexes
│       ├── channel-index.json
│       ├── xxip9-channels.json
│       ├── best4u-channels.json
│       └── lunar-channels.json
```

### Caching Strategy
- API-Football: In-memory with 12s updates
- Manual data: File-based daily cache
- Channel index: JSON files with 7-day refresh
- Session data: In-memory for IPTV auth

## API Delivery

### Endpoints
- `/api/matches` - Today's matches with channels
- `/api/matches/:date` - Specific date matches
- `/api/channels` - All available channels
- `/api/channel/search` - Fuzzy channel search
- `/api/hls/proxy/*` - HLS stream proxy (BOTTLENECK)

### Current Issue: HLS Proxy Bottleneck
```javascript
// Current problematic approach
router.get('/proxy/*', async (req, res) => {
  // PROBLEM: Restreams all video through our server
  const modifiedData = data.replace(/^(?!#)(.+)$/gm, (match) => {
    return `http://localhost:5001/api/hls/proxy/${encodeURIComponent(match)}`;
  });
});

// SOLUTION: Return direct M3U8 URLs instead
// Let users connect directly to IPTV providers
```

## Performance Metrics
- API calls: 7,200/day (within 7,500 limit)
- Match updates: Every 12 seconds
- Channel index: 658 unique channels
- Sports channels: 54 dedicated
- Providers: 3 active sources
- Cache efficiency: 95%+ hit rate

## Complete Data Flow with File Mapping

### Step-by-Step Process Flow:

#### Step 1: API-Football Match Data (Every 12s)
```
1. server.js:47 → Initializes match service
2. services/matches.js:19-86 → getTodaysMatchesLive()
3. services/matches.js:38-46 → Fetch from API-Football
4. services/matches.js:88-129 → Format match data
5. services/matches.js:70-74 → Cache in memory
6. routes/api.js:11-29 → Serve via /api/matches
```

#### Step 2: LiveSoccerTV Channel Data (Daily)
```
1. services/matches.js:132 → Check for HTML file
2. data/manual-data/{date}.html → Look for cached file
3. services/matches.js:427-477 → Auto-fetch if missing
4. services/matches.js:152-267 → Parse HTML with JSDOM
5. services/matches.js:356-425 → Fuzzy match with API data
```

#### Step 3: IPTV Provider Indexing (7 Days)
```
1. server.js:35-36 → Run initial indexing
2. services/scheduler.js:24-62 → Load provider configs from .env
3. services/scheduler.js:160-183 → Read M3U from data/Playlists/
4. services/scheduler.js:185-211 → Parse M3U content
5. services/scheduler.js:299-356 → Deduplicate channels
6. services/scheduler.js:397-455 → Save to data/index/
7. services/providers.js:79-118 → Load index for serving
```

#### Step 4: Channel Matching & Delivery
```
1. routes/api.js:11 → User requests /api/matches
2. services/matches.js:56-68 → Combine API + Manual data
3. services/providers.js:121-151 → Find channels for match
4. routes/hlsProxy.js:6-97 → Proxy stream (BOTTLENECK)
```

## Key File Dependencies

### Core Services:
- `services/matches.js` - Orchestrates all match data
- `services/providers.js` - Manages channel availability
- `services/scheduler.js` - Automates M3U indexing
- `services/m3uParser.js` - Parses playlist files

### Data Storage:
- `data/manual-data/*.html` - Daily broadcast schedules
- `data/Playlists/*.m3u` - Provider channel lists
- `data/index/*.json` - Processed channel indexes

### API Routes:
- `routes/api.js` - Main data endpoints
- `routes/admin.js` - Admin controls
- `routes/hlsProxy.js` - Stream proxy (needs fixing)

### Configuration:
- `.env` - All provider credentials and API keys
- `server.js` - Service initialization

## Next Steps
1. Implement WebSocket for real-time frontend updates
2. Fix HLS proxy bottleneck (serve direct URLs)
3. Add provider health monitoring
4. Implement automatic failover between providers
5. Add match recording/replay capability