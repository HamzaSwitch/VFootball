# Restream Lifecycle & Daily Cleanup

## Overview

The FFmpeg restreaming system creates **one restream per channel** that stays active as long as users are watching. Restreams are automatically cleaned up to match the daily match schedule.

## Restream Lifecycle

```
┌─────────────────────────────────────────────────────────────┐
│                    RESTREAM LIFECYCLE                        │
└─────────────────────────────────────────────────────────────┘

1. USER REQUESTS STREAM
   └─> Frontend: GET /api/stream/{matchId}/{channelId}
       └─> Backend checks if restream exists for channelId
           ├─> EXISTS: Return existing restream URL
           └─> NOT EXISTS: Start new FFmpeg restream

2. RESTREAM ACTIVE
   ├─> FFmpeg connects to IPTV provider (single connection)
   ├─> Generates HLS segments (4-second chunks)
   ├─> Multiple clients can access same restream
   └─> lastAccessed timestamp updated on each request

3. RESTREAM CLEANUP (4 scenarios)
   ├─> A) INACTIVITY: No access for 2 minutes
   │   └─> Auto-stopped by cleanup interval (every 5 min)
   │
   ├─> B) MIDNIGHT: New day reached (00:00)
   │   └─> All restreams stopped (matches changed)
   │
   ├─> C) MANUAL: Admin triggers cleanup
   │   └─> POST /api/restream/cleanup
   │
   └─> D) SHUTDOWN: Server stopped
       └─> Graceful shutdown stops all restreams
```

## Why Midnight Cleanup?

### Problem
- Matches are **fetched daily** from API-Football
- Each match has associated channels
- Channel IDs are based on EPG data (refreshed daily)
- **Yesterday's restreams are irrelevant for today's matches**

### Solution
At **midnight (00:00)**, the restream service:
1. Stops all active restreams
2. Cleans up FFmpeg processes
3. Deletes old segment files
4. Frees up server resources
5. Resets for the new day's matches

### Benefits
- ✅ Fresh start each day (matches reset at midnight)
- ✅ No stale restreams from finished matches
- ✅ Server resources automatically freed
- ✅ Channel IDs don't conflict with new day's data
- ✅ Aligns with match schedule (new matches each day)

## Cleanup Triggers

### 1. Inactivity Timeout (Default: 2 minutes)

**When:** Stream not accessed for 2 minutes

**Configuration:**
```env
RESTREAM_INACTIVE_TIMEOUT=120000  # 2 minutes in milliseconds
```

**Process:**
1. Every 5 minutes, cleanup interval runs
2. Checks `lastAccessed` timestamp for each restream
3. If `now - lastAccessed > 120000ms`, stop restream
4. FFmpeg process killed, files cleaned up

**Log Output:**
```
🧹 Cleaning up 2 inactive streams
🛑 Stopping restream for channel-abc123
🛑 Stopping restream for channel-def456
```

**Use Case:** User closes video player or switches channels

---

### 2. Daily Midnight Cleanup (Automatic)

**When:** Every day at 00:00 (midnight)

**Configuration:** Automatic, no configuration needed

**Process:**
1. Service calculates milliseconds until next midnight
2. Sets timeout to trigger at midnight
3. At midnight:
   - Logs reason: "New day, matches have changed"
   - Stops all active restreams
   - Reschedules next midnight cleanup

**Log Output:**
```
🕐 Daily midnight cleanup scheduled in 342 minutes
🌙 Midnight reached - Stopping all restreams (daily cleanup)
📅 Reason: New day, matches have changed
🛑 Stopping all 15 active restreams
✅ Midnight cleanup complete: 15 restreams stopped
🔄 Restreams will be recreated when new matches are requested
🕐 Daily midnight cleanup scheduled in 1440 minutes
```

**Use Case:** Daily match schedule changes, old restreams are no longer needed

---

### 3. Manual Cleanup (Admin)

**When:** Admin triggers via API

**API Endpoint:**
```bash
POST /api/restream/cleanup
```

**Example:**
```bash
curl -X POST http://localhost:5001/api/restream/cleanup
```

**Response:**
```json
{
  "success": true,
  "message": "Stopped 8 active restreams",
  "count": 8
}
```

**Log Output:**
```
🧹 Manual cleanup request - stopping all restreams
🛑 Stopping all 8 active restreams
```

**Use Case:**
- Debugging/testing
- Server maintenance
- Force refresh of all streams
- Before deploying updates

---

### 4. Server Shutdown (Graceful)

**When:** Server receives SIGTERM or SIGINT

**Process:**
1. Signal handler catches shutdown signal
2. Calls `restreamService.stopAll()`
3. Waits for all FFmpeg processes to stop
4. Server exits cleanly

