# FFmpeg Restreaming Implementation

## Overview

Successfully migrated VFootball from **direct IPTV proxy** to **FFmpeg-based restreaming** to solve provider blocking and connection issues.

## What Changed

### Architecture Migration
- **Before**: Direct proxy - Each client connection goes directly to IPTV provider
- **After**: FFmpeg restreaming - One server connection to provider, unlimited client connections from restream
- **Benefits**:
  - Bypasses provider connection limits
  - Prevents provider blocking
  - Better stability and reliability
  - Codec copy (no transcoding) for low CPU usage

### Files Created/Modified

#### 1. Dependencies (✅ Completed)
- **package.json**: Added `fluent-ffmpeg@2.1.3` and `@ffmpeg-installer/ffmpeg@1.1.0`
- **Installation**: Run `npm install` in backend directory

#### 2. Docker Configuration (✅ Completed)
- **Dockerfile**: Added FFmpeg binary installation
```dockerfile
RUN apk add --no-cache ffmpeg
RUN mkdir -p data/restream-output
```

#### 3. Environment Configuration (✅ Completed)
- **.env & .env.example**: Added FFmpeg restreaming configuration
```env
FFMPEG_PATH=/usr/bin/ffmpeg
FFMPEG_MAX_CONCURRENT=10
FFMPEG_SEGMENT_DURATION=4
FFMPEG_PLAYLIST_SIZE=5
FFMPEG_OUTPUT_DIR=./data/restream-output
RESTREAM_CLEANUP_INTERVAL=300000
RESTREAM_INACTIVE_TIMEOUT=120000
RESTREAM_BUFFER_SIZE=8192
FFMPEG_TIMEOUT=30000
```

#### 4. Configuration Module (✅ Completed)
- **backend/config/ffmpegConfig.js**: Centralized FFmpeg configuration
  - Input options: Native frame rate, reconnection, IPTV spoofing
  - Output options: HLS format, codec copy, segment management
  - Limits: Memory, disk space, concurrent streams
  - Monitoring: Metrics tracking

#### 5. Core Restreaming Service (✅ Completed)
- **backend/services/restreamer.js**: 486 lines, full-featured restreaming service
  - Class: `RestreamService extends EventEmitter`
  - Methods:
    - `startRestream(channelId, sourceUrl, options)`: Start FFmpeg restream
    - `stopRestream(channelId)`: Stop restream and cleanup
    - `restartRestream(channelId)`: Auto-restart on errors
    - `getStreamStatus(channelId)`: Get restream status
    - `getAllStreams()`: List all active restreams
    - `cleanupInactiveStreams()`: Auto-cleanup inactive streams
  - Features:
    - Concurrent stream limits (max 10)
    - Auto-restart on provider disconnect
    - Segment file auto-deletion
    - Health monitoring
    - Provider blocking prevention

#### 6. Restream API Routes (✅ Completed)
- **backend/routes/restream.js**: 346 lines, RESTful API
  - `GET /api/restream/:channelId/playlist.m3u8`: Master playlist
  - `GET /api/restream/:channelId/segment/:segmentName`: Video segments
  - `POST /api/restream/start/:channelId`: Start restream
  - `POST /api/restream/stop/:channelId`: Stop restream
  - `GET /api/restream/status/:channelId`: Stream status
  - `GET /api/restream/list`: All active streams
  - `GET /api/restream/metrics`: Service metrics
  - `POST /api/restream/restart/:channelId`: Restart restream

#### 7. Main Server Integration (✅ Completed)
- **backend/server.js**: Modified 3 key areas

**a) Service Import (Line 11)**
```javascript
const restreamService = require('./services/restreamer');
```

**b) Route Mounting (Lines 536-538)**
```javascript
const restreamRouter = require('./routes/restream');
app.use('/api/restream', restreamRouter);
```

**c) Endpoint Updates**

**`/api/stream/:matchId/:channelId` (Lines 1353-1479)**
- Now starts FFmpeg restream for match channels
- Returns restream playlist URL: `/api/restream/{channelId}/playlist.m3u8`
- Fallback to master playlist if restream fails
- Response includes `restream: true` flag

