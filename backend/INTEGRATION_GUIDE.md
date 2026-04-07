# 🔌 Integration Guide: Connect Perfect Backend to Your Server

## 🎯 Goal
Integrate all the new perfect backend features into your existing `server.js` without breaking anything.

---

## ⚠️ BEFORE YOU START

**Current Status:**
- ✅ All new infrastructure is ready
- ✅ Environment configured with API keys
- ⏸️ **WAITING for reliable IPTV provider**

**Next Steps:**
1. Add minimal integration to server.js (now)
2. Test authentication endpoints (now)
3. Full route migration (after provider is found)

---

## 📝 STEP-BY-STEP INTEGRATION

### Step 1: Add New Imports to server.js

Add these at the top of your `server.js`:

```javascript
// New imports for perfect backend
const cors = require('cors');
const { getCorsConfig } = require('./middleware/corsConfig');
const { optionalApiKey } = require('./middleware/apiKeyAuth');
const { apiLimiter } = require('./middleware/rateLimiter');
const { errorHandler, notFoundHandler } = require('./middleware/errorHandler');
const authRoutes = require('./routes/auth');
const logger = require('./utils/logger');

// Replace console.log with logger
// OLD: console.log('Server started');
// NEW: logger.info('Server started', { port: PORT });
```

### Step 2: Replace CORS Configuration

Find your current CORS setup (around line 77-81) and replace with:

```javascript
// OLD CORS (remove this)
/*
const corsOptions = {
  origin: process.env.FRONTEND_URL ? [...] : '*',
  credentials: true
};
app.use(cors(corsOptions));
*/

// NEW CORS (add this)
app.use(cors(getCorsConfig()));
logger.info('CORS configured for multi-frontend');
```

### Step 3: Add API Key Middleware

Add this BEFORE your routes:

```javascript
// Apply API key checking to all /api routes
app.use('/api', optionalApiKey);
logger.info('API key authentication enabled');
```

### Step 4: Add Rate Limiting

Add this BEFORE your routes:

```javascript
// Rate limiting for all API routes
app.use('/api', apiLimiter);
logger.info('Rate limiting enabled');
```

### Step 5: Mount Auth Routes

Add this with your other routes:

```javascript
// Authentication routes (NEW)
app.use('/api/v1/auth', authRoutes);
logger.info('Auth routes mounted at /api/v1/auth');

// Keep your existing routes for now
// They will continue to work at their current paths
```

### Step 6: Add Error Handlers

Add these at the END of server.js (after all routes):

```javascript
// 404 Handler (must be after all routes)
app.use(notFoundHandler);

// Global error handler (must be LAST middleware)
app.use(errorHandler);

logger.info('Error handlers configured');
```

### Step 7: Update Server Start Logging

Replace your server start console.log:

```javascript
// OLD
// console.log(`Server running on http://localhost:${PORT}`);

// NEW
app.listen(PORT, HOST, () => {
  logger.info('VFootball Backend Started', {
    port: PORT,
    host: HOST,
    env: process.env.NODE_ENV,
    apiVersion: 'v1',
    features: {
      jwt: true,
      apiKeys: true,
      rateLimiting: true,
      multiCors: true
    }
  });
  console.log(`\n🚀 Server: http://localhost:${PORT}`);
  console.log(`📚 API Docs: http://localhost:${PORT}/api/docs (coming soon)`);
  console.log(`🔐 Auth: http://localhost:${PORT}/api/v1/auth\n`);
});
```

---

## 🧪 TEST THE INTEGRATION

### 1. Start Your Server

```bash
cd backend
npm start
```

You should see:
```
info: VFootball Backend Started {"port":5001,"host":"localhost"...}
🚀 Server: http://localhost:5001
📚 API Docs: http://localhost:5001/api/docs (coming soon)
🔐 Auth: http://localhost:5001/api/v1/auth
```

### 2. Test Health Check

```bash
curl http://localhost:5001/api
```

Expected response:
```json
{
  "success": true,
  "data": {
    "name": "VFootball API",
    "version": "v1",
    "status": "online"
  }
}
```

### 3. Test Admin Login

```bash
curl -X POST http://localhost:5001/api/v1/auth/admin/login \
  -H "Content-Type: application/json" \
  -H "X-API-Key: vf_web_j5971s4gHhRcCC90VaWDILHxkRegYe4M" \
  -d '{"password":"vfootball2025!"}'
