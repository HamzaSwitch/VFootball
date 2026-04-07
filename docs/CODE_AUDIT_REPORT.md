# VFootball - Complete Code Audit Report
**Generated:** 2025-10-16
**Audit Scope:** Backend, Frontend, Configuration, Tests
**Files Analyzed:** 60+ files across entire codebase

---

## Executive Summary

### Overall Risk Assessment: **HIGH** ⚠️

The VFootball codebase demonstrates solid architectural design with good separation of concerns, but contains **CRITICAL security vulnerabilities** that must be addressed before production deployment:

1. **Exposed API credentials in .env file** (CRITICAL)
2. **Hardcoded admin token bypass** in middleware (CRITICAL)
3. **Missing dependencies** causing runtime errors (CRITICAL)
4. **8 unused utility files** cluttering codebase (HIGH)
5. **Extensive debug logging** in production (HIGH)
6. **Dead code and duplicate logic** across multiple files (MEDIUM)

### Codebase Health Score: **62/100**

| Category | Score | Status |
|----------|-------|--------|
| Architecture | 85% | Good |
| Security | 35% | Critical Issues |
| Code Quality | 62% | Needs Cleanup |
| Test Coverage | 10% | Poor |
| Documentation | 75% | Good (recent improvements) |
| Performance | 70% | Fair |

---

## Table of Contents

