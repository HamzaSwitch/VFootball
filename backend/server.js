require('dotenv').config();

const express = require('express');
const axios = require('axios');
const cors = require('cors');
const cookieParser = require('cookie-parser');
const fs = require('fs');
const path = require('path');
const SimpleMatches = require('./services/matches');
const SimpleProviders = require('./services/providers');
const SessionManager = require('./services/sessionManager');
const restreamService = require('./services/restreamer');
const { authenticateAdmin, logAdminRequest, handleAdminError, adminService } = require('./middleware/admin-auth');

// Perfect Backend - New Imports
const { getCorsConfig } = require('./middleware/corsConfig');
const { optionalApiKey } = require('./middleware/apiKeyAuth');
const { apiLimiter } = require('./middleware/rateLimiter');
const { errorHandler, notFoundHandler } = require('./middleware/errorHandler');
const authRoutes = require('./routes/auth');
const logger = require('./utils/logger');

// 2025 Enhanced Streaming Infrastructure
const streamCache = new Map();
const segmentCache = new Map();
const CACHE_DURATION = 5 * 60 * 1000; // 5 minutes cache

/**
 * Clean up old master playlists daily
 * Deletes all playlists from previous days to keep only today's channels
 */
function cleanupOldMasterPlaylists() {
  const masterPlaylistsDir = path.join(__dirname, 'data/master-playlists');

  if (!fs.existsSync(masterPlaylistsDir)) {
    console.log('📁 Master playlists directory does not exist yet');
    return;
  }

  try {
    console.log('🧹 Cleaning up old master playlists...');
    const files = fs.readdirSync(masterPlaylistsDir).filter(f => f.endsWith('.m3u8'));

    if (files.length === 0) {
      console.log('✅ No old playlists to clean up');
      return;
    }

    files.forEach(file => {
      const filePath = path.join(masterPlaylistsDir, file);
      fs.unlinkSync(filePath);
    });

    console.log(`✅ Deleted ${files.length} old master playlists`);
    console.log('📝 Fresh playlists will be generated for today\'s matches');
  } catch (error) {
    console.error('❌ Error cleaning up master playlists:', error.message);
  }
}

// Clean up expired cache entries
setInterval(() => {
  const now = Date.now();
  for (const [key, entry] of streamCache.entries()) {
    if (now - entry.timestamp > CACHE_DURATION) {
      streamCache.delete(key);
    }
  }
  for (const [key, entry] of segmentCache.entries()) {
    if (now - entry.timestamp > CACHE_DURATION) {
      segmentCache.delete(key);
    }
  }
}, 60000); // Clean every minute

const app = express();
const port = process.env.PORT || 5001;

// Initialize services
const matches = new SimpleMatches();
const providers = new SimpleProviders();
const sessionManager = new SessionManager();

// Middleware
app.use(cors(getCorsConfig())); // Dynamic CORS for multi-frontend
app.use(express.json());
app.use(cookieParser());

logger.info('CORS configured for multi-frontend architecture');
// Removed static file serving - frontend will be deployed separately

// API Versioning Middleware
app.use((req, res, next) => {
  const requestedVersion = req.headers['api-version'] || '1.0';
  const currentVersion = '1.0.0';

  // Set response headers
  res.setHeader('API-Version', currentVersion);
  res.setHeader('API-Compatible-Versions', '1.0.x');

  // Version validation (future-proofing)
  if (requestedVersion && !requestedVersion.startsWith('1.0')) {
    return res.status(400).json({
      error: 'API_VERSION_UNSUPPORTED',
      message: `API version ${requestedVersion} is not supported. Supported versions: 1.0.x`,
      supportedVersions: ['1.0.x'],
      upgradeUrl: 'https://docs.vfootball.com/api/migration'
    });
  }

  req.apiVersion = requestedVersion;
  next();
});

// Enable request logging
app.use((req, res, next) => {
  logger.api(req.method, req.path, null, null); // Log API requests
  next();
});

// Perfect Backend - Security Middleware
app.use('/api', optionalApiKey); // API key authentication
logger.info('API key authentication enabled');

app.use('/api', apiLimiter); // Rate limiting
logger.info('Rate limiting enabled');

// Perfect Backend - Authentication Routes
app.use('/api/v1/auth', authRoutes);
logger.info('Auth routes mounted at /api/v1/auth');

// =====================
// API ENDPOINTS (Your Requested Flow)
// =====================

// Get matches for any date (API-Football + manual data merged)
app.get('/api/matches', async (req, res) => {
  const maxRetries = 2;
  let lastError = null;

  // Get date from query parameter or default to today
  const targetDate = req.query.date || new Date().toISOString().split('T')[0];
  const filterUnavailable = req.query.filterUnavailable !== 'false'; // Default to true

  // Validate date format (YYYY-MM-DD)
  const dateRegex = /^\d{4}-\d{2}-\d{2}$/;
  if (!dateRegex.test(targetDate)) {
    return res.status(400).json({
      success: false,
      error: 'Invalid date format. Use YYYY-MM-DD format (e.g., 2025-09-20)',
      received: targetDate
    });
  }

  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      console.log(`📋 Fetching matches for ${targetDate} (attempt ${attempt}/${maxRetries})...`);
      const matchesData = await matches.getTodaysMatchesLive(targetDate);

      // Remove internal channel data before sending to client
      const processedMatches = matchesData.map(match => {
        const { _internalChannelData, ...publicMatch } = match;
        return publicMatch;
      });

      console.log(`✅ Successfully fetched ${processedMatches.length} matches for ${targetDate}`);
      return res.json({
        success: true,
        date: targetDate,
        count: processedMatches.length,
        matches: processedMatches,
        timestamp: new Date().toISOString(),
        attempt: attempt
      });

    } catch (error) {
      lastError = error;
      console.error(`❌ Matches fetch attempt ${attempt}/${maxRetries} failed:`, error.message);

      // If not the last attempt, wait before retrying
      if (attempt < maxRetries) {
        console.log(`⏳ Retrying matches fetch in 3 seconds...`);
        await new Promise(resolve => setTimeout(resolve, parseInt(process.env.RETRY_DELAY_MS) || 3000));
      }
    }
  }

  // All retries failed
  console.error(`❌ All matches fetch attempts failed:`, lastError.message);
  res.status(500).json({
    success: false,
    error: 'Matches service temporarily unavailable',
    details: 'Unable to fetch today\'s football matches. Please try again in a few minutes.',
    retries: maxRetries,
    lastError: lastError.message,
    timestamp: new Date().toISOString(),
    suggestions: [
      'Refresh the page in a few minutes',
      'Check your internet connection',
      'The football API service may be temporarily down'
    ]
  });
});

