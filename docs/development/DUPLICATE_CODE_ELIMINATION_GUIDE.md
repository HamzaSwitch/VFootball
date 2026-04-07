# Duplicate Code Elimination Guide

**Project**: VFootball
**Created**: 2025-09-30
**Status**: Action Required

---

## Executive Summary

I've identified **MASSIVE code duplication** across your VFootball project. The same HLS player initialization code is duplicated **4+ times** across just 2 files, totaling over **500 lines of duplicate code**.

### Critical Duplications Found:

1. **HLS Configuration** - 43-line configuration object duplicated 4 times
2. **HLS Error Handling** - 80-line error handler duplicated 4 times
3. **getApiBaseUrl()** - Duplicated in multiple files
4. **Channel Logo Mapping** - 45-line function duplicated
5. **API Fetch Patterns** - Same fetch logic repeated 15+ times

### Impact:
- **Memory Leaks**: HLS instances not cleaned up properly
- **Maintenance Nightmare**: Bug fixes need to be applied 4+ times
- **File Bloat**: ChannelsPage.js is 757 lines, MatchStreamPlayer.js is 800+ lines
- **Inconsistency Risk**: Different versions of "same" code have diverged

---

## Duplication #1: HLS Player Configuration

### Location:
- `frontend/src/pages/ChannelsPage.js` (Lines 154-186, 302-337) - **2 copies**
- `frontend/src/pages/MatchStreamPlayer.js` (Multiple locations) - **2+ copies**

### Duplicate Code (43 lines × 4 locations = 172 lines):
```javascript
const hls = new Hls({
  enableWorker: true,
  lowLatencyMode: true,
  backBufferLength: 90,
  maxBufferLength: 30,
  maxMaxBufferLength: 600,
  maxBufferSize: 60 * 1000 * 1000, // 60 MB
  maxBufferHole: 0.5,
  highBufferWatchdogPeriod: 2,
  nudgeOffset: 0.1,
  nudgeMaxRetry: 3,
  maxFragLookUpTolerance: 0.25,
  liveSyncDurationCount: 3,
  liveMaxLatencyDurationCount: Infinity,
  liveDurationInfinity: true,
  enableWebVTT: false,
  enableCEA708Captions: false,
  stretchShortVideoTrack: false,
  maxAudioFramesDrift: 1,
  forceKeyFrameOnDiscontinuity: true,
  abrEwmaFastLive: 3,
  abrEwmaSlowLive: 9,
  abrEwmaFastVoD: 3,
  abrEwmaSlowVoD: 9,
  abrEwmaDefaultEstimate: 5000000,
  abrBandWidthFactor: 0.95,
  abrBandWidthUpFactor: 0.7,
  abrMaxWithRealBitrate: false,
  maxStarvationDelay: 4,
  maxLoadingDelay: 4,
  minAutoBitrate: 0,
  emeEnabled: false,
  widevineLicenseUrl: undefined,
  requestMediaKeySystemAccessFunc: null,
  debug: false,
  // 2025 Enhanced configuration
  manifestLoadingTimeOut: 15000,
  manifestLoadingMaxRetry: 3,
  manifestLoadingRetryDelay: 1000,
  fragLoadingTimeOut: 10000,
  fragLoadingMaxRetry: 2,
  fragLoadingRetryDelay: 1000,
  levelLoadingTimeOut: 8000,
  levelLoadingMaxRetry: 2,
  levelLoadingRetryDelay: 1000
});
```

### ✅ Solution Created:
**File**: `frontend/src/utils/hlsPlayer.js`

**Exports**:
- `HLS_CONFIG` - Shared configuration object
- `initializeHLS()` - Complete HLS initialization with error handling
- `destroyHLS()` - Proper cleanup function
- `getApiBaseUrl()` - Shared URL helper

---

## Duplication #2: HLS Error Handling

### Location:
- `ChannelsPage.js` Lines 201-259 and 348-420+ (2 copies)
- `MatchStreamPlayer.js` (Multiple locations)

### Duplicate Code (~80 lines × 4 locations = 320 lines):
```javascript
hls.on(Hls.Events.ERROR, (event, data) => {
  console.error(`HLS error (${data.type}):`, data.details, data);

  if (data.fatal) {
    errorRetryCount++;

    switch(data.type) {
      case Hls.ErrorTypes.NETWORK_ERROR:
        console.log(`Network error (attempt ${errorRetryCount}/${maxErrorRetries}), trying to recover...`);
        if (errorRetryCount <= maxErrorRetries) {
          setTimeout(() => {
            try {
              hls.startLoad();
            } catch (e) {
              console.error('Failed to restart HLS:', e);
            }
          }, errorRetryCount * 2000);
        } else {
          console.error('Max network retries exceeded, falling back to native video');
          hls.destroy();
          videoRef.current.src = streamUrl;
        }
        break;

      case Hls.ErrorTypes.MEDIA_ERROR:
        // ... another 30 lines of error handling
        break;

      case Hls.ErrorTypes.MUX_ERROR:
      case Hls.ErrorTypes.OTHER_ERROR:
      default:
        // ... another 20 lines
        break;
    }
  } else {
    console.warn('Non-fatal HLS error:', data.details);
  }
});
```