**`/api/channel/:channelName` (Lines 582-689)**
- Added `?restream=true` query parameter support
- When enabled, redirects to restream playlist
- Falls back to direct proxy if restream fails
- Metadata endpoint includes both URLs

**d) Initialization (Lines 2179-2182)**
```javascript
console.log('🎬 FFmpeg Restreamer Service initialized');
console.log(`📊 Max concurrent restreams: ${config.maxConcurrentStreams}`);
```

**e) Graceful Shutdown (Lines 2190-2201)**
```javascript
process.on('SIGTERM', () => {
  restreamService.stopAll();
  process.exit(0);
});

process.on('SIGINT', () => {
  restreamService.stopAll();
  process.exit(0);
});
```

## Testing Instructions

### Prerequisites
1. Ensure FFmpeg is installed:
```bash
# Check FFmpeg installation
ffmpeg -version

# If not installed (development):
# Windows: Download from https://ffmpeg.org/download.html
# macOS: brew install ffmpeg
# Linux: sudo apt install ffmpeg
```

2. Verify environment variables in `.env`:
```bash
cat backend/.env | grep FFMPEG
```

### Test 1: Single Channel Restream

**Step 1: Start the backend server**
```bash
cd backend
npm install
node server.js
```

**Step 2: Start a restream via API**
```bash
# Replace with actual channel ID and source URL from your IPTV provider
curl -X POST http://localhost:5001/api/restream/start/test-channel-1 \
  -H "Content-Type: application/json" \
  -d '{
    "sourceUrl": "http://your-iptv-provider.com/live/channel.m3u8",
    "channelName": "Test Channel",
    "quality": "HD"
  }'
```

**Expected Response:**
```json
{
  "success": true,
  "message": "Restream started successfully",
  "channelId": "test-channel-1",
  "playlistUrl": "/api/restream/test-channel-1/playlist.m3u8",
  "status": "running",
  "startTime": 1234567890
}
```

**Step 3: Check restream status**
```bash
curl http://localhost:5001/api/restream/status/test-channel-1
```

**Step 4: Access the restream playlist**
```bash
# Get the HLS playlist
curl http://localhost:5001/api/restream/test-channel-1/playlist.m3u8

# Should return an M3U8 playlist with segment URLs
```

**Step 5: Test in video player**
- Open VLC or any HLS-compatible player
- Play URL: `http://localhost:5001/api/restream/test-channel-1/playlist.m3u8`
- Verify video plays without buffering

**Step 6: Check logs**
```bash
# Watch server logs for FFmpeg output
# Look for:
# ▶️ FFmpeg started for test-channel-1
# 📊 test-channel-1: 00:00:30 | 25 fps
# ✅ Serving playlist for test-channel-1
```

**Step 7: Stop the restream**
```bash
curl -X POST http://localhost:5001/api/restream/stop/test-channel-1
```

**Step 8: Test manual cleanup (stops ALL restreams)**
```bash
# Useful for testing midnight cleanup behavior
curl -X POST http://localhost:5001/api/restream/cleanup
```

### Test 2: Match Stream with Restream

**Step 1: Get today's matches**
```bash
curl http://localhost:5001/api/matches
```

**Step 2: Get stream URL for a specific match**
```bash
# Replace {matchId} and {channelId} with actual values from matches response
curl http://localhost:5001/api/stream/{matchId}/{channelId}
```

**Expected Response:**
```json
{
  "success": true,
  "stream": {
    "url": "/api/restream/{channelId}/playlist.m3u8",
    "quality": "HD",
    "provider": "XXIP9",
    "streamCount": 3,
    "restream": true,
    "status": "running"
  }
}
```

**Step 3: Play the stream URL in your frontend**
- Update your video player to use the returned URL
- Verify stream plays smoothly

### Test 3: Multiple Concurrent Streams