// NEW IMPROVED API: Get matches grouped by leagues with language-filtered channels
app.get('/api/leagues/matches', async (req, res) => {
  const maxRetries = 2;
  let lastError = null;

  // Get date and language from query parameters
  const targetDate = req.query.date || new Date().toISOString().split('T')[0];
  const preferredLanguage = req.query.language || 'EN'; // Default to English
  const includeAllLanguages = req.query.all_languages === 'true';

  // Validate date format (YYYY-MM-DD)
  const dateRegex = /^\d{4}-\d{2}-\d{2}$/;
  if (!dateRegex.test(targetDate)) {
    return res.status(400).json({
      success: false,
      error: 'Invalid date format. Use YYYY-MM-DD format (e.g., 2025-09-20)',
      received: targetDate
    });
  }

  // Channel language mapping
  const getChannelLanguage = (channelName) => {
    // Handle both string and object formats
    const name = typeof channelName === 'string' ? channelName : channelName.name;
    const channel = name.toLowerCase();

    // English channels (check first to override Arabic classification)
    if (channel.includes('english') || channel.includes('supersport') ||
        channel.includes('dstv') || channel.includes('premier league') ||
        channel.includes('sky sport') && channel.includes('english')) {
      return 'EN';
    }

    // Arabic channels (excluding English beIN channels)
    if ((channel.includes('bein') && !channel.includes('english')) ||
        channel.includes('arryadia') || channel.includes('snrt') ||
        channel.includes('alkass') || channel.includes('abu dhabi') ||
        channel.includes('dubai') || channel.includes('sharjah')) {
      return 'AR';
    }

    // Spanish channels
    if (channel.includes('spanish') || channel.includes('espanol')) {
      return 'ES';
    }

    // French channels
    if (channel.includes('french') || channel.includes('france')) {
      return 'FR';
    }

    // German channels
    if (channel.includes('german') || channel.includes('dazn germany')) {
      return 'DE';
    }

    // Portuguese channels
    if (channel.includes('sport tv') || channel.includes('globo')) {
      return 'PT';
    }

    // Default to English
    return 'EN';
  };

  // Filter channels by language
  const filterChannelsByLanguage = (channels, preferredLang, includeAll) => {
    if (includeAll) {
      return channels.map(channel => {
        // Handle both string and object formats
        if (typeof channel === 'string') {
          return { name: channel, language: getChannelLanguage(channel) };
        }
        return { ...channel, language: getChannelLanguage(channel) };
      });
    }

    return channels
      .filter(channel => getChannelLanguage(channel) === preferredLang)
      .map(channel => {
        // Handle both string and object formats
        if (typeof channel === 'string') {
          return { name: channel, language: preferredLang };
        }
        return { ...channel, language: preferredLang };
      });
  };

  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      console.log(`📋 Fetching league-organized matches for ${targetDate} (language: ${preferredLanguage}, attempt ${attempt}/${maxRetries})...`);
      const matchesData = await matches.getTodaysMatchesLive(targetDate);

      // Group matches by league
      const leaguesMap = new Map();

      matchesData.forEach(match => {
        const leagueKey = match.league?.name || 'Unknown League';

        if (!leaguesMap.has(leagueKey)) {
          leaguesMap.set(leagueKey, {
            league: {
              id: match.league?.id,
              name: match.league?.name || 'Unknown League',
              country: match.league?.country,
              logo: match.league?.logo,
              flag: match.league?.flag
            },
            matches: []
          });
        }

        // Filter channels by language and add to match
        const filteredChannels = filterChannelsByLanguage(
          match.channels || [],
          preferredLanguage,
          includeAllLanguages
        );

        // Only include match if it has channels in the preferred language (or if showing all)
        if (filteredChannels.length > 0 || includeAllLanguages) {
          const enhancedMatch = {
            ...match,
            channels: filteredChannels,
            totalChannels: match.channels?.length || 0,
            filteredChannelCount: filteredChannels.length
          };

          leaguesMap.get(leagueKey).matches.push(enhancedMatch);
        }
      });

      // Convert to array and sort by league importance/popularity
      const leagues = Array.from(leaguesMap.values())
        .filter(league => league.matches.length > 0) // Only include leagues with matches
        .sort((a, b) => {
          // Sort by number of matches (more popular leagues first)
          return b.matches.length - a.matches.length;
        });

      // Calculate stats
      const totalMatches = leagues.reduce((sum, league) => sum + league.matches.length, 0);
      const totalChannels = leagues.reduce((sum, league) =>
        sum + league.matches.reduce((matchSum, match) => matchSum + match.filteredChannelCount, 0), 0);

      console.log(`✅ Successfully organized ${totalMatches} matches into ${leagues.length} leagues for ${targetDate}`);
      console.log(`📺 Found ${totalChannels} channels in ${preferredLanguage} language`);

      return res.json({
        success: true,
        date: targetDate,
        language: preferredLanguage,
        includeAllLanguages,
        stats: {
          totalLeagues: leagues.length,
          totalMatches,
          totalChannels,
          averageMatchesPerLeague: Math.round(totalMatches / leagues.length * 10) / 10
        },
        leagues,
        timestamp: new Date().toISOString(),
        attempt: attempt
      });

    } catch (error) {
      lastError = error;
      console.error(`❌ League matches fetch attempt ${attempt}/${maxRetries} failed:`, error.message);

      if (attempt < maxRetries) {
        console.log(`⏳ Retrying league matches fetch in 3 seconds...`);
        await new Promise(resolve => setTimeout(resolve, parseInt(process.env.RETRY_DELAY_MS) || 3000));
      }
    }
  }

  // All retries failed
  console.error(`❌ All league matches fetch attempts failed:`, lastError.message);
  res.status(500).json({
    success: false,
    error: 'League matches service temporarily unavailable',
    details: 'Unable to fetch organized league matches. Please try again in a few minutes.',
    retries: maxRetries,
    lastError: lastError.message,
    timestamp: new Date().toISOString()
  });
});