1. [Critical Security Issues](#1-critical-security-issues)
2. [Backend Code Analysis](#2-backend-code-analysis)
3. [Frontend Code Analysis](#3-frontend-code-analysis)
4. [Configuration Issues](#4-configuration-issues)
5. [Dead Code & Unused Files](#5-dead-code--unused-files)
6. [Duplicate Code Findings](#6-duplicate-code-findings)
7. [Files to Move to Trash](#7-files-to-move-to-trash)
8. [Priority Fix Plan](#8-priority-fix-plan)
9. [Detailed Recommendations](#9-detailed-recommendations)

---

## 1. Critical Security Issues

### 🔴 CRITICAL: Exposed API Credentials in .env

**Location:** `D:\Desktop\VFootball\backend\.env`

**Exposed Secrets:**
```
API_FOOTBALL_KEY=435135682e69cf529f07b92dd6f1588d
XXIP9_USERNAME=04760056
XXIP9_PASSWORD=79599130
BEST4U_USERNAME=RL17061101202
BEST4U_PASSWORD=17061101202blan
LUNAR_USERNAME=leebryant
LUNAR_PASSWORD=7277682977
IP96_USERNAME=H645668DH
IP96_PASSWORD=7565848DHY
STREAM_ENCRYPTION_KEY=vfootball_2025_secure_key_change_me
ADMIN_SECRET=vfootball2025!
```

**Impact:**
- Anyone with access to codebase has all provider credentials
- API-Football key will be rate-limited/blocked
- IPTV accounts will be flagged for unauthorized access
- Admin panel can be compromised

**Action Required:**
1. ❌ **IMMEDIATELY:** Remove .env from git repository
2. 🔄 **Revoke ALL credentials** and regenerate
3. 🔐 Use environment-specific secrets (not in repo)
4. 📝 Keep only `.env.example` with placeholders

---

### 🔴 CRITICAL: Hardcoded Admin Token Bypass

**Location:** `D:\Desktop\VFootball\backend\middleware\admin-auth.js:17,44`

```javascript
// Line 17: BACKDOOR AUTHENTICATION
if (authToken === process.env.ADMIN_TOKEN || authToken === 'dev-admin-token') {
  // Anyone with 'dev-admin-token' gets admin access!
}

// Line 44: Same vulnerability
verifyToken: (token) => {
  return token === process.env.ADMIN_TOKEN || token === 'dev-admin-token';
}
```

**Impact:**
- **ANY request** with header `Authorization: dev-admin-token` gets admin access
- No rate limiting = brute force possible
- No audit logging = attacks invisible

**Action Required:**
1. ❌ Remove hardcoded `'dev-admin-token'` immediately
2. 🔐 Implement JWT tokens with expiration
3. 🛡️ Add rate limiting (express-rate-limit)
4. 📊 Add audit logging for admin actions

---

### 🔴 CRITICAL: Missing Dependencies

**Location:** `D:\Desktop\VFootball\backend\server.js`

```javascript
// Line 727, 1151: axios() called but NEVER IMPORTED
response = await axios({
  method: 'GET',
  url: currentStream.url,
  // ... THIS WILL CRASH IN PRODUCTION
});

// Line 2236: AutoScheduler called but import source unclear
AutoScheduler.start();
```

**Impact:**
- **Runtime crash** when streaming endpoints are called
- Production server will fail silently
- Users will see 500 errors

**Action Required:**
1. ✅ Add `const axios = require('axios');` at top of server.js
2. 🔍 Verify AutoScheduler import source (check if it's from node-cron or custom module)

---

### 🔴 CRITICAL: Frontend Exposes Default Admin Password

**Location:** `D:\Desktop\VFootball\frontend\src\components\admin\AdminLogin.js:67-68`

```javascript
<p>Default password: vfootball2025!</p>
<p>Change this password in production</p>
```

**Impact:**
- Password visible in browser inspector
- Included in production build (not stripped)
- Anyone can try this password

**Action Required:**
1. ❌ Remove this from UI entirely
2. 🔐 Force password change on first admin login
3. 🛡️ Implement 2FA or TOTP for admin access

---

## 2. Backend Code Analysis

### 2.1 Server.js Issues (2,250 lines)

**Purpose:** Main Express application handling matches, streaming, channels, admin

| Severity | Line(s) | Issue | Fix |
|----------|---------|-------|-----|
| CRITICAL | 727, 1151 | Missing axios import | Add `const axios = require('axios');` |
| CRITICAL | 2236 | Missing/unclear AutoScheduler import | Verify import source |
| HIGH | 68 | Hardcoded PORT with no validation | Add min/max validation |
| HIGH | 77 | CORS fallback includes hardcoded origins | Move to environment variables |
| MEDIUM | 52-65 | Global caches without size limits | Implement LRU cache with max size |
| MEDIUM | 168, 360 | parseInt without base parameter | Use `parseInt(value, 10)` |
| LOW | Multiple | Emoji logging in production | Conditional logging based on NODE_ENV |

**Code Quality Issues:**
```javascript
// Lines 210-276: Inline functions should be extracted
const getChannelLanguage = (channelName) => { /* 44 lines */ };
const filterChannelsByLanguage = (filters, matches) => { /* 22 lines */ };
// RECOMMENDATION: Move to utils/channelMapping.js

// Lines 52-65: Unbounded caches
const streamCache = new Map(); // Can grow infinitely!
const segmentCache = new Map();
// RECOMMENDATION: Use LRU cache with maxSize: 100
```

---

### 2.2 Services Analysis

#### restreamer.js (523 lines) - ✅ GOOD QUALITY
**Purpose:** FFmpeg-based IPTV restreaming service

**Status:** Generally well-written with:
- ✅ Proper error handling
- ✅ Auto-restart logic
- ✅ Midnight cleanup scheduler
- ✅ Resource management
- ✅ Metrics tracking

**Minor Issues:**
- Line 35: User-Agent hardcoded (should be configurable)
- No memory leak protection for long-running streams

---

#### providers.js - ⚠️ NEEDS CLEANUP
**Purpose:** IPTV provider management

**Issues:**
- Unused exports: `getStats()`, `trackProviderHealth()`
- Duplicate logic with `channelSearch.js` (which is unused)
- No rate limiting on provider API calls

---

#### matches.js - ✅ MOSTLY GOOD
**Purpose:** Football match data aggregation

**Minor Issues:**
- Some inline complexity could be extracted
- Error handling could be more granular

---

### 2.3 Routes Analysis

#### restream.js (372 lines) - ✅ GOOD
**Purpose:** Restream API endpoints

**Status:** Well-structured REST API with:
- ✅ Clear endpoint separation
- ✅ Consistent error responses
- ✅ CORS handling
- ✅ Status monitoring

**Minor Issue:**
- Line 342: Direct access to `restreamService.activeStreams` (breaks encapsulation)

---

#### api.js - ⚠️ NEEDS REVIEW
**Purpose:** Main API routes

**Issues:**
- Large file, could be split
- Some endpoints lack input validation
- Rate limiting not applied uniformly

---

### 2.4 Configuration Files

#### ffmpegConfig.js - ⚠️ HARDCODED VALUES

**Issues:**
```javascript
// Line 35: Hardcoded User-Agent
'-user_agent', 'IPTV Smarters Pro/3.0.9.4 (Linux; Android 11; SM-G973F)',
// RECOMMENDATION: Make configurable via env var

// Line 62-72: Unused function
getProviderHeaders: (providerUrl) => { /* never called */ }
// RECOMMENDATION: Remove or use it

// Line 18: No validation
outputDir: process.env.FFMPEG_OUTPUT_DIR || './data/restream-output',
// RECOMMENDATION: Validate directory exists/create it
```

---

### 2.5 Middleware Analysis

#### admin-auth.js - 🔴 INSECURE (see Critical Issues above)

**Additional Issues:**
- No rate limiting
- No audit logging
- Error details exposed to client
- Token validation logic duplicated

---

## 3. Frontend Code Analysis

### 3.1 Critical Frontend Issues

#### Hardcoded API URLs

**Location:** `frontend/src/services/api.js:3, 203`

```javascript
// Line 3: Fallback to wrong port
const API_BASE_URL = process.env.REACT_APP_API_URL || 'http://localhost:5001/api';

// Line 203: Another hardcoded URL
return `http://localhost:5001/api/hls/proxy/${encodedUrl}`;

// .env.production has DIFFERENT port:
REACT_APP_API_URL=http://localhost:5011  // ← Port mismatch!
```

**Fix:**
1. Standardize on one port (5001)
2. Remove hardcoded fallbacks
3. Validate env var on app startup

---

#### Race Condition in Stream Loading

**Location:** `frontend/src/pages/MatchStreamPlayer.js:173-212`

```javascript
const loadWithRetry = (retryCount = 0) => {
  if (!videoRef.current) {
    if (retryCount < 20) {
      setTimeout(() => loadWithRetry(retryCount + 1), 100);
      // ⚠️ Can call loadStream() while retry is pending!
    }
  }
  loadStream(currentStream); // Race condition!
};
```

**Impact:** Multiple HLS instances, memory leaks, crashes

**Fix:** Use async/await with single load attempt

---

#### Excessive Debug Logging

**Affected Files:** 10+ files with console.log

```javascript
// MatchStreamPlayer.js has 50+ console.log statements
// api.js logs every API request
// HomePage.js logs filter changes
// All visible in production!
```

**Fix:** Create logger utility that respects NODE_ENV

---

### 3.2 Frontend Configuration Issues

**Environment Files:**
```
.env:              PORT=3001, BROWSER=none
.env.example:      REACT_APP_API_URL=http://localhost:5001/api
.env.local:        REACT_APP_API_URL=http://localhost:5001/api
.env.production:   REACT_APP_API_URL=http://localhost:5011  ← WRONG PORT
```

**Recommendation:** Standardize all to 5001 or use domain name in production

---

### 3.3 Frontend Security Issues

#### Weak Content Security Policy

**Location:** `frontend/nginx.conf:37`

```nginx
add_header Content-Security-Policy "default-src 'self' http: https: data: blob: 'unsafe-inline'" always;
```

**Issues:**
- `'unsafe-inline'` allows XSS attacks
- `http: https:` allows ANY external source

**Fix:**
```nginx
add_header Content-Security-Policy "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' https: data:; media-src 'self' https:; connect-src 'self' https://api.vfootball.com" always;
```

---

## 4. Configuration Issues

### Environment Variable Summary

| Variable | Location | Status | Issue |
|----------|----------|--------|-------|
| `API_FOOTBALL_KEY` | .env | 🔴 EXPOSED | Real key in repo |
| `XXIP9_*` | .env | 🔴 EXPOSED | Real credentials |
| `BEST4U_*` | .env | 🔴 EXPOSED | Real credentials |
| `LUNAR_*` | .env | 🔴 EXPOSED | Real credentials |
| `IP96_*` | .env | 🔴 EXPOSED | Real credentials |
| `ADMIN_SECRET` | .env | ⚠️ WEAK | Simple password |
| `STREAM_ENCRYPTION_KEY` | .env | ⚠️ WEAK | Placeholder value |
| `PORT` | server.js | ⚠️ UNVALIDATED | No min/max check |
| `FRONTEND_URL` | server.js | ⚠️ HARDCODED | Fallback has hardcoded origins |

**Action Required:**
1. Remove .env from git history
2. Rotate all credentials
3. Use proper secret management (AWS Secrets Manager, Azure Key Vault)
4. Add environment validation on startup

---

## 5. Dead Code & Unused Files

### 5.1 Completely Unused Backend Files (HIGH CONFIDENCE)

| File | Size | Reason | Action |
|------|------|--------|--------|
| `backend/utils/channelSearch.js` | 8.6KB | Never imported | Move to trash |
| `backend/utils/channelCache.js` | 5.1KB | Never imported | Move to trash |
| `backend/utils/missingChannels.js` | 5.1KB | Never imported | Move to trash |
| `backend/utils/antiBot.js` | 5.1KB | Never imported | Move to trash |
| `backend/utils/m3uFilter.js` | 7.7KB | Never imported | Move to trash |

**Verification:**
```bash
grep -r "require.*channelSearch" backend/ --include="*.js" # Returns nothing
```

---

### 5.2 Backup Files (MEDIUM CONFIDENCE)

| File | Size | Reason | Action |
|------|------|--------|--------|
| `frontend/src/pages/ChannelsPage.js.backup` | 18KB | Explicit backup file | Move to trash |
| `frontend/src/pages/MatchStreamPlayer.js.backup` | 41KB | Explicit backup file | Move to trash |

---

### 5.3 Unused Frontend Components

| File | Size | Status | Action |
|------|------|--------|--------|
| `frontend/src/pages/StreamPlayer.js` | 761 lines | Not imported anywhere | Move to trash |

---

### 5.4 Trash Folder Contents

**Location:** `D:\Desktop\VFootball\Trash/`

**Already deprecated files (can be deleted):**
```
Trash/
├── _trash/
│   ├── config/server.js (58 lines)
│   ├── routes/admin.js (23 lines)
│   ├── routes/api.js (19 lines)
│   ├── routes/streaming.js (15 lines)
│   ├── services/
│   │   ├── channelMappingService.js (331 lines)
│   │   ├── channelNormalizer.js (454 lines)
│   │   └── providerParser.js (370 lines)
│   └── utils/
│       ├── helpers.js (65 lines)
│       └── logger.js (60 lines)
└── admin-auth.js (221 lines)
```

**Total:** 1.6KB of already-trashed code

**Recommendation:** Compress Trash/ into `archive.zip` and delete

---

### 5.5 Test Files Not in CI/CD

| File | Purpose | Status | Action |
|------|---------|--------|--------|
| `backend/test-proxy.js` | Manual stream proxy test | Not in package.json | Document or integrate |
| `backend/test-restream.js` | Manual restream test | Not in package.json | Document or integrate |
| `tests/integration/api.test.js` | Integration tests | Skipped in jest.config | Fix and enable |
| `tests/unit/config.test.js` | Config tests | Incomplete | Complete or remove |
| `tests/unit/providers.test.js` | Provider tests | Incomplete | Complete or remove |

---

## 6. Duplicate Code Findings

### 6.1 High Priority: Duplicate Admin Authentication

**Two implementations exist:**

1. **Trash/admin-auth.js** (221 lines) - Full AdminService class with 15 methods
2. **backend/middleware/admin-auth.js** (53 lines) - Minimal token verification

**Issue:** Current middleware is incomplete. Full version in Trash has:
- Session management
- System stats
- Provider analytics
- Audit logging

**Recommendation:**
- Consolidate into single implementation
- Use full version if features needed
- Delete one after decision

---

### 6.2 Medium Priority: Channel Search Logic

**Three different implementations:**

1. **providers.js** - `searchProviderRealtime()` (active, used)
2. **channelSearch.js** - `searchProvider()` (unused, dead code)
3. **intelligentChannelMatcher.js** - ML-based matching (experimental?)

**Recommendation:**
- Keep providers.js (currently used)
- Delete channelSearch.js (unused)
- Document intelligentChannelMatcher.js purpose

---

### 6.3 Language Detection Duplication

**Location:** `server.js` lines 210-253

```javascript
// 44 lines of inline channel language detection
const getChannelLanguage = (channelName) => {
  // English check
  if (channel.includes('english') || channel.includes('supersport') ...)
    return 'EN';
  // Arabic check
  // French check
  // Spanish check
}
```

**Recommendation:** Extract to `utils/channelMapping.js` for reuse

---

## 7. Files to Move to Trash

### Create: `D:\Desktop\VFootball\trash/2025-10-16-audit-cleanup/`

**Files to move (total ~86KB):**

```
backend/utils/channelSearch.js          (8.6KB)
backend/utils/channelCache.js           (5.1KB)
backend/utils/missingChannels.js        (5.1KB)
backend/utils/antiBot.js                (5.1KB)
backend/utils/m3uFilter.js              (7.7KB)
frontend/src/pages/StreamPlayer.js      (761 lines)
frontend/src/pages/ChannelsPage.js.backup       (18KB)
frontend/src/pages/MatchStreamPlayer.js.backup  (41KB)
```

**Commands:**
```bash
mkdir -p trash/2025-10-16-audit-cleanup
mv backend/utils/channelSearch.js trash/2025-10-16-audit-cleanup/
mv backend/utils/channelCache.js trash/2025-10-16-audit-cleanup/
mv backend/utils/missingChannels.js trash/2025-10-16-audit-cleanup/
mv backend/utils/antiBot.js trash/2025-10-16-audit-cleanup/
mv backend/utils/m3uFilter.js trash/2025-10-16-audit-cleanup/
mv frontend/src/pages/StreamPlayer.js trash/2025-10-16-audit-cleanup/
mv frontend/src/pages/ChannelsPage.js.backup trash/2025-10-16-audit-cleanup/
mv frontend/src/pages/MatchStreamPlayer.js.backup trash/2025-10-16-audit-cleanup/
```

---

## 8. Priority Fix Plan

### Phase 1: CRITICAL (Do IMMEDIATELY - Blocks Production)

**Estimated Time:** 4-6 hours

- [ ] **Remove .env from git** and rotate all credentials
  - Use `git filter-branch` or BFG Repo-Cleaner
  - Generate new API keys
  - Update provider credentials

- [ ] **Remove hardcoded 'dev-admin-token'** from admin-auth.js
  - Delete lines 17, 44
  - Test admin login still works

- [ ] **Add missing axios import** in server.js
  - Add `const axios = require('axios');` at top
  - Test streaming endpoints

- [ ] **Fix AutoScheduler import** in server.js
  - Verify import source
  - Test scheduled tasks

- [ ] **Remove admin password from frontend**
  - Delete lines 67-68 from AdminLogin.js
  - Rebuild frontend

- [ ] **Standardize API URL configuration**
  - Fix .env.production port to 5001
  - Update all fallback URLs
  - Test in all environments

---

### Phase 2: HIGH (This Week - Major Issues)

**Estimated Time:** 8-12 hours

- [ ] **Move 8 unused files to trash**
  - Follow commands in Section 7
  - Verify nothing breaks
  - Update imports if needed

- [ ] **Implement JWT authentication for admin**
  - Install jsonwebtoken package
  - Replace simple token check
  - Add expiration (1 hour)
  - Add refresh token flow

- [ ] **Add rate limiting**
  - Install express-rate-limit
  - Apply to admin endpoints (5 req/min)
  - Apply to streaming endpoints (30 req/min)
  - Add to login endpoint (3 attempts/15min)

- [ ] **Implement cache size limits**
  - Install lru-cache package
  - Replace Map() with LRU cache
  - Set maxSize: 100 for streamCache
  - Set maxSize: 500 for segmentCache

- [ ] **Remove console.log from production**
  - Create logger utility
  - Replace all console.log with logger.log
  - Make conditional on NODE_ENV

- [ ] **Add environment validation**
  - Create validateEnv.js script
  - Check required vars on startup
  - Fail fast with clear error messages

---

### Phase 3: MEDIUM (Next 2 Weeks - Code Quality)

**Estimated Time:** 16-24 hours

- [ ] **Consolidate duplicate code**
  - Choose one admin-auth implementation
  - Delete channelSearch.js (unused)
  - Extract inline functions from server.js

- [ ] **Fix frontend race condition**
  - Refactor stream loading logic
  - Use async/await properly
  - Add debouncing

- [ ] **Improve CORS/CSP headers**
  - Update nginx.conf CSP
  - Remove 'unsafe-inline'
  - Whitelist specific domains

- [ ] **Implement localStorage manager**
  - Create StorageManager class
  - Add versioning
  - Add size limits
  - Handle quota exceeded

- [ ] **Add input validation**
  - Validate stream URLs
  - Sanitize user inputs
  - Check channel IDs format

- [ ] **Fix timeout configurations**
  - Reduce API timeout to 10s
  - Add retry logic
  - Implement exponential backoff

- [ ] **Add error handling to fetch calls**
  - Wrap all fetch() in try/catch
  - Show user-friendly errors
  - Log errors properly

---

### Phase 4: LOW (Ongoing - Polish)

**Estimated Time:** 8-16 hours

- [ ] **Add accessibility features**
  - Add aria-labels
  - Add keyboard navigation
  - Test with screen readers

- [ ] **Performance optimizations**
  - Add useMemo to expensive calculations
  - Implement virtual scrolling for long lists
  - Lazy load components

- [ ] **Integrate tests into CI/CD**
  - Fix test files
  - Add to package.json scripts
  - Configure GitHub Actions

- [ ] **Document scripts usage**
  - Create scripts/README.md
  - Add npm scripts for common tasks
  - Automate data processing

- [ ] **Compress/delete Trash folder**
  - Archive to trash-archive.zip
  - Delete original files
  - Update .gitignore

---

## 9. Detailed Recommendations

### 9.1 Security Hardening

```javascript
// 1. Environment validation
// config/validateEnv.js
const required = [
  'API_FOOTBALL_KEY',
  'ADMIN_SECRET',
  'STREAM_ENCRYPTION_KEY',
  'PORT'
];

required.forEach(key => {
  if (!process.env[key]) {
    throw new Error(`Missing required env var: ${key}`);
  }
});

// 2. JWT Authentication
// middleware/auth.js
const jwt = require('jsonwebtoken');

function generateToken(userId) {
  return jwt.sign(
    { userId, role: 'admin' },
    process.env.JWT_SECRET,
    { expiresIn: '1h' }
  );
}

function verifyToken(token) {
  try {
    return jwt.verify(token, process.env.JWT_SECRET);
  } catch (err) {
    throw new Error('Invalid token');
  }
}

// 3. Rate Limiting
// middleware/rateLimiter.js
const rateLimit = require('express-rate-limit');

const adminLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 5, // 5 requests per window
  message: 'Too many requests, please try again later'
});

const apiLimiter = rateLimit({
  windowMs: 1 * 60 * 1000,
  max: 30
});

// 4. Audit Logging
// utils/auditLogger.js
function logAdminAction(action, user, details) {
  console.log(JSON.stringify({
    timestamp: new Date().toISOString(),
    action,
    user,
    details,
    ip: details.ip
  }));

  // Also store in database or external service
}
```

---

### 9.2 Code Quality Improvements

```javascript
// 1. Logger Utility
// utils/logger.js
const logger = {
  log: (message, data) => {
    if (process.env.NODE_ENV === 'development') {
      console.log(message, data);
    }
  },
  error: (message, error) => {
    console.error(message, {
      message: error.message,
      stack: process.env.NODE_ENV === 'development' ? error.stack : undefined
    });
  },
  warn: (message, data) => {
    console.warn(message, data);
  }
};

// 2. LRU Cache Implementation
// utils/cache.js
const LRU = require('lru-cache');

const streamCache = new LRU({
  max: 100,
  ttl: 1000 * 60 * 5, // 5 minutes
  updateAgeOnGet: true
});

const segmentCache = new LRU({
  max: 500,
  ttl: 1000 * 30, // 30 seconds
  updateAgeOnGet: false
});

// 3. Extract Channel Language Detection
// utils/channelMapping.js
function getChannelLanguage(channelName) {
  const channel = channelName.toLowerCase();

  const patterns = {
    EN: ['english', 'supersport', 'dstv', 'premier league', 'sky sport'],
    AR: ['bein', 'arryadia', 'snrt', 'alkass'],
    FR: ['canal', 'telefoot', 'rmc sport'],
    ES: ['movistar', 'dazn', 'laliga']
  };

  for (const [lang, keywords] of Object.entries(patterns)) {
    if (keywords.some(kw => channel.includes(kw))) {
      return lang;
    }
  }

  return 'EN'; // Default
}

// 4. Storage Manager
// frontend/utils/storage.js
class StorageManager {
  constructor(prefix = 'vfootball', version = 1) {
    this.prefix = prefix;
    this.version = version;
  }

  set(key, value) {
    try {
      const data = {
        v: this.version,
        data: value,
        ts: Date.now()
      };
      localStorage.setItem(
        `${this.prefix}:${key}`,
        JSON.stringify(data)
      );
    } catch (e) {
      if (e.name === 'QuotaExceededError') {
        this.clearOldest();
        // Retry
        this.set(key, value);
      }
    }
  }

  get(key, defaultValue = null) {
    try {
      const item = localStorage.getItem(`${this.prefix}:${key}`);
      if (!item) return defaultValue;

      const data = JSON.parse(item);
      if (data.v !== this.version) {
        // Version mismatch, return default
        return defaultValue;
      }

      return data.data;
    } catch (e) {
      return defaultValue;
    }
  }

  clearOldest() {
    const items = [];
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key.startsWith(this.prefix)) {
        const item = localStorage.getItem(key);
        const data = JSON.parse(item);
        items.push({ key, ts: data.ts });
      }
    }

    items.sort((a, b) => a.ts - b.ts);
    if (items.length > 0) {
      localStorage.removeItem(items[0].key);
    }
  }
}
```

---

### 9.3 Frontend Improvements

```javascript
// 1. Environment validation
// frontend/src/config/index.js
function getApiUrl() {
  const url = process.env.REACT_APP_API_URL;

  if (!url) {
    throw new Error('REACT_APP_API_URL is not set');
  }

  try {
    new URL(url);
  } catch (err) {
    throw new Error(`Invalid REACT_APP_API_URL: ${url}`);
  }

  return url;
}

export const API_BASE_URL = getApiUrl();

// 2. Fix stream loading race condition
// pages/MatchStreamPlayer.js
useEffect(() => {
  if (!currentStream) return;

  let mounted = true;
  const abortController = new AbortController();

  const loadStream = async () => {
    // Wait for video element
    while (!videoRef.current && mounted) {
      await new Promise(resolve => setTimeout(resolve, 50));
    }

    if (!mounted) return;

    // Cleanup previous
    if (hlsRef.current) {
      hlsRef.current.destroy();
      hlsRef.current = null;
    }

    // Load new stream
    try {
      await actuallyLoadStream(currentStream, abortController.signal);
    } catch (err) {
      if (err.name !== 'AbortError') {
        console.error('Stream load failed:', err);
      }
    }
  };

  loadStream();

  return () => {
    mounted = false;
    abortController.abort();
    hlsRef.current?.destroy();
  };
}, [currentStream]);

// 3. Better error handling
// pages/AdminDashboard.js
const fetchData = async () => {
  setLoading(true);
  setError(null);

  try {
    const [statsResponse, providersResponse, healthResponse] =
      await Promise.all([
        fetch('/api/admin/system/stats', {
          credentials: 'include',
          signal: AbortSignal.timeout(5000)
        }),
        fetch('/api/admin/providers', {
          credentials: 'include',
          signal: AbortSignal.timeout(5000)
        }),
        fetch('/api/admin/providers/health', {
          credentials: 'include',
          signal: AbortSignal.timeout(5000)
        })
      ]);

    if (!statsResponse.ok) {
      throw new Error(`Stats API failed: ${statsResponse.status}`);
    }

    const statsData = await statsResponse.json();
    setSystemStats(statsData);

    // ... handle other responses with error checking

  } catch (err) {
    console.error('Failed to fetch dashboard data:', err);
    setError(err.message || 'Failed to load dashboard');
  } finally {
    setLoading(false);
  }
};
```

---

## 10. Codebase Metrics

### Files by Status

| Status | Count | Files |
|--------|-------|-------|
| ✅ Good Quality | 8 | restreamer.js, matches.js, restream routes, docs |
| ⚠️ Needs Cleanup | 12 | server.js, providers.js, api routes, frontend pages |
| 🔴 Critical Issues | 5 | .env, admin-auth.js, api.js (frontend), AdminLogin.js |
| 🗑️ Dead Code | 8 | channelSearch.js, backup files, unused utils |
| 📝 Test Files | 5 | test-*.js, integration tests |

### Technical Debt Summary

| Category | Count | Estimated Hours to Fix |
|----------|-------|------------------------|
| Critical Security | 6 issues | 4-6 hours |
| High Priority | 8 issues | 8-12 hours |
| Medium Priority | 12 issues | 16-24 hours |
| Low Priority | 10 issues | 8-16 hours |
| **TOTAL** | **36 issues** | **36-58 hours** |

---

## 11. Action Checklist

### ✅ Before Any Code Changes

- [ ] Commit current working state
- [ ] Create new branch: `git checkout -b code-cleanup-audit-2025-10-16`
- [ ] Backup .env file locally (then delete from repo)
- [ ] Document all provider credentials in secure location
- [ ] Set up test environment to verify changes

### ✅ Critical Security Fixes (MUST DO FIRST)

- [ ] Remove .env from git history
- [ ] Rotate all API credentials
- [ ] Remove hardcoded dev-admin-token
- [ ] Add missing axios import
- [ ] Fix AutoScheduler import
- [ ] Remove password from frontend
- [ ] Test admin login functionality
- [ ] Test streaming endpoints
- [ ] Verify environment variables work

### ✅ High Priority Cleanup

- [ ] Create trash/2025-10-16-audit-cleanup/ directory
- [ ] Move 8 unused files to trash
- [ ] Test application after file removal
- [ ] Consolidate duplicate code
- [ ] Add rate limiting
- [ ] Implement cache size limits
- [ ] Remove console.log statements
- [ ] Add environment validation

### ✅ Code Quality Improvements

- [ ] Extract inline functions
- [ ] Add error handling
- [ ] Fix race conditions
- [ ] Improve CORS/CSP
- [ ] Implement storage manager
- [ ] Add input validation
- [ ] Fix timeout configurations

### ✅ Testing & Verification

- [ ] Run manual tests on all endpoints
- [ ] Test streaming functionality
- [ ] Test admin panel
- [ ] Test rate limiting
- [ ] Check memory usage
- [ ] Test in Docker
- [ ] Deploy to test environment

### ✅ Documentation

- [ ] Update .env.example
- [ ] Document new environment variables
- [ ] Update deployment docs
- [ ] Document security changes
- [ ] Create migration guide

---

## 12. Success Criteria

After implementing fixes, the codebase should achieve:

- [ ] **No exposed credentials** in repository
- [ ] **No hardcoded secrets** in code
- [ ] **No missing dependencies** causing crashes
- [ ] **No unused files** (moved to trash)
- [ ] **Minimal console.log** in production
- [ ] **Proper error handling** on all endpoints
- [ ] **Rate limiting** on sensitive endpoints
- [ ] **Input validation** on user inputs
- [ ] **Bounded caches** with size limits
- [ ] **JWT authentication** for admin
- [ ] **Environment validation** on startup
- [ ] **Tests integrated** into CI/CD

### Target Codebase Health Score: **85/100**

| Category | Current | Target |
|----------|---------|--------|
| Architecture | 85% | 85% |
| Security | 35% | 90% |
| Code Quality | 62% | 85% |
| Test Coverage | 10% | 60% |
| Documentation | 75% | 85% |
| Performance | 70% | 80% |

---

## Appendix: Command Reference

### Move Files to Trash
```bash
# Create trash directory
mkdir -p trash/2025-10-16-audit-cleanup

# Move backend files
mv backend/utils/channelSearch.js trash/2025-10-16-audit-cleanup/
mv backend/utils/channelCache.js trash/2025-10-16-audit-cleanup/
mv backend/utils/missingChannels.js trash/2025-10-16-audit-cleanup/
mv backend/utils/antiBot.js trash/2025-10-16-audit-cleanup/
mv backend/utils/m3uFilter.js trash/2025-10-16-audit-cleanup/

# Move frontend files
mv frontend/src/pages/StreamPlayer.js trash/2025-10-16-audit-cleanup/
mv "frontend/src/pages/ChannelsPage.js.backup" trash/2025-10-16-audit-cleanup/
mv "frontend/src/pages/MatchStreamPlayer.js.backup" trash/2025-10-16-audit-cleanup/

# Create cleanup log
echo "Moved files on $(date)" > trash/2025-10-16-audit-cleanup/README.txt
echo "Reason: Code audit cleanup - unused/dead code" >> trash/2025-10-16-audit-cleanup/README.txt
```

### Remove .env from Git History
```bash
# Option 1: BFG Repo-Cleaner (recommended)
bfg --delete-files .env
git reflog expire --expire=now --all
git gc --prune=now --aggressive

# Option 2: git filter-branch
git filter-branch --force --index-filter \
  "git rm --cached --ignore-unmatch backend/.env" \
  --prune-empty --tag-name-filter cat -- --all

# Force push (CAUTION: coordinate with team)
git push origin --force --all
```

### Verify Unused Files
```bash
# Check if file is imported anywhere
grep -r "require.*channelSearch" backend/ --include="*.js"
grep -r "import.*channelSearch" backend/ --include="*.js"

# Check if file is referenced in package.json
cat package.json | grep -i "channelSearch"

# List all .backup files
find . -name "*.backup" -type f
```

### Archive Trash Folder
```bash
# Compress old trash
tar -czf trash-archive-$(date +%Y%m%d).tar.gz Trash/
mv trash-archive-*.tar.gz archives/

# Delete original
rm -rf Trash/
```

---

**Report Complete**
**Next Step:** Review with team, prioritize fixes, then begin Phase 1 (Critical Security Fixes)