**Log Output:**
```
🛑 SIGTERM received, stopping all restreams...
🛑 Stopping all 10 active restreams
🛑 Stopping restream for channel-1
🛑 Stopping restream for channel-2
...
```

**Use Case:**
- Deploying new version
- Server restart
- Docker container stop

---

## Channel ID Generation

### Match-Based Streaming
```javascript
// frontend/backend uses EPG channel ID
const channelId = "ch_beinsports1_hd";  // From EPG data

// Request stream
GET /api/stream/{matchId}/{channelId}

// Backend starts restream
restreamService.startRestream(channelId, sourceUrl, { ... });

// Returns restream URL
{
  "url": "/api/restream/ch_beinsports1_hd/playlist.m3u8"
}
```

### Direct Channel Streaming (Legacy)
```javascript
// Generate channelId from channel name hash
const crypto = require('crypto');
const channelId = crypto.createHash('md5')
  .update(channelName)
  .digest('hex')
  .substring(0, 16);

// e.g., "BeIN Sports 1 HD" -> "7f3a9b2c1d8e4f56"
```

## Restream Reuse Logic

### Same Channel, Multiple Requests

**Scenario:** 5 users watch the same match on BeIN Sports 1 HD

```
User 1: GET /api/stream/match-123/ch_beinsports1_hd
  └─> Restream STARTED (new FFmpeg process)
  └─> Returns: /api/restream/ch_beinsports1_hd/playlist.m3u8

User 2: GET /api/stream/match-123/ch_beinsports1_hd
  └─> Restream ALREADY EXISTS (reuse)
  └─> Returns: /api/restream/ch_beinsports1_hd/playlist.m3u8

User 3: GET /api/stream/match-123/ch_beinsports1_hd
  └─> Restream ALREADY EXISTS (reuse)
  └─> Returns: /api/restream/ch_beinsports1_hd/playlist.m3u8

User 4: GET /api/stream/match-123/ch_beinsports1_hd
  └─> Restream ALREADY EXISTS (reuse)
  └─> Returns: /api/restream/ch_beinsports1_hd/playlist.m3u8

User 5: GET /api/stream/match-123/ch_beinsports1_hd
  └─> Restream ALREADY EXISTS (reuse)
  └─> Returns: /api/restream/ch_beinsports1_hd/playlist.m3u8
```

**Result:**
- 1 FFmpeg process
- 1 connection to IPTV provider
- 5 clients watching (unlimited capacity)
- Provider sees only 1 connection

### Different Channels

**Scenario:** 3 users watch different channels

```
User A: BeIN Sports 1 HD → Restream 1 (FFmpeg process 1)
User B: Sky Sports Premier League → Restream 2 (FFmpeg process 2)
User C: SuperSport Football → Restream 3 (FFmpeg process 3)
```

**Result:**
- 3 FFmpeg processes
- 3 connections to IPTV provider(s)
- Max concurrent limit applies (default: 10)

## File Structure

### Restream Output Directory

```
backend/data/restream-output/
├── ch_beinsports1_hd/
│   ├── playlist.m3u8          (Master playlist)
│   ├── segment_000.ts         (Video segment 0)
│   ├── segment_001.ts         (Video segment 1)
│   ├── segment_002.ts         (Video segment 2)
│   ├── segment_003.ts         (Video segment 3)
│   └── segment_004.ts         (Video segment 4)
│
├── ch_skysports_pl/
│   ├── playlist.m3u8
│   ├── segment_000.ts
│   └── ...
│
└── 7f3a9b2c1d8e4f56/          (Legacy hash-based ID)
    ├── playlist.m3u8
    └── ...
```

### Segment Cleanup

**Rolling Window:** Keeps last 5 segments (20 seconds of video)

```
Time 0s:  segment_000.ts created
Time 4s:  segment_001.ts created
Time 8s:  segment_002.ts created
Time 12s: segment_003.ts created
Time 16s: segment_004.ts created
Time 20s: segment_005.ts created → segment_000.ts DELETED
Time 24s: segment_006.ts created → segment_001.ts DELETED
...
```

**Configuration:**
```javascript
// backend/config/ffmpegConfig.js
{
  segmentDuration: 4,     // 4 seconds per segment
  playlistSize: 5,        // Keep 5 segments in playlist

  // HLS flags auto-delete old segments
  outputOptions: [
    '-hls_flags', 'delete_segments+append_list+omit_endlist'
  ]
}
```

## Monitoring Restreams

### Check Active Restreams
```bash
curl http://localhost:5001/api/restream/list
```

**Response:**
```json
{
  "success": true,
  "count": 3,
  "streams": [
    {
      "channelId": "ch_beinsports1_hd",
      "status": "running",
      "uptime": 120345,
      "lastAccessed": 1234567890123,
      "restartCount": 0
    },
    {
      "channelId": "ch_skysports_pl",
      "status": "running",
      "uptime": 45678,
      "lastAccessed": 1234567890456,
      "restartCount": 1
    },
    {
      "channelId": "7f3a9b2c1d8e4f56",
      "status": "running",
      "uptime": 234567,
      "lastAccessed": 1234567889999,
      "restartCount": 0
    }
  ]
}
```