**Step 1: Start multiple restreams**
```bash
# Start restream 1
curl -X POST http://localhost:5001/api/restream/start/channel-1 \
  -H "Content-Type: application/json" \
  -d '{"sourceUrl": "http://provider.com/stream1.m3u8", "channelName": "Channel 1"}'

# Start restream 2
curl -X POST http://localhost:5001/api/restream/start/channel-2 \
  -H "Content-Type: application/json" \
  -d '{"sourceUrl": "http://provider.com/stream2.m3u8", "channelName": "Channel 2"}'

# Start restream 3
curl -X POST http://localhost:5001/api/restream/start/channel-3 \
  -H "Content-Type: application/json" \
  -d '{"sourceUrl": "http://provider.com/stream3.m3u8", "channelName": "Channel 3"}'
```

**Step 2: List all active restreams**
```bash
curl http://localhost:5001/api/restream/list
```

**Expected Response:**
```json
{
  "success": true,
  "count": 3,
  "streams": [
    {
      "channelId": "channel-1",
      "status": "running",
      "uptime": 12345,
      "lastAccessed": 1234567890,
      "restartCount": 0
    },
    // ... more streams
  ]
}
```

**Step 3: Get service metrics**
```bash
curl http://localhost:5001/api/restream/metrics
```

**Expected Response:**
```json
{
  "success": true,
  "metrics": {
    "totalStarted": 3,
    "totalStopped": 0,
    "totalErrors": 0,
    "activeSessions": 3,
    "activeStreams": [...]
  }
}
```

**Step 4: Monitor server resources**
```bash
# Check CPU and memory usage
# FFmpeg should use minimal CPU with codec copy
top -p $(pgrep -f "node server.js")
```

**Step 5: Test concurrent limit (max 10 by default)**
```bash
# Try to start 11th restream
curl -X POST http://localhost:5001/api/restream/start/channel-11 \
  -H "Content-Type: application/json" \
  -d '{"sourceUrl": "http://provider.com/stream11.m3u8", "channelName": "Channel 11"}'

# Should return:
# "error": "Maximum concurrent streams (10) reached"
# OR auto-stop oldest inactive stream
```

### Test 4: Auto-Restart on Error

**Step 1: Start a restream with an unstable source**
```bash
curl -X POST http://localhost:5001/api/restream/start/unstable-channel \
  -H "Content-Type: application/json" \
  -d '{"sourceUrl": "http://unstable-provider.com/stream.m3u8", "channelName": "Unstable"}'
```

**Step 2: Simulate provider disconnect**
- If possible, temporarily block the provider URL
- Or wait for natural disconnect

**Step 3: Check logs for auto-restart**
```bash
# Watch server logs:
# ❌ FFmpeg error for unstable-channel: Connection reset
# 🔄 Auto-restarting stream unstable-channel...
# 🚀 Starting restream for unstable-channel (attempt 2)
```

**Step 4: Verify restart count**
```bash
curl http://localhost:5001/api/restream/status/unstable-channel
```

**Expected Response:**
```json
{
  "success": true,
  "active": true,
  "channelId": "unstable-channel",
  "status": "running",
  "restartCount": 2  // Should increment
}
```

### Test 5: Cleanup and Inactivity Timeout

**Step 1: Start a restream**
```bash
curl -X POST http://localhost:5001/api/restream/start/inactive-test \
  -H "Content-Type: application/json" \
  -d '{"sourceUrl": "http://provider.com/stream.m3u8", "channelName": "Inactive Test"}'
```

**Step 2: Do NOT access the stream for 2+ minutes**
- Wait for `RESTREAM_INACTIVE_TIMEOUT` (default: 120000ms = 2 minutes)

**Step 3: Check if stream was auto-stopped**
```bash
# After 2 minutes, check status
curl http://localhost:5001/api/restream/status/inactive-test

# Should return:
# "active": false
# "message": "No active restream for this channel"
```

**Step 4: Check cleanup logs**
```bash
# Server logs should show:
# 🧹 Cleaning up 1 inactive streams
# 🛑 Stopping restream for inactive-test
```