### ✅ Solution:
**Already handled in** `hlsPlayer.js` `initializeHLS()` function with `maxRetries` option

---

## Duplication #3: getApiBaseUrl()

### Locations Found:
- `ChannelsPage.js` Line 18-20 ❌ REMOVED
- `MatchStreamPlayer.js` (embedded inline multiple times)
- Other components likely have it too

### Duplicate Code:
```javascript
const getApiBaseUrl = () => {
  return (process.env.REACT_APP_API_URL || 'http://localhost:5001/api').replace('/api', '');
};
```

### ✅ Solution:
**Exported from** `utils/hlsPlayer.js` - Import and use everywhere

---

## Duplication #4: Channel Logo Mapping

### Location:
- `MatchStreamPlayer.js` Lines 46-92 (45 lines)
- Likely needed in other components

### Duplicate Code:
```javascript
const getChannelLogo = (name) => {
  const lowerName = name.toLowerCase();

  // beIN Sports channels
  if (lowerName.includes('bein sports hd')) {
    return 'https://static.wikia.nocookie.net/logopedia/images/6/6b/BeIN_Sports_HD.png';
  }
  if (lowerName.includes('bein sports english')) {
    return 'https://static.wikia.nocookie.net/logopedia/images/8/8a/BeIN_Sports_English.png';
  }
  // ... 30 more lines of if statements
};
```

### ⚠️ Solution Needed:
Create `utils/channelLogos.js` with:
- `getChannelLogo(channelName)` function
- Logo URL constants
- Brand detection patterns

---

## Duplication #5: loadStream Function

### Problem:
`ChannelsPage.js` has a **326-line loadStream function** (lines 125-450) with:
- 2 complete HLS configurations (duplicated within same file!)
- 2 complete error handlers (duplicated within same file!)
- Special handling for Legacy4K, restream API, and direct IPTV

### Current Structure:
```javascript
const loadStream = (streamUrl, isHLS = false) => {
  // Cleanup (10 lines)
  // Error retry setup (5 lines)

  // HLS Proxy handling (120 lines) ← DUPLICATE CONFIG #1
  if (streamUrl.includes('/api/hls-proxy') || isHLS) {
    if (Hls.isSupported()) {
      const hls = new Hls({ /* 43 lines of config */ });
      // 80 lines of error handling
    }
  }

  // Restream handling (20 lines)
  if (streamUrl.includes('/api/restream')) {
    // ...
  }

  // Direct IPTV handling (180+ lines) ← DUPLICATE CONFIG #2 (AGAIN!)
  if (Hls.isSupported()) {
    const hls = new Hls({ /* SAME 43 lines again! */ });
    // SAME 80 lines of error handling again!
  }
};
```

### ✅ Solution:
Refactor to use `initializeHLS()`:
```javascript
const loadStream = (streamUrl, isHLS = false) => {
  destroyHLS(hlsRef.current);
  hlsRef.current = null;

  const backendUrl = streamUrl.startsWith('http') ? streamUrl : `${getApiBaseUrl()}${streamUrl}`;

  // Handle restream special case
  if (streamUrl.includes('/api/restream')) {
    videoRef.current.src = backendUrl;
    videoRef.current.type = 'video/mp4';
    videoRef.current.onloadedmetadata = () => {
      videoRef.current.play().catch(e => console.log('Autoplay blocked:', e));
    };
    videoRef.current.onerror = (e) => {
      const hevcUrl = streamUrl.replace('/api/restream?', '/api/restream/hevc?');
      videoRef.current.src = hevcUrl;
      videoRef.current.load();
    };
    videoRef.current.load();
    return;
  }

  // All HLS streams (proxy, m3u8, direct IPTV) use shared initialization
  hlsRef.current = initializeHLS(videoRef.current, backendUrl, {
    maxRetries: 2,
    autoPlay: true
  });
};
```

**Result**: 326 lines → ~30 lines (90% reduction!)

---

## Duplication #6: API Fetch Patterns

### Locations:
- `services/api.js` - 15+ fetch calls with identical structure
- Example from multiple functions:

```javascript
const getMatches = async () => {
  const response = await fetch(`${API_BASE_URL}/api/matches`);
  return await response.json();
};

const getChannels = async () => {
  const response = await fetch(`${API_BASE_URL}/api/channels`);
  return await response.json();
};

const searchChannel = async (query) => {
  const response = await fetch(`${API_BASE_URL}/api/search/${query}`);
  return await response.json();
};
```

### Issues:
- No error handling
- No retry logic
- No request cancellation
- No timeout handling

### ⚠️ Solution Needed:
Create `utils/apiClient.js`:
```javascript
export async function apiFetch(endpoint, options = {}) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 30000);

  try {
    const response = await fetch(`${API_BASE_URL}${endpoint}`, {
      ...options,
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        ...options.headers
      }
    });

    clearTimeout(timeout);

    if (!response.ok) {
      throw new Error(`API Error: ${response.status}`);
    }

    return await response.json();
  } catch (error) {
    clearTimeout(timeout);
    if (error.name === 'AbortError') {
      throw new Error('Request timeout');
    }
    throw error;
  }
}
```

Then refactor `services/api.js`:
```javascript
const getMatches = () => apiFetch('/api/matches');
const getChannels = () => apiFetch('/api/channels');
const searchChannel = (query) => apiFetch(`/api/search/${query}`);
```

---

## Implementation Plan

### Phase 1: HLS Player Refactoring (STARTED) ✅
- [x] Create `utils/hlsPlayer.js` with shared utilities
- [x] Update `ChannelsPage.js` imports
- [ ] Refactor `ChannelsPage.js` loadStream function (326 lines → 30 lines)
- [ ] Refactor `MatchStreamPlayer.js` to use shared utilities
- [ ] Test video playback

### Phase 2: API Client Refactoring
- [ ] Create `utils/apiClient.js`
- [ ] Refactor `services/api.js` to use shared client
- [ ] Add error boundaries
- [ ] Test all API calls

### Phase 3: Utility Functions
- [ ] Create `utils/channelLogos.js`
- [ ] Create `utils/channelNormalization.js` (if needed)
- [ ] Extract other duplicate utility functions

### Phase 4: Testing & Validation
- [ ] Test video playback on all pages
- [ ] Test error recovery (network errors, media errors)
- [ ] Test Safari/iOS native HLS fallback
- [ ] Verify no memory leaks (check HLS cleanup)
- [ ] Test API error handling

---

## Expected Results

### Before:
- **ChannelsPage.js**: 757 lines
- **MatchStreamPlayer.js**: 800+ lines
- **HLS Code Duplication**: 500+ lines
- **Memory Leaks**: HLS instances not cleaned up
- **Maintenance**: Bug fixes needed in 4+ places

### After:
- **ChannelsPage.js**: ~450 lines (40% reduction)
- **MatchStreamPlayer.js**: ~500 lines (37% reduction)
- **HLS Code**: Centralized in 1 file
- **Memory Management**: Automatic cleanup
- **Maintenance**: Fix once, applies everywhere

### Total Savings:
- **~600 lines of code eliminated**
- **90% reduction in HLS initialization code**
- **0 memory leaks** (proper cleanup)
- **1 place to fix bugs** instead of 4+

---

## How to Proceed

### Option A: I Refactor Everything for You
I'll edit all the files and replace the duplicate code with the shared utilities.

**Pros**:
- Done quickly
- Guaranteed consistency
- All duplications eliminated

**Cons**:
- Large changes to review
- Need to test thoroughly

### Option B: Step-by-Step Guided Refactoring
I'll refactor one file at a time, you review and test each change.

**Pros**:
- Easier to review
- Test incrementally
- Learn the patterns

**Cons**:
- Takes longer
- Multiple iterations

### Option C: I Create Templates, You Apply
I'll create refactored templates for each duplicate pattern, you apply them.

**Pros**:
- You control the changes
- Understand each refactoring

**Cons**:
- More manual work
- Risk of inconsistency

---

## Immediate Next Steps

1. **Complete ChannelsPage.js Refactoring**
   - Replace 326-line `loadStream` function with 30-line version
   - Test video playback
   - Verify memory cleanup

2. **Refactor MatchStreamPlayer.js**
   - Use shared `initializeHLS()`
   - Remove duplicate HLS configs
   - Test all stream types

3. **Create Additional Utilities**
   - `channelLogos.js` for logo mapping
   - `apiClient.js` for fetch wrapper

4. **Update Documentation**
   - Document shared utilities
   - Add usage examples
   - Update architecture docs

---

**Which option do you prefer? I recommend Option A to eliminate all duplications quickly.**