### Get Service Metrics
```bash
curl http://localhost:5001/api/restream/metrics
```

**Response:**
```json
{
  "success": true,
  "metrics": {
    "totalStarted": 45,
    "totalStopped": 42,
    "totalErrors": 3,
    "activeSessions": 3,
    "activeStreams": [...]
  }
}
```

### Check Specific Restream
```bash
curl http://localhost:5001/api/restream/status/ch_beinsports1_hd
```

**Response:**
```json
{
  "success": true,
  "active": true,
  "channelId": "ch_beinsports1_hd",
  "status": "running",
  "uptime": 120345,
  "progress": {
    "timemark": "00:02:03.45",
    "currentFps": 25
  },
  "error": null,
  "restartCount": 0
}
```

## Testing Midnight Cleanup

### Option 1: Wait for Actual Midnight
```bash
# Start server before midnight
node server.js

# Wait for midnight, watch logs:
# 🌙 Midnight reached - Stopping all restreams (daily cleanup)
```

### Option 2: Modify Code for Testing (Temporary)
```javascript
// In restreamer.js - scheduleMidnightCleanup()
// Change this:
tomorrow.setHours(0, 0, 0, 0); // Set to midnight

// To this (triggers in 1 minute):
tomorrow.setHours(now.getHours(), now.getMinutes() + 1, 0, 0);
```

### Option 3: Manual Cleanup (Simulates Midnight)
```bash
# Manually trigger cleanup to test behavior
curl -X POST http://localhost:5001/api/restream/cleanup
```

## Configuration Summary

### Environment Variables (.env)
```env
# Cleanup intervals
RESTREAM_CLEANUP_INTERVAL=300000      # 5 minutes (segment cleanup)
RESTREAM_INACTIVE_TIMEOUT=120000      # 2 minutes (inactive stream timeout)

# FFmpeg settings
FFMPEG_MAX_CONCURRENT=10              # Max simultaneous restreams
FFMPEG_SEGMENT_DURATION=4             # 4-second segments
FFMPEG_PLAYLIST_SIZE=5                # Keep 5 segments

# Output directory
FFMPEG_OUTPUT_DIR=./data/restream-output
```

### Code Configuration (ffmpegConfig.js)
```javascript
{
  // Segment auto-deletion
  limits: {
    maxSegmentAge: 30000  // Delete segments older than 30 seconds
  },

  // HLS flags for auto-cleanup
  outputOptions: [
    '-hls_flags', 'delete_segments+append_list+omit_endlist'
  ]
}
```

## Best Practices

### 1. Production Settings
```env
# Increase timeout for busy servers
RESTREAM_INACTIVE_TIMEOUT=300000  # 5 minutes

# More concurrent streams for high traffic
FFMPEG_MAX_CONCURRENT=20

# More frequent cleanup
RESTREAM_CLEANUP_INTERVAL=180000  # 3 minutes
```

### 2. Development Settings
```env
# Shorter timeout for faster testing
RESTREAM_INACTIVE_TIMEOUT=60000  # 1 minute

# Lower concurrent limit
FFMPEG_MAX_CONCURRENT=5

# Less frequent cleanup
RESTREAM_CLEANUP_INTERVAL=600000  # 10 minutes
```

### 3. Monitoring
- Check `/api/restream/list` regularly
- Monitor `/api/restream/metrics` for errors
- Watch server logs for midnight cleanup
- Track `totalErrors` metric

### 4. Resource Management
- Disk space: Each restream uses ~5MB (5 segments × ~1MB each)
- Memory: Each FFmpeg process uses ~50-100MB
- CPU: Minimal (codec copy, no transcoding)

### 5. Daily Workflow
```
00:00 (Midnight)
  └─> All restreams stopped automatically
  └─> Segment files deleted
  └─> Server ready for new day

06:00-23:59 (Throughout Day)
  └─> Users request streams
  └─> Restreams created on-demand
  └─> Inactive restreams auto-stopped after 2 min
  └─> Active restreams kept alive by user access

23:59
  └─> Restreams still running
  └─> Wait for midnight cleanup...
```

## Summary

✅ **1 URL per channel** (unique channelId)
✅ **Restreams reused** across multiple clients
✅ **Auto-cleanup at midnight** when matches change
✅ **Inactive timeout** (2 min) for unused streams
✅ **Manual cleanup** available via API
✅ **Graceful shutdown** on server stop
✅ **Automatic segment deletion** (rolling 20s window)

The restream lifecycle is fully automated and aligns perfectly with the daily match schedule!