### Test 6: Frontend Integration

**Step 1: Update frontend video player component**

If using HLS.js (React example):
```javascript
// Before (direct proxy):
const streamUrl = `/api/channel/${channelName}`;

// After (restream):
const streamUrl = await fetch(`/api/stream/${matchId}/${channelId}`)
  .then(res => res.json())
  .then(data => data.stream.url);
// Returns: /api/restream/{channelId}/playlist.m3u8

// Initialize HLS.js
const hls = new Hls();
hls.loadSource(streamUrl);
hls.attachMedia(videoElement);
```

**Step 2: Test in browser**
- Open your frontend application
- Select a match and channel
- Verify video loads and plays
- Check browser console for any errors
- Monitor network tab for segment requests

**Step 3: Verify CORS headers**
```bash
curl -I http://localhost:5001/api/restream/test-channel/playlist.m3u8

# Should include:
# Access-Control-Allow-Origin: *
# Access-Control-Allow-Methods: GET, HEAD, OPTIONS
# Content-Type: application/vnd.apple.mpegurl
```

## Troubleshooting

### Issue 1: FFmpeg not found
**Error:** `Error: Cannot find ffmpeg`

**Solution:**
```bash
# Install FFmpeg
# Linux:
sudo apt update && sudo apt install ffmpeg

# macOS:
brew install ffmpeg

# Windows:
# Download from https://ffmpeg.org/download.html
# Add to PATH

# Or set FFMPEG_PATH in .env:
FFMPEG_PATH=/usr/local/bin/ffmpeg
```

### Issue 2: Playlist not ready
**Error:** `Playlist not ready, stream is initializing`

**Solution:**
- Wait 5-10 seconds for FFmpeg to generate segments
- Check if source URL is valid
- Verify FFmpeg process is running: `ps aux | grep ffmpeg`
- Check server logs for FFmpeg errors

### Issue 3: Max concurrent streams reached
**Error:** `Maximum concurrent streams (10) reached`

**Solution:**
- Increase limit in `.env`: `FFMPEG_MAX_CONCURRENT=20`
- Or stop inactive streams: `curl -X POST http://localhost:5001/api/restream/stop/{channelId}`
- Cleanup will auto-stop inactive streams after 2 minutes

### Issue 4: High CPU usage
**Problem:** FFmpeg using too much CPU

**Solution:**
- Verify codec copy is enabled (no transcoding)
- Check FFmpeg logs for encoding operations
- Review `ffmpegConfig.js` output options
- Should see: `-c copy` (copy video/audio without re-encoding)

### Issue 5: Segments not found (404)
**Error:** `Segment not found: segment_001.ts`

**Solution:**
- Check output directory exists: `ls backend/data/restream-output/{channelId}/`
- Verify FFmpeg has write permissions
- Check disk space: `df -h`
- Review segment cleanup settings in `ffmpegConfig.js`

## Architecture Diagram