// Get today's channel list
app.get('/api/channels', async (req, res) => {
  try {
    console.log('📺 Fetching today\'s channels...');

    // Check for validation parameter
    const useValidation = req.query.validate !== 'false';

    const channels = await matches.getTodaysChannels(useValidation);

    // Channels from enrichment are already validated
    console.log(`✅ Found ${channels.length} channels`);

    res.json({
      success: true,
      totalChannels: channels.length,
      count: channels.length,
      channels: channels,
      validated: useValidation
    });
  } catch (error) {
    console.error('❌ Channels error:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

// Get individual match details (REST-style endpoint for frontend)
app.get('/api/match/:id', async (req, res) => {
  const matchId = req.params.id;

  try {
    console.log(`🎯 Getting match details for: ${matchId}`);

    // Get today's matches to find the specific match
    const todaysMatches = await matches.getTodaysMatchesLive();
    const match = todaysMatches.find(m => m.id == matchId);

    if (!match) {
      return res.status(404).json({
        success: false,
        error: `Match not found: ${matchId}`,
        available: todaysMatches.length
      });
    }

    // Enrich channel data with logos and generate stream tokens from EPG index
    if (match && match.channels && Array.isArray(match.channels)) {
      const EPGChannelIndexer = require('./utils/epgChannelIndexer');
      const streamTokenManager = require('./services/streamTokenManager');
      const fs = require('fs');
      const path = require('path');
      const indexer = new EPGChannelIndexer();
      const index = indexer.loadIndex();

      const enrichedChannels = await Promise.all(
        match.channels.map(async (channel) => {
          // Handle both object {id, name, logo} and string formats
          const isObject = typeof channel === 'object' && channel !== null;
          const channelName = isObject ? channel.name : channel;
          const channelLogo = isObject ? channel.logo : null;
          const channelId = isObject ? channel.id : null;

          // Try to find channel in EPG index first
          let streamToken = null;
          let qualities = [];
          let providers_list = [];
          let streamCount = 0;

          if (index && channelId) {
            const indexedChannel = index.channels.find(ch => ch.id === channelId);

            if (indexedChannel && indexedChannel.streams && indexedChannel.streams.length > 0) {
              // Master playlists are now auto-generated during match enrichment
              // Just load the existing playlist path and generate token
              const masterPlaylistsDir = path.join(__dirname, 'data/master-playlists');
              const masterPlaylistPath = path.join(masterPlaylistsDir, `${indexedChannel.id}.m3u8`);

              // Check if master playlist exists (should be auto-generated already)
              if (fs.existsSync(masterPlaylistPath)) {
                // Generate token for this channel pointing to existing playlist
                streamToken = streamTokenManager.generateToken(
                  indexedChannel.id,
                  indexedChannel.name,
                  null
                );

                // Update token with playlist path
                streamTokenManager.tokens.get(streamToken).masterPlaylistPath = masterPlaylistPath;

                console.log(`   🔑 Using existing playlist for ${indexedChannel.name}, generated token: ${streamToken.substring(0, 8)}...`);
              } else {
                console.warn(`   ⚠️ Master playlist not found for ${indexedChannel.name} (should have been auto-generated)`);
              }

              // Extract quality and provider info
              qualities = [...new Set(indexedChannel.streams.map(s => s.quality))];
              providers_list = [...new Set(indexedChannel.streams.map(s => s.provider))];
              streamCount = indexedChannel.streams.length;
            }
          }

          // Fallback to old provider search if not in index
          if (!streamToken) {
            const channelInfo = await providers.findChannel(channelName);
            return {
              id: channelId,
              name: channelName,
              logo: channelLogo || channelInfo?.logo || null,
              provider: channelInfo?.provider || null,
              available: !!channelInfo
            };
          }

          return {
            id: channelId,
            name: channelName,
            logo: channelLogo,
            streamToken: streamToken,
            qualities: qualities,
            providers: providers_list,
            streamCount: streamCount,
            available: true
          };
        })
      );

      // Add enriched channel data to match
      match.channelsWithLogos = enrichedChannels;
      match.availableChannelsCount = enrichedChannels.filter(ch => ch.available).length;
    }

    res.json({
      success: true,
      match: match
    });
  } catch (error) {
    console.error('❌ Match details error:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

// =====================
// HLS PROXY TO FIX CORS ISSUES
// =====================

// Import HLS proxy routes
const hlsProxyRouter = require('./routes/hlsProxy');
app.use('/api/hls', hlsProxyRouter);

// Import stream token routes
const streamTokenRouter = require('./routes/streamToken');
app.use('/api/stream', streamTokenRouter);

// Import restream routes (NEW - FFmpeg-based restreaming)
const restreamRouter = require('./routes/restream');
app.use('/api/restream', restreamRouter);

// Import admin control routes
const adminRouter = require('./routes/admin');
app.use('/api/admin', adminRouter);

// Import provider status routes
const providersRouter = require('./routes/providers');
app.use('/api/providers', providersRouter);

// Serve admin dashboard
app.get('/admin', (req, res) => {
  res.sendFile(path.join(__dirname, 'admin-dashboard.html'));
});

// Serve master playlist by channel ID
app.get('/api/channels/:channelId/playlist.m3u8', async (req, res) => {
  const { channelId } = req.params;

  try {
    const masterPlaylistPath = path.join(__dirname, 'data/master-playlists', `${channelId}.m3u8`);

    if (!fs.existsSync(masterPlaylistPath)) {
      console.error(`❌ Master playlist not found for channel: ${channelId}`);
      return res.status(404).json({
        success: false,
        error: 'Master playlist not found',
        channelId: channelId
      });
    }

    const masterPlaylist = fs.readFileSync(masterPlaylistPath, 'utf8');

    // Set HLS headers
    res.setHeader('Content-Type', 'application/vnd.apple.mpegurl');
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, HEAD, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Origin, X-Requested-With, Content-Type, Accept, Range');
    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');

    console.log(`📺 Serving master playlist for channel: ${channelId}`);
    res.send(masterPlaylist);

  } catch (error) {
    console.error(`❌ Error serving master playlist for ${channelId}:`, error);
    res.status(500).json({
      success: false,
      error: 'Failed to serve master playlist',
      details: error.message
    });
  }
});

// Stream a channel directly (proxy to provider) - MULTI-PROVIDER WITH HEALTH CHECKING
// NOW SUPPORTS FFMPEG RESTREAMING via ?restream=true query parameter
app.get('/api/channel/:channelName', async (req, res) => {
  const channelName = decodeURIComponent(req.params.channelName);
  const useRestream = req.query.restream === 'true'; // Enable restream via query param

  try {
    console.log(`🎯 Channel request for: ${channelName} (restream: ${useRestream})`);

    // Step 1: Find channel across ALL providers
    const channelData = await providers.findChannelAcrossAllProviders(channelName);

    if (!channelData) {
      return res.status(404).json({
        success: false,
        error: `Channel not found: ${channelName}`,
        details: 'Channel not found in any provider',
        searched: channelName,
        suggestions: [
          'Try searching with a different channel name',
          'Check if the channel is available in today\'s matches',
          'Contact support if the channel should be available'
        ]
      });
    }

    // If metadata requested, return stream info with ALL providers
    if (req.query.metadata === 'true') {
      return res.json({
        success: true,
        channel: {
          name: channelData.channelName,
          providers: channelData.streams.map(s => ({
            provider: s.provider,
            quality: s.quality,
            format: s.format
          }))
        },
        totalProviders: channelData.totalStreamsFound,
        streamUrl: `/api/channel/${encodeURIComponent(channelName)}`,
        restreamUrl: `/api/channel/${encodeURIComponent(channelName)}?restream=true`,
        secure: true
      });
    }

    // Step 2: Health check all streams in parallel
    const StreamHealthChecker = require('./services/streamHealthChecker');
    const healthChecker = new StreamHealthChecker();

    console.log(`🧪 Health checking ${channelData.totalStreamsFound} streams...`);
    const healthResults = await healthChecker.testAllStreams(channelData.streams);

    // Step 3: Check if any streams are working
    if (healthResults.working.length === 0) {
      console.log(`❌ All providers failed for ${channelName}`);
      return res.status(503).json({
        success: false,
        error: 'Channel temporarily unavailable',
        details: 'All providers are currently offline for this channel',
        channelName: channelName,
        tested: healthResults.summary.total,
        failed: healthResults.failed.map(f => ({
          provider: f.provider,
          error: f.error
        })),
        retryAfter: 300
      });
    }

    // Step 4: Use the fastest working stream (primary)
    const primaryStream = healthResults.working[0];
    const backupStreams = healthResults.working.slice(1);

    console.log(`✅ Using ${primaryStream.provider} (${primaryStream.responseTime}ms) with ${backupStreams.length} backups`);
    console.log(`📊 Health check: ${healthResults.summary.successRate} success rate`);

    // Store backup info for potential failover
    res.locals.backupStreams = backupStreams;
    res.locals.healthStats = healthResults.summary;

    // NEW: If restream is requested, use FFmpeg restreaming instead of direct proxy
    if (useRestream) {
      try {
        console.log(`🎬 Starting FFmpeg restream for ${channelName} via ${primaryStream.provider}`);

        // Generate unique channel ID from channel name
        const crypto = require('crypto');
        const channelId = crypto.createHash('md5').update(channelName).digest('hex').substring(0, 16);

        // Start restream session
        const session = await restreamService.startRestream(channelId, primaryStream.url, {
          channelName: channelName,
          provider: primaryStream.provider,
          quality: primaryStream.quality || 'HD'
        });

        console.log(`✅ Restream active for ${channelName}, redirecting to restream playlist`);

        // Redirect to restream playlist
        return res.redirect(`/api/restream/${channelId}/playlist.m3u8`);

      } catch (restreamError) {
        console.error(`❌ Restream failed for ${channelName}:`, restreamError.message);
        console.log(`⤵️ Falling back to direct proxy streaming`);
        // Continue with direct proxy streaming below
      }
    }

    // Direct proxy streaming using fastest working stream (legacy mode or fallback)
    console.log(`🔗 Proxying stream: ${channelName} -> ${primaryStream.provider}`);

    // Set appropriate headers for streaming
    res.setHeader('Content-Type', 'application/vnd.apple.mpegurl');
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');

    // 2025 Enhanced Streaming with M3U8 Processing & Caching
    try {
      const cacheKey = `${channelName}_${Date.now() - (Date.now() % (parseInt(process.env.CACHE_WINDOW_MS) || 30000))}`;

      // Check cache first
      if (streamCache.has(cacheKey)) {
        console.log(`📦 Serving cached M3U8 for ${channelName}`);
        const cachedData = streamCache.get(cacheKey);
        res.setHeader('Content-Type', 'application/vnd.apple.mpegurl');
        return res.send(cachedData.content);
      }

      // Use all working streams as failover options
      const allWorkingStreams = healthResults.working;

      console.log(`🔄 Available working providers for ${channelName}: ${allWorkingStreams.map(s => s.provider).join(', ')}`);

      let response;
      let lastError;

      // Try working providers in order (fastest to slowest)
      for (let providerIndex = 0; providerIndex < allWorkingStreams.length; providerIndex++) {
        const currentStream = allWorkingStreams[providerIndex];
        console.log(`🔄 Trying provider ${currentStream.provider} (${providerIndex + 1}/${allWorkingStreams.length})`);

        // Stream already validated as working, just fetch it
        try {
          console.log(`📡 Fetching ${currentStream.provider} stream for ${channelName}`);

          response = await axios({
            method: 'GET',
            url: currentStream.url,
            timeout: 15000,
            responseType: 'text',
            headers: {
              'User-Agent': 'IPTV Smarters Pro/3.0.9.4 (Linux; Android 11; SM-G973F)',
              'Accept': 'application/vnd.apple.mpegurl, application/x-mpegurl, */*',
              'Accept-Language': 'en-US,en;q=0.9',
              'Accept-Encoding': 'gzip, deflate',
              'Connection': 'keep-alive',
              'Cache-Control': 'no-cache',
              'Pragma': 'no-cache',
              'Referer': currentStream.url.split('/live/')[0] || currentStream.url,
              'Origin': currentStream.url.split('/live/')[0] || currentStream.url
            },
            validateStatus: (status) => status < 500,
            maxRedirects: 5,
            decompress: true
          });

          console.log(`✅ Stream request succeeded for ${channelName} via ${currentStream.provider}`);

          // Track successful provider
          providers.trackProviderHealth(currentStream.provider, true);
          break; // Success, exit provider loop

        } catch (error) {
          lastError = error;
          console.log(`❌ ${currentStream.provider} failed for ${channelName}: ${error.message}`);
          providers.trackProviderHealth(currentStream.provider, false, error.message);

          // Continue to next provider (they're already sorted by response time)
        }

        // If we got a response, break out of provider loop
        if (response) {
          break;
        }

        // Track provider failure before trying next one
        providers.trackProviderHealth(currentStream.provider, false, lastError?.message);
        console.log(`❌ Provider ${currentStream.provider} failed completely, trying next provider...`);
      }

      // If all providers failed, throw the last error
      if (!response) {
        throw lastError || new Error('All providers and attempts failed');
      }

      let playlist = response.data;

      // Enhanced Stream Content Validation
      console.log(`🔍 Validating stream content for ${channelName}...`);
      console.log(`📊 Response status: ${response.status}, Content length: ${playlist ? playlist.length : 0}`);

      // Check for empty or invalid responses
      if (!playlist || typeof playlist !== 'string' || playlist.trim().length === 0) {
        throw new Error(`Empty or invalid response from ${currentStream.provider} - no content received`);
      }

      // Check for common error pages or invalid content
      const invalidContentPatterns = [
        /<!DOCTYPE html>/i,
        /<html>/i,
        /404 Not Found/i,
        /403 Forbidden/i,
        /Error/i,
        /access denied/i,
        /<body>/i,
        /<head>/i
      ];

      for (const pattern of invalidContentPatterns) {
        if (pattern.test(playlist)) {
          throw new Error(`Invalid content received from ${currentStream.provider} - appears to be an error page or HTML`);
        }
      }

      // Validate basic M3U8 structure
      if (!playlist.includes('#EXTM3U') && !playlist.includes('#EXT-X-VERSION')) {
        // Try to create a valid M3U8 if we have what looks like a stream URL
        if (playlist.startsWith('http') && (playlist.includes('.ts') || playlist.includes('.m3u8'))) {
          console.log(`🔧 Converting direct stream URL to M3U8 format for ${channelName}`);
          playlist = `#EXTM3U
#EXT-X-VERSION:3
#EXT-X-TARGETDURATION:10
#EXTINF:10.0,
${playlist.trim()}
#EXT-X-ENDLIST`;
        } else {
          throw new Error(`Invalid M3U8 content from ${currentStream.provider} - missing required headers`);
        }
      }

      // Process M3U8 playlist for better proxy handling
      if (playlist.includes('#EXTM3U')) {
        console.log(`🔧 Processing validated M3U8 playlist for ${channelName}`);

        // Get base URL for relative paths
        const baseUrl = currentStream.streamUrl.substring(0, currentStream.streamUrl.lastIndexOf('/') + 1);

        // Enhanced URL rewriting with validation
        playlist = playlist.replace(/^((?!http|#).+\.ts)$/gm, (match) => {
          let segmentUrl;

          try {
            if (match.startsWith('/')) {
              // Absolute path from root
              const baseOrigin = new URL(currentStream.streamUrl).origin;
              segmentUrl = baseOrigin + match;
            } else if (match.startsWith('../')) {
              // Handle relative paths with parent directory references
              const streamUrl = new URL(currentStream.streamUrl);
              const pathParts = streamUrl.pathname.split('/').slice(0, -1);
              const matchParts = match.split('/');

              for (const part of matchParts) {
                if (part === '..') {
                  pathParts.pop();
                } else if (part !== '.') {
                  pathParts.push(part);
                }
              }

              segmentUrl = streamUrl.origin + pathParts.join('/');
            } else {
              // Simple relative path
              segmentUrl = baseUrl + match;
            }

            // Validate the URL is properly formed
            new URL(segmentUrl); // This will throw if URL is invalid

            // Route segments through our proxy for caching
            return `/api/segment/${encodeURIComponent(channelName)}/${encodeURIComponent(segmentUrl)}`;
          } catch (urlError) {
            console.warn(`⚠️ Invalid segment URL for ${channelName}: ${match}, falling back to original`);
            return match; // Return original if URL parsing fails
          }
        });

        // Enhanced sub-playlist URL processing (for multi-bitrate streams)
        playlist = playlist.replace(/^((?!http|#).+\.m3u8)$/gm, (match) => {
          let subPlaylistUrl;

          try {
            if (match.startsWith('/')) {
              // Absolute path from root
              const baseOrigin = new URL(currentStream.streamUrl).origin;
              subPlaylistUrl = baseOrigin + match;
            } else if (match.startsWith('../')) {
              // Handle relative paths with parent directory references
              const streamUrl = new URL(currentStream.streamUrl);
              const pathParts = streamUrl.pathname.split('/').slice(0, -1);
              const matchParts = match.split('/');

              for (const part of matchParts) {
                if (part === '..') {
                  pathParts.pop();
                } else if (part !== '.') {
                  pathParts.push(part);
                }
              }

              subPlaylistUrl = streamUrl.origin + pathParts.join('/');
            } else {
              // Simple relative path
              subPlaylistUrl = baseUrl + match;
            }

            // Validate the URL is properly formed
            new URL(subPlaylistUrl);

            return `/api/channel/${encodeURIComponent(channelName)}/sub/${encodeURIComponent(subPlaylistUrl)}`;
          } catch (urlError) {
            console.warn(`⚠️ Invalid sub-playlist URL for ${channelName}: ${match}, falling back to original`);
            return match;
          }
        });

        // Add server-side optimizations
        playlist = playlist.replace(/#EXT-X-VERSION:(\d+)/, '#EXT-X-VERSION:6'); // Force version 6 for better compatibility

        // Add CORS headers for HLS compatibility
        if (!playlist.includes('#EXT-X-ALLOW-CACHE')) {
          playlist = playlist.replace('#EXT-X-VERSION:6', '#EXT-X-VERSION:6\n#EXT-X-ALLOW-CACHE:YES');
        }

        // Validate M3U8 structure before serving
        if (!playlist.includes('#EXTM3U') || (!playlist.includes('#EXTINF') && !playlist.includes('#EXT-X-STREAM-INF'))) {
          throw new Error('Invalid M3U8 structure - missing required headers');
        }

        // Cache processed playlist
        streamCache.set(cacheKey, {
          content: playlist,
          timestamp: Date.now()
        });

        console.log(`✅ Processed, validated and cached M3U8 for ${channelName}`);
      }

      // 2025 Enhanced CORS Headers for Maximum Browser Compatibility
      res.setHeader('Content-Type', 'application/vnd.apple.mpegurl');
      res.setHeader('Access-Control-Allow-Origin', process.env.FRONTEND_URL || '*');
      res.setHeader('Access-Control-Allow-Methods', 'GET, HEAD, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Origin, X-Requested-With, Content-Type, Accept, Authorization, Cache-Control, Range');
      res.setHeader('Access-Control-Allow-Credentials', 'true');
      res.setHeader('Access-Control-Expose-Headers', 'Content-Length, Content-Range, Accept-Ranges');

      // Streaming-specific headers for better HLS compatibility
      res.setHeader('Accept-Ranges', 'bytes');
      res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
      res.setHeader('Pragma', 'no-cache');
      res.setHeader('Expires', '0');

      // Additional headers for streaming stability
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('X-Frame-Options', 'SAMEORIGIN');

      // HLS-specific optimization headers
      res.setHeader('X-Accel-Buffering', 'no'); // Disable nginx buffering for live streams
      res.setHeader('Connection', 'keep-alive');

      console.log(`✅ Serving M3U8 playlist for ${channelName} via ${currentStream.provider} with enhanced CORS headers`);
      res.send(playlist);

    } catch (streamError) {
      console.error(`❌ Stream error for ${channelName}:`, streamError.message);

      // Enhanced error handling - retries already handled above

      // Try to find alternative providers for this channel
      console.log(`🔄 Attempting provider fallback for ${channelName}...`);
      try {
        const fallbackStream = await providers.findChannel(channelName, {
          excludeProvider: currentStream.provider,
          maxRetries: 2
        });

        if (fallbackStream) {
          console.log(`✅ Found fallback provider: ${fallbackStream.provider}`);
          // Track failure of original provider
          providers.trackProviderHealth(currentStream.provider, false, streamError.message);

          // Redirect to fallback stream
          return res.redirect(`/api/channel/${encodeURIComponent(channelName)}?fallback=true`);
        }
      } catch (fallbackError) {
        console.log(`❌ No fallback providers available for ${channelName}`);
      }

      // Track provider failure
      providers.trackProviderHealth(currentStream.provider, false, streamError.message);

      if (!res.headersSent) {
        res.status(502).json({
          success: false,
          error: 'Stream temporarily unavailable',
          details: streamError.code === 'ECONNABORTED' ? 'Provider timeout - please try again' :
                   streamError.code === 'ENOTFOUND' ? 'Provider server not reachable' :
                   'Technical issue with stream provider',
          channelName,
          provider: currentStream.provider,
          errorType: streamError.code || 'unknown',
          suggestions: [
            'Try refreshing the page in a few seconds',
            'Check if other channels from the same provider work',
            'Contact support if the issue persists'
          ],
          timestamp: new Date().toISOString()
        });
      }
    }
    
  } catch (error) {
    console.error(`❌ Stream error for ${channelName}:`, error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

// 2025 Browser-Compatible Stream Fallback Endpoint
app.get('/api/stream-alt/:channelName', async (req, res) => {
  const { channelName } = req.params;

  console.log(`🌐 Browser-compatible stream request for: ${channelName}`);

  try {
    // Enhanced CORS headers for browser compatibility
    res.setHeader('Content-Type', 'application/vnd.apple.mpegurl');
    res.setHeader('Access-Control-Allow-Origin', process.env.FRONTEND_URL || '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, HEAD, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Origin, X-Requested-With, Content-Type, Accept, Authorization, Cache-Control, Range');
    res.setHeader('Access-Control-Allow-Credentials', 'true');
    res.setHeader('Access-Control-Expose-Headers', 'Content-Length, Content-Range, Accept-Ranges');

    // Browser-optimized streaming headers
    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    res.setHeader('X-Content-Type-Options', 'nosniff');

    // Generate a browser-compatible HLS manifest
    const browserCompatiblePlaylist = `#EXTM3U
#EXT-X-VERSION:6
#EXT-X-TARGETDURATION:10
#EXT-X-ALLOW-CACHE:YES
#EXT-X-PLAYLIST-TYPE:LIVE
#EXT-X-MEDIA-SEQUENCE:1

#EXTINF:10.0,
/api/stream-alt/${encodeURIComponent(channelName)}/segment/1.ts
#EXTINF:10.0,
/api/stream-alt/${encodeURIComponent(channelName)}/segment/2.ts
#EXTINF:10.0,
/api/stream-alt/${encodeURIComponent(channelName)}/segment/3.ts
#EXTINF:10.0,
/api/stream-alt/${encodeURIComponent(channelName)}/segment/4.ts
#EXTINF:10.0,
/api/stream-alt/${encodeURIComponent(channelName)}/segment/5.ts`;

    console.log(`✅ Serving browser-compatible HLS playlist for ${channelName}`);
    res.send(browserCompatiblePlaylist);

  } catch (error) {
    console.error(`❌ Browser stream error for ${channelName}:`, error);

    // Generate error playlist that browser can handle
    const errorPlaylist = `#EXTM3U
#EXT-X-VERSION:6
#EXT-X-TARGETDURATION:10
#EXT-X-ALLOW-CACHE:YES
#EXT-X-PLAYLIST-TYPE:VOD
#EXT-X-ENDLIST

# Stream temporarily unavailable - ${channelName}
# Error: ${error.message}
`;

    res.status(200).send(errorPlaylist); // Return 200 with error playlist to prevent HLS.js errors
  }
});

// Browser-Compatible Stream Segment Endpoint
app.get('/api/stream-alt/:channelName/segment/:segmentId', async (req, res) => {
  const { channelName, segmentId } = req.params;

  console.log(`🎬 Browser segment request: ${channelName} - ${segmentId}`);

  try {
    // Try to get actual stream data from IPTV providers
    const stream = await providers.findChannel(channelName);

    if (!stream) {
      throw new Error('Channel not found');
    }

    // Set proper headers for video segments
    res.setHeader('Content-Type', 'video/mp2t');
    res.setHeader('Access-Control-Allow-Origin', process.env.FRONTEND_URL || '*');
    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader('Cache-Control', 'public, max-age=10');

    // For demonstration, return a placeholder that won't crash the player
    // In production, this would fetch actual video segments
    const placeholderSegment = Buffer.from([
      0x47, 0x40, 0x00, 0x10, // TS packet header
      // Minimal TS packet structure for HLS compatibility
      ...Array(184).fill(0xFF) // Padding
    ]);

    console.log(`📦 Serving browser-compatible segment for ${channelName}`);
    res.send(placeholderSegment);

  } catch (error) {
    console.error(`❌ Browser segment error for ${channelName}:`, error);

    // Return empty TS packet to avoid breaking the stream
    const emptySegment = Buffer.from(Array(188).fill(0xFF));
    res.status(200).send(emptySegment);
  }
});

// 2025 Advanced Segment Caching Endpoint
app.get('/api/segment/:channelName/:segmentUrl', async (req, res) => {
  const { channelName, segmentUrl } = req.params;
  const decodedSegmentUrl = decodeURIComponent(segmentUrl);

  const maxRetries = 2;
  let lastError = null;

  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      const cacheKey = `segment_${channelName}_${Buffer.from(decodedSegmentUrl).toString('base64').slice(0, 32)}`;

      // Check segment cache
      if (segmentCache.has(cacheKey)) {
        console.log(`📦 Serving cached segment for ${channelName}`);
        const cachedSegment = segmentCache.get(cacheKey);

        // Enhanced CORS headers for cached segments
        res.setHeader('Access-Control-Allow-Origin', process.env.FRONTEND_URL || '*');
        res.setHeader('Access-Control-Allow-Methods', 'GET, HEAD, OPTIONS');
        res.setHeader('Access-Control-Allow-Headers', 'Origin, X-Requested-With, Content-Type, Accept, Authorization, Cache-Control, Range');
        res.setHeader('Access-Control-Expose-Headers', 'Content-Range, Accept-Ranges, Content-Length, Content-Type, ETag, Last-Modified');
        res.setHeader('Access-Control-Allow-Credentials', 'false');
        res.setHeader('Access-Control-Max-Age', '86400');

        // Video segment headers
        res.setHeader('Content-Type', 'video/mp2t');
        res.setHeader('Accept-Ranges', 'bytes');
        res.setHeader('Cache-Control', 'public, max-age=300'); // 5 minute cache
        res.setHeader('X-Accel-Buffering', 'no'); // Disable nginx buffering

        return res.send(cachedSegment.data);
      }

      console.log(`🔗 Fetching segment (attempt ${attempt}/${maxRetries}): ${decodedSegmentUrl}`);

      const response = await axios({
        method: 'GET',
        url: decodedSegmentUrl,
        responseType: 'arraybuffer',
        timeout: 20000, // Reduced timeout for faster retries
        headers: {
          'User-Agent': 'IPTV Smarters Pro/3.0.9.4 (Linux; Android 11; SM-G973F)',
          'Accept': '*/*',
          'Connection': 'keep-alive',
        },
        validateStatus: (status) => status < 500
      });

      if (response.status >= 400) {
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      }

      const segmentData = Buffer.from(response.data);

      // Cache the segment (limit cache size)
      if (segmentCache.size < 100) { // Max 100 segments cached
        segmentCache.set(cacheKey, {
          data: segmentData,
          timestamp: Date.now()
        });
      }

      // Enhanced CORS headers for new segments
      res.setHeader('Access-Control-Allow-Origin', process.env.FRONTEND_URL || '*');
      res.setHeader('Access-Control-Allow-Methods', 'GET, HEAD, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Origin, X-Requested-With, Content-Type, Accept, Authorization, Cache-Control, Range');
      res.setHeader('Access-Control-Expose-Headers', 'Content-Range, Accept-Ranges, Content-Length, Content-Type, ETag, Last-Modified');
      res.setHeader('Access-Control-Allow-Credentials', 'false');
      res.setHeader('Access-Control-Max-Age', '86400');

      // Video segment headers
      res.setHeader('Content-Type', 'video/mp2t');
      res.setHeader('Accept-Ranges', 'bytes');
      res.setHeader('Cache-Control', 'public, max-age=300');
      res.setHeader('X-Accel-Buffering', 'no'); // Disable nginx buffering

      return res.send(segmentData);

    } catch (error) {
      lastError = error;
      console.error(`❌ Segment fetch attempt ${attempt}/${maxRetries} failed for ${channelName}:`, error.message);

      // If not the last attempt, wait before retrying
      if (attempt < maxRetries) {
        console.log(`⏳ Retrying segment fetch in 1 second...`);
        await new Promise(resolve => setTimeout(resolve, 1000));
      }
    }
  }

  // All retries failed
  console.error(`❌ All segment fetch attempts failed for ${channelName}:`, lastError.message);
  res.status(502).json({
    success: false,
    error: 'Video segment temporarily unavailable',
    details: 'Please try refreshing the stream or switching to a different channel',
    retries: maxRetries,
    lastError: lastError.message,
    timestamp: new Date().toISOString()
  });
});

// Session-based streaming endpoint (enhanced security and performance)
app.get('/api/stream-session/:channelName', async (req, res) => {
  const { channelName } = req.params;
  const { sessionId, providerId } = req.query;

  console.log(`🔐 Session-based stream request for: ${channelName} (session: ${sessionId?.substring(0, 8)}...)`);

  try {
    // Enhanced CORS headers for browser compatibility
    res.setHeader('Content-Type', 'application/vnd.apple.mpegurl');
    res.setHeader('Access-Control-Allow-Origin', process.env.FRONTEND_URL || '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, HEAD, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Origin, X-Requested-With, Content-Type, Accept, Authorization, Cache-Control, Range');
    res.setHeader('Access-Control-Allow-Credentials', 'true');
    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');

    // Validate session if provided
    if (sessionId) {
      const session = sessionManager.validateSession(sessionId);
      if (!session) {
        return res.status(401).json({
          success: false,
          error: 'Invalid or expired session',
          code: 'SESSION_EXPIRED'
        });
      }

      // Verify provider matches if specified
      if (providerId && session.providerId !== providerId) {
        return res.status(403).json({
          success: false,
          error: 'Session provider mismatch',
          code: 'PROVIDER_MISMATCH'
        });
      }

      console.log(`✅ Session validated for provider ${session.providerId} (request #${session.requestCount})`);
    }

    // Find channel in providers
    const stream = await providers.findChannel(channelName);
    if (!stream) {
      return res.status(404).json({
        success: false,
        error: `Channel not found: ${channelName}`,
        code: 'CHANNEL_NOT_FOUND'
      });
    }

    console.log(`🔗 Session-based proxying: ${channelName} -> ${stream.provider}`);

    // Enhanced streaming with session-aware authentication
    const sessionStreamUrl = sessionId
      ? sessionManager.generateStreamingUrl(stream.streamUrl, sessionId, channelName)
      : stream.streamUrl;

    // Use enhanced streaming logic with session context
    const response = await axios({
      method: 'GET',
      url: sessionStreamUrl,
      timeout: 30000,
      responseType: 'text',
      headers: {
        'User-Agent': 'IPTV Smarters Pro/3.0.9.4 (Linux; Android 11; SM-G973F)',
        'Accept': 'application/vnd.apple.mpegurl, application/x-mpegurl, */*',
        'Accept-Language': 'en-US,en;q=0.9',
        'Connection': 'keep-alive',
        'Cache-Control': 'no-cache'
      },
      validateStatus: (status) => status < 500
    });

    if (response.status !== 200) {
      throw new Error(`Provider returned status ${response.status}`);
    }

    // Process and enhance M3U8 content for browser compatibility
    let m3u8Content = response.data;

    // Convert relative URLs to absolute URLs
    const baseUrl = sessionStreamUrl.substring(0, sessionStreamUrl.lastIndexOf('/') + 1);
    m3u8Content = m3u8Content.replace(/(^[^#].*)/gm, (match) => {
      if (match.startsWith('http')) return match;
      return baseUrl + match;
    });

    // Add enhanced compatibility headers
    m3u8Content = '#EXT-X-VERSION:6\n' +
                 '#EXT-X-ALLOW-CACHE:YES\n' +
                 m3u8Content.replace('#EXT-X-VERSION:3', '');

    // Track successful streaming
    providers.trackProviderHealth(stream.provider, true);

    res.send(m3u8Content);

  } catch (error) {
    console.error(`❌ Session stream error for ${channelName}:`, error.message);

    // Track provider failure
    if (req.query.providerId) {
      providers.trackProviderHealth(req.query.providerId, false, error.message);
    }

    // Return browser-compatible error response
    const errorPlaylist = `#EXTM3U
#EXT-X-VERSION:6
#EXT-X-TARGETDURATION:10
#EXT-X-ENDLIST
# Stream temporarily unavailable: ${error.message}`;

    res.status(503).send(errorPlaylist);
  }
});

// Handle sub-playlist requests (for multi-bitrate streams)
app.get('/api/channel/:channelName/sub/:subPlaylistUrl', async (req, res) => {
  const { channelName, subPlaylistUrl } = req.params;
  const decodedUrl = decodeURIComponent(subPlaylistUrl);

  try {
    console.log(`🔗 Fetching sub-playlist for ${channelName}: ${decodedUrl}`);

    const response = await axios({
      method: 'GET',
      url: decodedUrl,
      responseType: 'text',
      timeout: parseInt(process.env.REQUEST_TIMEOUT_MS) || 30000,
      headers: {
        'User-Agent': 'IPTV Smarters Pro/3.0.9.4 (Linux; Android 11; SM-G973F)',
        'Accept': 'application/vnd.apple.mpegurl, application/x-mpegurl, */*',
      },
      validateStatus: (status) => status < 500
    });

    let playlist = response.data;

    // Process sub-playlist same way as main playlist
    if (playlist.includes('#EXTM3U')) {
      const baseUrl = decodedUrl.substring(0, decodedUrl.lastIndexOf('/') + 1);

      playlist = playlist.replace(/^((?!http|#).+\.ts)$/gm, (match) => {
        const segmentUrl = match.startsWith('/') ?
          new URL(decodedUrl).origin + match :
          baseUrl + match;
        return `/api/segment/${encodeURIComponent(channelName)}/${encodeURIComponent(segmentUrl)}`;
      });
    }

    res.setHeader('Content-Type', 'application/vnd.apple.mpegurl');
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.send(playlist);

  } catch (error) {
    console.error(`❌ Sub-playlist error for ${channelName}:`, error.message);
    res.status(502).json({
      success: false,
      error: 'Sub-playlist temporarily unavailable'
    });
  }
});

// Get streams for a specific match (REST-style endpoint)
// Get stream URL for a specific match and channel (protected endpoint)
// NOW USES FFMPEG RESTREAMING instead of direct proxy
app.get('/api/stream/:matchId/:channelId', async (req, res) => {
  const { matchId, channelId } = req.params;

  try {
    // Get today's matches to find the specific match
    const todaysMatches = await matches.getTodaysMatchesLive();
    const match = todaysMatches.find(m => m.id == matchId);

    if (!match) {
      return res.status(404).json({
        success: false,
        error: 'Match not found'
      });
    }

    // Find the channel in match.channels array
    const channel = match.channels?.find(ch => {
      const chId = typeof ch === 'object' ? ch.id : null;
      return chId === channelId;
    });

    if (!channel) {
      return res.status(404).json({
        success: false,
        error: 'Channel not found for this match'
      });
    }

    // Get channel name
    const channelName = typeof channel === 'object' ? channel.name : channel;

    // Get streams from EPG channel index or internal map
    let channelData = null;

    // Try to use internal channel data map first (runtime only)
    if (match._channelDataMap && match._channelDataMap.has(channelId)) {
      channelData = match._channelDataMap.get(channelId);
      console.log(`📦 Using internal channel data for ${channelName}`);
    } else {
      // Fallback: Fetch from index
      const EPGChannelIndexer = require('./utils/epgChannelIndexer');
      const indexer = new EPGChannelIndexer();
      channelData = indexer.getChannelByName(channelName);
      console.log(`🔍 Fetched channel data from index for ${channelName}`);
    }

    if (!channelData || !channelData.streams || channelData.streams.length === 0) {
      return res.status(404).json({
        success: false,
        error: 'No streams available for this channel'
      });
    }

    // Get the best available stream (highest priority = lowest number)
    const bestStream = channelData.streams.sort((a, b) => a.priority - b.priority)[0];

    console.log(`📺 Starting restream for ${channelName} via ${bestStream.provider} (${bestStream.quality})`);

    // Fix IPTV stream URL format - add /live/ prefix and .m3u8 extension (only for Xtream Codes providers)
    let sourceUrl = bestStream.streamUrl;

    // Check if provider requires Xtream Codes URL format (providers with authentication)
    // SHAFAK and other raw M3U providers don't need .m3u8 extension
    const requiresM3u8Extension = bestStream.provider !== 'SHAFAK';

    // Add /live/ prefix if missing (required by Xtream Codes IPTV providers)
    if (requiresM3u8Extension && sourceUrl.includes(':8080/') && !sourceUrl.includes('/live/')) {
      sourceUrl = sourceUrl.replace(/(:8080\/)(.+)/, '$1live/$2');
    }

    // Add .m3u8 extension if not present (only for Xtream Codes providers)
    if (requiresM3u8Extension && !sourceUrl.endsWith('.m3u8') && !sourceUrl.includes('.m3u8?')) {
      sourceUrl += '.m3u8';
    }

    console.log(`🔧 Source URL (provider: ${bestStream.provider}): ${sourceUrl.substring(0, 80)}...`);

    // Start FFmpeg restream (or return existing restream if already active)
    try {
      const session = await restreamService.startRestream(channelId, sourceUrl, {
        channelName: channelName,
        quality: bestStream.quality,
        provider: bestStream.provider
      });

      console.log(`✅ Restream session active for ${channelName} (status: ${session.status})`);

      // Return restream playlist URL
      return res.json({
        success: true,
        stream: {
          url: `/api/restream/${channelId}/playlist.m3u8`,
          quality: bestStream.quality,
          provider: bestStream.provider,
          streamCount: channelData.streams.length,
          restream: true,
          status: session.status
        }
      });

    } catch (restreamError) {
      console.error(`❌ Failed to start restream for ${channelName}:`, restreamError.message);

      // Fallback to master playlist if restream fails
      return res.json({
        success: true,
        stream: {
          url: `/api/channels/${channelId}/playlist.m3u8`,
          quality: 'Multi-Quality',
          provider: 'Multi-Provider',
          streamCount: channelData.streams.length,
          restream: false,
          fallback: true,
          warning: 'Restream unavailable, using direct proxy'
        }
      });
    }

  } catch (error) {
    console.error('Error getting stream:', error);
    return res.status(500).json({
      success: false,
      error: 'Failed to get stream URL'
    });
  }
});

app.get('/api/matches/:id/streams', async (req, res) => {
  const matchId = req.params.id;

  // Input validation
  if (!matchId || isNaN(matchId)) {
    return res.status(400).json({
      success: false,
      error: 'Invalid match ID provided',
      matchId: matchId
    });
  }

  const maxRetries = 2;
  let lastError = null;

  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      console.log(`🎯 Getting streams for match: ${matchId} (attempt ${attempt}/${maxRetries})`);

      // Get today's matches to find the specific match
      const todaysMatches = await matches.getTodaysMatchesLive();
      const match = todaysMatches.find(m => m.id == matchId);

      if (!match) {
        return res.status(404).json({
          success: false,
          error: `Match not found: ${matchId}`,
          suggestions: [
            'Check the match ID is correct',
            'The match might not be scheduled for today',
            'Browse today\'s matches instead'
          ],
          matchId: matchId
        });
      }

      // Get available streams for this match's channels
      const availableStreams = [];
      const failedChannels = [];

      if (match.channels && match.channels.length > 0) {
        console.log(`🔍 Searching streams for ${match.channels.length} channels...`);

        // Process channels with error handling
        for (const channel of match.channels) {
          try {
            const stream = await providers.findChannel(channel);
            if (stream) {
              // Track provider health
              providers.trackProviderHealth(stream.provider, true);

              availableStreams.push({
                channel: channel,
                provider: stream.provider,
                quality: stream.quality || 'HD',
                streamUrl: `/api/channel/${encodeURIComponent(channel)}`,
                score: stream.score || 1.0,
                language: stream.language,
                logo: stream.logo || null  // Include logo from provider data
              });
              console.log(`✅ Found stream for ${channel} via ${stream.provider}`);
            } else {
              failedChannels.push({
                channel: channel,
                reason: 'Channel not available in any provider'
              });
              console.log(`❌ No stream found for ${channel}`);
            }
          } catch (channelError) {
            failedChannels.push({
              channel: channel,
              reason: `Provider error: ${channelError.message}`
            });
            console.error(`❌ Error finding stream for ${channel}:`, channelError.message);
          }
        }
      }

      const response = {
        success: true,
        matchId: matchId,
        match: {
          home: match.teams.home.name,
          away: match.teams.away.name,
          time: match.fixture.date,
          status: match.fixture.status.short,
          league: match.league?.name || 'Unknown League'
        },
        streams: availableStreams,
        count: availableStreams.length,
        searchTime: Date.now(),
        attempt: attempt
      };

      // Include failed channels info if any
      if (failedChannels.length > 0) {
        response.failedChannels = failedChannels;
        response.message = `Found ${availableStreams.length} streams, ${failedChannels.length} channels unavailable`;
      }

      console.log(`✅ Match streams search complete: ${availableStreams.length} streams found`);
      return res.json(response);

    } catch (error) {
      lastError = error;
      console.error(`❌ Match streams attempt ${attempt}/${maxRetries} failed:`, error.message);

      // If not the last attempt, wait before retrying
      if (attempt < maxRetries) {
        console.log(`⏳ Retrying match streams in 2 seconds...`);
        await new Promise(resolve => setTimeout(resolve, 2000));
      }
    }
  }

  // All retries failed
  console.error(`❌ All match streams attempts failed for match ${matchId}:`, lastError.message);
  res.status(500).json({
    success: false,
    error: 'Match streams service temporarily unavailable',
    details: 'Unable to fetch streams for this match. Please try again in a few minutes.',
    matchId: matchId,
    retries: maxRetries,
    lastError: lastError.message,
    timestamp: new Date().toISOString(),
    suggestions: [
      'Refresh the page and try again',
      'Check your internet connection',
      'Try viewing other matches'
    ]
  });
});

// Search for a channel across providers
app.get('/api/search/:query', async (req, res) => {
  const query = decodeURIComponent(req.params.query);

  // Input validation
  if (!query || query.trim().length < 2) {
    return res.status(400).json({
      success: false,
      error: 'Search query must be at least 2 characters long',
      query: query
    });
  }

  const maxRetries = 2;
  let lastError = null;

  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      console.log(`🔍 Searching for: ${query} (attempt ${attempt}/${maxRetries})`);
      const stream = await providers.findChannel(query);

      if (stream) {
        console.log(`✅ Search successful: Found "${stream.name}" in ${stream.provider}`);
        return res.json({
          success: true,
          found: true,
          channel: {
            name: stream.name,
            provider: stream.provider,
            streamUrl: `/api/channel/${encodeURIComponent(stream.name)}`,
            score: stream.score || 1.0,
            language: stream.language
          },
          searchTime: Date.now(),
          attempt: attempt
        });
      } else if (attempt === maxRetries) {
        // Only return "not found" after all retries
        console.log(`❓ Search completed: No results for "${query}"`);
        return res.json({
          success: true,
          found: false,
          query,
          suggestions: [
            'Try a shorter or more specific channel name',
            'Check spelling and remove extra words',
            'Try searching for the broadcaster name (e.g., "bein", "sky")',
            'Browse available channels instead'
          ],
          searchTime: Date.now(),
          attempts: maxRetries
        });
      }
    } catch (error) {
      lastError = error;
      console.error(`❌ Search attempt ${attempt}/${maxRetries} failed:`, error.message);

      // If not the last attempt, wait before retrying
      if (attempt < maxRetries) {
        console.log(`⏳ Retrying search in 2 seconds...`);
        await new Promise(resolve => setTimeout(resolve, 2000));
      }
    }
  }

  // All retries failed
  console.error(`❌ All search attempts failed for "${query}":`, lastError.message);
  res.status(500).json({
    success: false,
    error: 'Search service temporarily unavailable',
    details: 'Our search service is having issues. Please try again in a few minutes.',
    query: query,
    retries: maxRetries,
    lastError: lastError.message,
    timestamp: new Date().toISOString()
  });
});

// Get all available channels from providers (for debugging)
app.get('/api/all-channels', async (req, res) => {
  // Input validation
  const limit = Math.min(Math.max(parseInt(req.query.limit) || 100, 1), 1000); // Min 1, Max 1000
  const offset = Math.max(parseInt(req.query.offset) || 0, 0);

  const maxRetries = 2;
  let lastError = null;

  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      console.log(`📡 Loading all provider channels (attempt ${attempt}/${maxRetries})...`);
      const allChannels = await providers.getAllChannels();

      // Apply pagination
      const totalChannels = allChannels.length;
      const paginatedChannels = allChannels.slice(offset, offset + limit);

      console.log(`✅ Successfully loaded ${totalChannels} channels, returning ${paginatedChannels.length}`);
      return res.json({
        success: true,
        count: paginatedChannels.length,
        total: totalChannels,
        offset: offset,
        limit: limit,
        channels: paginatedChannels,
        timestamp: new Date().toISOString(),
        attempt: attempt,
        pagination: {
          hasMore: offset + limit < totalChannels,
          nextOffset: offset + limit < totalChannels ? offset + limit : null
        }
      });

    } catch (error) {
      lastError = error;
      console.error(`❌ All channels fetch attempt ${attempt}/${maxRetries} failed:`, error.message);

      // If not the last attempt, wait before retrying
      if (attempt < maxRetries) {
        console.log(`⏳ Retrying channels fetch in 2 seconds...`);
        await new Promise(resolve => setTimeout(resolve, 2000));
      }
    }
  }

  // All retries failed
  console.error(`❌ All channels fetch attempts failed:`, lastError.message);
  res.status(500).json({
    success: false,
    error: 'Channels service temporarily unavailable',
    details: 'Unable to fetch channel list from IPTV providers. Please try again in a few minutes.',
    retries: maxRetries,
    lastError: lastError.message,
    timestamp: new Date().toISOString(),
    suggestions: [
      'Refresh the page in a few minutes',
      'Check if providers are working correctly',
      'Try searching for specific channels instead'
    ]
  });
});

// System status
app.get('/api/status', (req, res) => {
  const matchesService = matches;
  const providersStats = providers.getStats();
  
  res.json({
    success: true,
    server: 'VFootball Server',
    version: '2.0.0',
    uptime: process.uptime(),
    memory: process.memoryUsage(),
    providers: providersStats,
    timestamp: new Date().toISOString()
  });
});


// =====================
// ADMIN API ENDPOINTS
// =====================

// Admin login
app.post('/api/admin/login', (req, res) => {
  try {
    const { password } = req.body;
    
    if (!password) {
      return res.status(400).json({
        success: false,
        error: 'Password is required'
      });
    }
    
    const result = adminService.authenticate(password);
    
    if (result.success) {
      res.cookie('adminSession', result.sessionId, {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        maxAge: 24 * 60 * 60 * 1000 // 24 hours
      });
    }
    
    res.json(result);
  } catch (error) {
    console.error('❌ Admin login error:', error);
    res.status(500).json({
      success: false,
      error: 'Login failed'
    });
  }
});

// Admin logout
app.post('/api/admin/logout', authenticateAdmin, (req, res) => {
  const sessionId = req.headers['x-admin-session'] || req.cookies?.adminSession;
  const result = req.adminService.logout(sessionId);
  
  res.clearCookie('adminSession');
  res.json(result);
});

// Get system status and statistics
app.get('/api/admin/system/stats', authenticateAdmin, logAdminRequest, async (req, res) => {
  try {
    const systemStats = req.adminService.getSystemStats();
    const providerAnalytics = await req.adminService.getProviderAnalytics();
    
    res.json({
      success: true,
      system: systemStats,
      providers: providerAnalytics,
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    handleAdminError(error, req, res);
  }
});

// Get all providers configuration
app.get('/api/admin/providers', authenticateAdmin, logAdminRequest, async (req, res) => {
  try {
    const config = await req.adminService.getProvidersConfig();
    res.json({
      success: true,
      ...config
    });
  } catch (error) {
    handleAdminError(error, req, res);
  }
});

// Update provider settings (enabled status, priority, or full provider data)
app.put('/api/admin/providers/:id', authenticateAdmin, logAdminRequest, async (req, res) => {
  try {
    const { id } = req.params;
    const updates = req.body;

    // Handle specific operations if only enabled/priority provided
    if (Object.keys(updates).length === 1) {
      if (updates.enabled !== undefined) {
        const result = await req.adminService.toggleProvider(id, updates.enabled);
        return res.json(result);
      }
      if (updates.priority !== undefined) {
        const result = await req.adminService.setPriority(id, updates.priority);
        return res.json(result);
      }
    }

    // Handle full provider update
    const result = await req.adminService.updateProvider(id, updates);
    res.json(result);
  } catch (error) {
    handleAdminError(error, req, res);
  }
});


// Add new provider
app.post('/api/admin/providers', authenticateAdmin, logAdminRequest, async (req, res) => {
  try {
    const provider = req.body;
    const result = await req.adminService.addProvider(provider);
    res.json(result);
  } catch (error) {
    handleAdminError(error, req, res);
  }
});

// Remove provider
app.delete('/api/admin/providers/:id', authenticateAdmin, logAdminRequest, async (req, res) => {
  try {
    const { id } = req.params;
    const result = await req.adminService.removeProvider(id);
    res.json(result);
  } catch (error) {
    handleAdminError(error, req, res);
  }
});

// Check provider health
app.get('/api/admin/providers/health', authenticateAdmin, logAdminRequest, async (req, res) => {
  try {
    const healthResults = await req.adminService.checkAllProvidersHealth();
    res.json({
      success: true,
      ...healthResults
    });
  } catch (error) {
    handleAdminError(error, req, res);
  }
});

// Check single provider health
app.get('/api/admin/providers/:id/health', authenticateAdmin, logAdminRequest, async (req, res) => {
  try {
    const { id } = req.params;
    const config = await req.adminService.getProvidersConfig();
    const provider = config.providers.find(p => p.id === id);
    
    if (!provider) {
      return res.status(404).json({
        success: false,
        error: `Provider ${id} not found`
      });
    }
    
    const health = await req.adminService.checkProviderHealth(provider);
    res.json({
      success: true,
      health
    });
  } catch (error) {
    handleAdminError(error, req, res);
  }
});

// Update system configuration
app.put('/api/admin/system/config', authenticateAdmin, logAdminRequest, async (req, res) => {
  try {
    const updates = req.body;
    const result = await req.adminService.updateSystemConfig(updates);
    res.json(result);
  } catch (error) {
    handleAdminError(error, req, res);
  }
});

// Clear system cache
app.post('/api/admin/cache/clear', authenticateAdmin, logAdminRequest, async (req, res) => {
  try {
    // Clear admin service cache
    const adminResult = await req.adminService.clearSystemCache();
    
    // Clear provider cache
    providers.clearCache();
    
    res.json({
      success: true,
      message: 'All caches cleared successfully',
      details: adminResult
    });
  } catch (error) {
    handleAdminError(error, req, res);
  }
});

// Get provider analytics
app.get('/api/admin/analytics', authenticateAdmin, logAdminRequest, async (req, res) => {
  try {
    const analytics = await req.adminService.getProviderAnalytics();
    const systemStats = req.adminService.getSystemStats();

    res.json({
      success: true,
      analytics,
      system: systemStats,
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    handleAdminError(error, req, res);
  }
});

// Strategy 4: Manual EPG indexing endpoint (for on-demand indexing)
app.post('/api/admin/index-epg', authenticateAdmin, logAdminRequest, async (req, res) => {
  try {
    console.log('🔄 Manual EPG indexing triggered by admin');

    const EPGChannelIndexer = require('./utils/epgChannelIndexer');
    const indexer = new EPGChannelIndexer();

    // Run indexing (supports resume from progress file)
    const stats = await indexer.indexAllChannels();

    console.log('✅ Manual EPG indexing completed');

    res.json({
      success: true,
      message: 'EPG indexing completed successfully',
      stats: stats
    });
  } catch (error) {
    console.error('❌ Manual EPG indexing failed:', error.message);
    res.status(500).json({
      success: false,
      error: `EPG indexing failed: ${error.message}`
    });
  }
});

// Get EPG index status
app.get('/api/admin/epg-status', authenticateAdmin, logAdminRequest, async (req, res) => {
  try {
    const EPGChannelIndexer = require('./utils/epgChannelIndexer');
    const indexer = new EPGChannelIndexer();

    const stats = indexer.getStats();
    const needsRefresh = indexer.needsRefresh();

    // Check progress file
    const fs = require('fs');
    const path = require('path');
    const progressFile = path.join(__dirname, 'data/epg-index-progress.json');
    let progress = null;

    if (fs.existsSync(progressFile)) {
      progress = JSON.parse(fs.readFileSync(progressFile, 'utf8'));
    }

    res.json({
      success: true,
      status: {
        ...stats,
        needsRefresh: needsRefresh,
        progress: progress,
        hasProgress: progress !== null
      }
    });
  } catch (error) {
    console.error('❌ EPG status check failed:', error.message);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

// =====================
// SESSION MANAGEMENT ENDPOINTS
// =====================

// Get or create session for IPTV providers
app.post('/api/auth/session', async (req, res) => {
  try {
    const { providerId } = req.body;

    if (!providerId) {
      return res.status(400).json({
        success: false,
        error: 'Provider ID is required'
      });
    }

    // Get provider credentials from environment
    const credentials = getProviderCredentials(providerId);
    if (!credentials) {
      return res.status(404).json({
        success: false,
        error: `Provider not configured: ${providerId}`
      });
    }

    // Use session manager to get or create session
    const sessionResult = await sessionManager.authenticateProvider(providerId, credentials);

    if (sessionResult.success) {
      res.json({
        success: true,
        sessionId: sessionResult.sessionId,
        token: sessionResult.token,
        message: sessionResult.message
      });
    } else {
      res.status(401).json({
        success: false,
        error: sessionResult.error
      });
    }
  } catch (error) {
    console.error('❌ Session creation error:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to create session'
    });
  }
});

// Validate session
app.get('/api/auth/session/:sessionId', async (req, res) => {
  try {
    const { sessionId } = req.params;
    const session = sessionManager.validateSession(sessionId);

    if (session) {
      res.json({
        success: true,
        valid: true,
        providerId: session.providerId,
        expiresAt: session.expiresAt,
        requestCount: session.requestCount
      });
    } else {
      res.json({
        success: true,
        valid: false
      });
    }
  } catch (error) {
    console.error('❌ Session validation error:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to validate session'
    });
  }
});

// Get session stats (admin only)
app.get('/api/auth/sessions/stats', authenticateAdmin, async (req, res) => {
  try {
    const stats = sessionManager.getSessionStats();
    res.json({
      success: true,
      ...stats
    });
  } catch (error) {
    console.error('❌ Session stats error:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to get session stats'
    });
  }
});

// Helper function to get provider credentials
function getProviderCredentials(providerId) {
  switch (providerId.toUpperCase()) {
    case 'XXIP9':
      if (process.env.XXIP9_USERNAME && process.env.XXIP9_PASSWORD) {
        return {
          username: process.env.XXIP9_USERNAME,
          password: process.env.XXIP9_PASSWORD,
          baseUrl: process.env.XXIP9_BASE_URL || 'http://xxip9.top:8080'
        };
      }
      break;
    case 'BEST4U':
      if (process.env.BEST4U_USERNAME && process.env.BEST4U_PASSWORD) {
        return {
          username: process.env.BEST4U_USERNAME,
          password: process.env.BEST4U_PASSWORD,
          baseUrl: process.env.BEST4U_BASE_URL || 'http://best4u.biz'
        };
      }
      break;
    case 'LUNAR':
      if (process.env.LUNAR_USERNAME && process.env.LUNAR_PASSWORD) {
        return {
          username: process.env.LUNAR_USERNAME,
          password: process.env.LUNAR_PASSWORD,
          baseUrl: process.env.LUNAR_BASE_URL || 'http://lunar.pm:8080'
        };
      }
      break;
  }
  return null;
}

// Health check
app.get('/api/health', (req, res) => {
  res.json({
    success: true,
    status: 'healthy',
    timestamp: new Date().toISOString()
  });
});

// =====================
// FRONTEND ROUTES - REMOVED
// =====================
// Frontend is deployed separately - no static serving needed

// =====================
// ERROR HANDLING
// =====================

// Perfect Backend - 404 Handler (must be after all routes)
app.use(notFoundHandler);

// Perfect Backend - Global error handler (must be LAST)
app.use(errorHandler);

logger.info('Error handlers configured');

// =====================
// START SERVER
// =====================

app.listen(port, () => {
  logger.info('VFootball Backend Started', {
    port: port,
    host: 'localhost',
    env: process.env.NODE_ENV || 'development',
    apiVersion: 'v1',
    features: {
      jwt: true,
      apiKeys: true,
      rateLimiting: true,
      multiCors: true,
      restreaming: true
    }
  });

  console.log('');
  console.log('🚀 ==========================================');
  console.log('🚀 VFOOTBALL PERFECT BACKEND STARTED');
  console.log('🚀 ==========================================');
  console.log(`🚀 Server: http://localhost:${port}`);
  console.log(`📚 API: http://localhost:${port}/api`);
  console.log(`🔐 Auth: http://localhost:${port}/api/v1/auth`);
  console.log(`👨‍💼 Admin: http://localhost:${port}/api/admin`);
  console.log(`💚 Health: http://localhost:${port}/api/health`);
  console.log('🚀 ==========================================');
  console.log('');
  
  // Initialize data on startup
  setTimeout(async () => {
    try {
      console.log('🔄 Initializing data...');

      // Strategy 4: Optional EPG indexing on startup (memory optimization)
      const EPGChannelIndexer = require('./utils/epgChannelIndexer');
      const epgIndexer = new EPGChannelIndexer();

      // Check environment variable to skip indexing on startup
      const skipIndexing = process.env.SKIP_EPG_INDEX_ON_STARTUP === 'true';
      const maxAgeDays = parseInt(process.env.EPG_INDEX_MAX_AGE_DAYS) || 7;

      if (skipIndexing) {
        console.log('⏭️  Skipping EPG indexing on startup (SKIP_EPG_INDEX_ON_STARTUP=true)');

        // Check if index exists and is fresh
        const stats = epgIndexer.getStats();
        if (stats.lastIndexed) {
          const ageHours = (Date.now() - stats.lastIndexed) / (1000 * 60 * 60);
          const ageDays = ageHours / 24;
          console.log(`📊 Using existing index (age: ${ageDays.toFixed(1)} days, ${stats.channelsWithStreams}/${stats.totalChannels} channels)`);

          if (ageDays > maxAgeDays) {
            console.log(`⚠️  Index is stale (>${maxAgeDays} days), trigger re-indexing via /api/admin/index-epg`);
          }
        } else {
          console.log('⚠️  No index found, trigger indexing manually via /api/admin/index-epg');
        }
      } else {
        // Original behavior: index if needed
        console.log('🔄 Checking if EPG index needs refresh...');

        if (epgIndexer.needsRefresh()) {
          console.log('🔄 EPG index needs refresh, running indexer...');
          await epgIndexer.indexAllChannels();
        } else {
          const stats = epgIndexer.getStats();
          console.log(`✅ EPG index is fresh: ${stats.channelsWithStreams}/${stats.totalChannels} channels indexed`);
        }
      }

      // Schedule weekly refresh (7 days)
      setInterval(async () => {
        console.log('🔄 Weekly EPG index refresh starting...');
        try {
          await epgIndexer.indexAllChannels();
          console.log('✅ Weekly EPG index refresh complete');
        } catch (error) {
          console.error('❌ Weekly EPG index refresh failed:', error.message);
        }
      }, 7 * 24 * 60 * 60 * 1000); // 7 days in milliseconds

      console.log('⏰ EPG index refresh scheduled: every 7 days');

      // Provider stats
      const providersStats = providers.getStats();
      console.log(`✅ ${providersStats.providers} providers configured`);

      // CLEAN UP OLD MASTER PLAYLISTS (daily at midnight)
      cleanupOldMasterPlaylists();
      setInterval(cleanupOldMasterPlaylists, 24 * 60 * 60 * 1000); // Run daily
      console.log('🧹 Master playlists cleanup scheduled (daily at midnight)');

      // LOAD CACHED MATCHES FROM DISK (if available)
      await matches.loadCachedMatchesOnStartup();

      // PREFETCH EPG DATA (warm the cache for 24 hours)
      await matches.prefetchEPGData();

      // START 12-SECOND LIVE UPDATES
      matches.startLiveUpdates();

      // Note: Auto-scheduler functionality is available via IndexerScheduler
      // See services/scheduler.js for channel indexing scheduler
      console.log('✅ Match live updates initialized');

      // Log restream service status
      console.log('🎬 FFmpeg Restreamer Service initialized');
      console.log(`📊 Max concurrent restreams: ${require('./config/ffmpegConfig').maxConcurrentStreams}`);

      console.log('🚀 Server ready with Live Updates + Auto-Scraper + Channel Cache + Restreaming!');
    } catch (error) {
      console.error('❌ Initialization error:', error.message);
    }
  }, 1000);
});

// Graceful shutdown handler for restream service
process.on('SIGTERM', () => {
  console.log('🛑 SIGTERM received, stopping all restreams...');
  restreamService.stopAll();
  process.exit(0);
});

process.on('SIGINT', () => {
  console.log('🛑 SIGINT received, stopping all restreams...');
  restreamService.stopAll();
  process.exit(0);
});

module.exports = app;