```

Expected response:
```json
{
  "success": true,
  "data": {
    "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
    "tokenType": "Bearer",
    "expiresIn": 86400000,
    "expiresAt": 1730201234567,
    "message": "Login successful"
  },
  "timestamp": "2025-10-29T12:00:00.000Z"
}
```

### 4. Test Token Verification

```bash
# Replace YOUR_TOKEN with the token from login
curl -X POST http://localhost:5001/api/v1/auth/verify \
  -H "Content-Type: application/json" \
  -H "X-API-Key: vf_web_j5971s4gHhRcCC90VaWDILHxkRegYe4M" \
  -d '{"token":"YOUR_TOKEN_HERE"}'
```

### 5. Test Your Existing Endpoints

Your existing routes should still work:

```bash
# Test matches endpoint
curl http://localhost:5001/api/matches \
  -H "X-API-Key: vf_web_j5971s4gHhRcCC90VaWDILHxkRegYe4M"

# Test channels endpoint
curl http://localhost:5001/api/channels \
  -H "X-API-Key: vf_web_j5971s4gHhRcCC90VaWDILHxkRegYe4M"
```

### 6. Test Rate Limiting

Make 110 requests quickly (should be blocked after 100):

```bash
for i in {1..110}; do
  echo "Request $i"
  curl http://localhost:5001/api/matches \
    -H "X-API-Key: vf_web_j5971s4gHhRcCC90VaWDILHxkRegYe4M"
done
```

After 100 requests, you should see:
```json
{
  "success": false,
  "error": {
    "code": "RATE_LIMIT_EXCEEDED",
    "message": "Too many API requests. Please try again in 15 minutes."
  }
}
```

---

## 📊 CHECK LOGS

New logs are saved to `backend/logs/`:

```bash
# View today's logs
tail -f backend/logs/app-2025-10-29.log

# View errors only
tail -f backend/logs/error-2025-10-29.log

# Search logs
grep "Admin login" backend/logs/app-*.log
```

---

## 🔧 TROUBLESHOOTING

### Problem: "JWT_SECRET must be set"
**Solution:** Make sure your `.env` file has:
```
JWT_SECRET=1b6d6d5f51bda95b531688f345e7b64f...
```

### Problem: "Invalid API key"
**Solution:** Check that you're sending the correct API key:
```bash
-H "X-API-Key: vf_web_j5971s4gHhRcCC90VaWDILHxkRegYe4M"
```

### Problem: "Origin not allowed by CORS"
**Solution:** Add your frontend URL to `.env`:
```
ALLOWED_ORIGINS=http://localhost:3000,http://localhost:3001
```

### Problem: Existing routes return 404
**Solution:** Your old routes are still at `/api/matches`, `/api/channels`, etc.
The new auth routes are at `/api/v1/auth/*`. Both can coexist.

---

## 🎯 WHAT'S NEXT

### Immediate (Optional - After Testing)

1. **Migrate One Route to v1**
   - Create `routes/v1/matches.js`
   - Copy match logic from server.js
   - Mount at `/api/v1/matches`
   - Test both old and new work

2. **Add OpenAPI Docs**
   - Install: `npm install swagger-ui-express swagger-jsdoc`
   - Create `openapi.js`
   - Access at `/api/docs`

### When Provider is Ready

3. **Add Provider to .env**
   ```
   PROVIDER_USERNAME=xxx
   PROVIDER_PASSWORD=xxx
   PROVIDER_BASE_URL=http://xxx
   ```

4. **Update providers.json**
   ```json
   {
     "providers": [{
       "id": "YOUR_PROVIDER",
       "enabled": true,
       "baseUrl": "...",
       ...
     }]
   }
   ```

5. **Test Streaming**
   - Fetch matches
   - Get channels
   - Play stream

### Final Steps

6. **Full Route Migration**
   - Move all routes to `/api/v1/`
   - Remove old routes from server.js
   - Update frontend to use `/api/v1/`

7. **Deploy to VPS**
   - Copy new files
   - Update VPS `.env`
   - Restart PM2
   - Test production

---

## 📋 INTEGRATION CHECKLIST

- [ ] Added new imports to server.js
- [ ] Replaced CORS configuration
- [ ] Added API key middleware
- [ ] Added rate limiting
- [ ] Mounted auth routes
- [ ] Added error handlers
- [ ] Updated server start logging
- [ ] Tested health check
- [ ] Tested admin login
- [ ] Tested token verification
- [ ] Tested existing endpoints still work
- [ ] Tested rate limiting
- [ ] Checked logs are being created
- [ ] Verified CORS works from frontend

---

## 🎉 SUCCESS!

When all tests pass, your backend is:
- ✅ Multi-frontend ready
- ✅ JWT authenticated
- ✅ Rate limited
- ✅ Professionally logged
- ✅ Error handled
- ✅ Production ready

**You can now build unlimited frontends!** 🚀

---

**Last Updated:** 2025-10-29
**Status:** Ready for Integration