```
┌──────────────────────────────────────────────────────────────┐
│                         Frontend                              │
│                     (React + HLS.js)                          │
└────────────────────────┬─────────────────────────────────────┘
                         │
                         │ GET /api/stream/{matchId}/{channelId}
                         ▼
┌──────────────────────────────────────────────────────────────┐
│                    Backend Server                             │
│                     (Express.js)                              │
│                                                               │
│  ┌────────────────────────────────────────────────────┐      │
│  │           Streaming Endpoints                      │      │
│  │  - /api/stream/:matchId/:channelId (NEW)          │      │
│  │  - /api/channel/:channelName?restream=true (NEW)  │      │
│  └────────────────────┬───────────────────────────────┘      │
│                       │                                       │
│                       │ startRestream()                       │
│                       ▼                                       │
│  ┌────────────────────────────────────────────────────┐      │
│  │      RestreamService (restreamer.js)              │      │
│  │  - Manages FFmpeg processes                        │      │
│  │  - Tracks active restreams (Map)                   │      │
│  │  - Auto-restart on errors                          │      │
│  │  - Cleanup inactive streams                        │      │
│  └────────────────────┬───────────────────────────────┘      │
│                       │                                       │
│                       │ spawn FFmpeg                          │
│                       ▼                                       │
│  ┌────────────────────────────────────────────────────┐      │
│  │              FFmpeg Processes                      │      │
│  │  - Input: IPTV provider M3U8 (single connection)  │      │
│  │  - Output: HLS segments (codec copy)               │      │
│  │  - Output Dir: data/restream-output/{channelId}/  │      │
│  └────────────────────┬───────────────────────────────┘      │
└────────────────────────┼─────────────────────────────────────┘
                         │
                         │ Single connection per channel
                         ▼
┌──────────────────────────────────────────────────────────────┐
│                   IPTV Provider                               │
│              (Xtream Codes / M3U8)                            │
│  - XXIP9, Best4U, Lunar, IP96, etc.                          │
└──────────────────────────────────────────────────────────────┘

                         │
                         │ Many clients access restream
                         ▼
┌──────────────────────────────────────────────────────────────┐
│             Multiple Frontend Clients                         │
│  GET /api/restream/{channelId}/playlist.m3u8                 │
│  GET /api/restream/{channelId}/segment/segment_001.ts        │
│  (Unlimited concurrent clients per channel)                  │
└──────────────────────────────────────────────────────────────┘
```

## Benefits Achieved

1. **Provider Blocking Prevention**: Single connection to provider (appears as one client)
2. **Unlimited Client Connections**: Unlimited browsers can watch same restream
3. **Better Stability**: Auto-restart on provider disconnect
4. **Low CPU Usage**: Codec copy (no transcoding)
5. **Automatic Cleanup**:
   - Inactive streams auto-stop after 2 minutes
   - **Daily midnight cleanup** stops all restreams when matches change
6. **Resource Management**: Concurrent stream limits, segment auto-deletion
7. **Health Monitoring**: Metrics, status endpoints, progress tracking
8. **Graceful Shutdown**: Stops all restreams cleanly on server shutdown

## Next Steps

1. **Test Implementation**: Run all test scenarios above
2. **Monitor Performance**: Check CPU/memory usage under load
3. **Update Frontend**: Modify video player to use restream URLs
4. **Production Deployment**:
   - Build Docker image with FFmpeg
   - Set production environment variables
   - Configure load balancing if needed
5. **Optional Enhancements**:
   - Add authentication/authorization for restream endpoints
   - Implement adaptive bitrate streaming (multiple qualities)
   - Add recording functionality
   - Implement DVR/timeshift features

## Configuration Reference

All configuration in `backend/config/ffmpegConfig.js`:

```javascript
{
  maxConcurrentStreams: 10,      // Max simultaneous restreams
  segmentDuration: 4,             // 4-second HLS segments
  playlistSize: 5,                // Keep 5 segments in playlist
  cleanupInterval: 300000,        // Cleanup every 5 minutes
  inactiveTimeout: 120000,        // Stop after 2 minutes inactive
  outputDir: './data/restream-output',

  inputOptions: [
    '-re',                        // Native frame rate
    '-reconnect', '1',           // Auto-reconnect
    '-user_agent', 'IPTV Smarters Pro/...'  // Spoof IPTV player
  ],

  outputOptions: [
    '-c copy',                    // Codec copy (no transcoding!)
    '-f hls',                     // HLS output
    '-hls_time', '4',            // 4-second segments
    '-hls_flags', 'delete_segments+append_list+omit_endlist'
  ]
}
```

## Support

For issues or questions:
1. Check server logs: `tail -f backend/logs/server.log`
2. Check FFmpeg logs in restream service
3. Review this document's troubleshooting section
4. Verify all environment variables are set correctly

---

**Implementation completed successfully! 🎉**
- Migration from direct proxy to FFmpeg restreaming: ✅
- Core infrastructure (config, service, routes): ✅
- Server integration (endpoints, shutdown): ✅
- Ready for testing: ✅
