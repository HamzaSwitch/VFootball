# 🚀 VFootball Multi-Frontend Deployment Guide

## 📐 Architecture Overview

VFootball is now a **complete multi-frontend architecture** with 4 separate applications:

```
┌─────────────────────────────────────────────────────────────┐
│                    VFOOTBALL ECOSYSTEM                       │
├─────────────────────────────────────────────────────────────┤
│                                                              │
│  ┌──────────────┐                    ┌──────────────┐       │
│  │   BACKEND    │◄───────────────────┤ BACKEND ADMIN│       │
│  │     API      │  Manage providers  │   FRONTEND   │       │
│  │              │  System settings   │              │       │
│  │ Port: 5001   │                    │ Port: 3002   │       │
│  └──────┬───────┘                    └──────────────┘       │
│         │                                                    │
│         │ Provides data/streams                             │
│         │                                                    │
│  ┌──────▼───────┐                    ┌──────────────┐       │
│  │    USER      │◄───────────────────┤ FRONTEND     │       │
│  │  FRONTEND    │  Manage UI/UX      │    ADMIN     │       │
│  │              │  Content settings  │              │       │
│  │ Port: 3000   │                    │ Port: 3000   │       │
│  └──────────────┘                    │ Route: /admin│       │
│                                       └──────────────┘       │
└─────────────────────────────────────────────────────────────┘
```

---

## 🌐 Application Ports & URLs

### Development
- **Backend API**: http://localhost:5001
- **Backend Admin**: http://localhost:3002
- **User Frontend**: http://localhost:3000
- **Frontend Admin**: http://localhost:3000/admin

### Production (Recommended)
- **Backend API**: https://api.vfootball.com
- **Backend Admin**: https://backend-admin.vfootball.com
- **User Frontend**: https://vfootball.com
- **Frontend Admin**: https://admin.vfootball.com (or vfootball.com/admin)

---

## 📦 Application 1: Backend API

### Directory
```
backend/
├── server.js              (Integrated with perfect backend)
├── .env                   (JWT secret, API keys, CORS)
├── package.json
├── middleware/
│   ├── corsConfig.js      (Dynamic CORS)
│   ├── apiKeyAuth.js      (API key validation)
│   ├── rateLimiter.js     (Rate limiting)
│   ├── adminAuth.js       (NEW JWT middleware)
│   └── errorHandler.js    (Global error handling)
├── routes/
│   ├── auth.js            (JWT authentication)
│   └── admin.js           (Admin endpoints)
├── services/
│   └── authService.js     (JWT token management)
└── utils/
    ├── ApiError.js
    ├── urlBuilder.js
    └── logger.js
```

### Environment Variables (.env)
```bash
# Core
NODE_ENV=production
PORT=5001
HOST=0.0.0.0

# Security
JWT_SECRET=1b6d6d5f51bda95b531688f345e7b64fe47734e3956606a4f953776cccbbc362a86cadc52c8c4f26748d0ec18d15721e0e1c68c0fd42a765cf2431586aa4fab0
ADMIN_SECRET=vfootball2025!

# API Keys (Generate unique ones for production)
WEB_API_KEY=vf_web_j5971s4gHhRcCC90VaWDILHxkRegYe4M
MOBILE_API_KEY=vf_mobile_QxJqVK5xgkOlWXeWHyxtLVyG9l8WaoHs
DESKTOP_API_KEY=vf_desktop_oJg0mxKvxHPjHTpjcJUgrgHMwQpQSgnX
TV_API_KEY=vf_tv_tXLTLGkehIiAyQviawcnvSYUCMgHJPSS

# CORS (Add ALL frontend URLs)
ALLOWED_ORIGINS=https://vfootball.com,https://admin.vfootball.com,https://backend-admin.vfootball.com

# IPTV Provider (when ready)
PROVIDER_USERNAME=your_provider_username
PROVIDER_PASSWORD=your_provider_password
PROVIDER_BASE_URL=http://your-provider.com

# External APIs
API_FOOTBALL_KEY=435135682e69cf529f07b92dd6f1588d
```

### Deployment Steps

#### Option A: VPS with PM2 (Recommended)
```bash
# 1. SSH to VPS
ssh root@72.61.164.172

# 2. Update backend files
cd /var/www/vfootball/backend
git pull  # or scp files

# 3. Update .env with production values
nano .env
# Update JWT_SECRET, API keys, ALLOWED_ORIGINS

# 4. Install dependencies
npm install

# 5. Start with PM2
pm2 stop vfootball-api
pm2 start server.js --name vfootball-api
pm2 save

# 6. Check logs
pm2 logs vfootball-api
```

#### Option B: Railway/Render
```bash
# 1. Add environment variables in dashboard
# 2. Connect GitHub repo
# 3. Set build command: npm install
# 4. Set start command: node server.js
# 5. Deploy
```

### Testing
```bash
# Health check
curl https://api.vfootball.com/api/health

# Test JWT login
curl -X POST https://api.vfootball.com/api/v1/auth/admin/login \
  -H "Content-Type: application/json" \
  -H "X-API-Key: vf_web_xxx" \
  -d '{"password":"vfootball2025!"}'

# Test matches endpoint
curl https://api.vfootball.com/api/matches \
  -H "X-API-Key: vf_web_xxx"
```

---

## 📦 Application 2: Backend Admin Frontend

### Directory
```
backend-admin/
├── package.json
├── .env
├── src/
│   ├── index.js
│   ├── App.js
│   ├── api/backendApi.js       (API client)
│   ├── contexts/AuthContext.js
│   ├── components/
│   │   ├── Login.js
│   │   ├── Dashboard.js
│   │   ├── ProviderManager.js
│   │   ├── SystemMonitor.js
│   │   └── EPGIndexer.js
│   └── styles/
└── public/
```

### Environment Variables (.env)
```bash
# Production
REACT_APP_BACKEND_URL=https://api.vfootball.com
REACT_APP_BACKEND_ADMIN_API_KEY=vf_web_production_key_here
PORT=3002
```

### Build & Deploy
```bash
# 1. Install dependencies
cd backend-admin
npm install

# 2. Build for production
npm run build

# 3. Deploy build/ directory
```

#### Option A: Vercel
```bash
# Install Vercel CLI
npm i -g vercel

# Deploy
cd backend-admin
vercel --prod

# Set environment variables in Vercel dashboard
# Add custom domain: backend-admin.vfootball.com
```

#### Option B: Nginx (VPS)
```bash
# 1. Build locally
npm run build

# 2. Copy to VPS
scp -r build/* root@72.61.164.172:/var/www/backend-admin/

# 3. Configure Nginx
sudo nano /etc/nginx/sites-available/backend-admin

# Add configuration:
server {
    listen 80;
    server_name backend-admin.vfootball.com;
    root /var/www/backend-admin;
    index index.html;

    location / {
        try_files $uri /index.html;
    }
}

# 4. Enable & reload
sudo ln -s /etc/nginx/sites-available/backend-admin /etc/nginx/sites-enabled/
sudo nginx -t
sudo systemctl reload nginx

# 5. Add SSL with Certbot
sudo certbot --nginx -d backend-admin.vfootball.com
```

### Access
- URL: https://backend-admin.vfootball.com
- Login: Use same admin password (vfootball2025!)

---

## 📦 Application 3: User Frontend

### Directory
```
frontend/
├── package.json
├── .env
├── src/
│   ├── App.js
│   ├── pages/
│   │   ├── HomePage.js
│   │   ├── MatchDetailPage.js
│   │   ├── ChannelsPage.js
│   │   └── AdminPage.js         (Frontend admin)
│   └── contexts/
│       └── AdminContext.js      (Updated with JWT)
└── public/
```

### Environment Variables (.env)
```bash
# Production
REACT_APP_API_URL=https://api.vfootball.com
REACT_APP_WEB_API_KEY=vf_web_production_key_here
PORT=3000
```

### Build & Deploy
```bash
# 1. Install dependencies
cd frontend
npm install

# 2. Update .env for production

# 3. Build
npm run build

# 4. Deploy (same as backend-admin)
# - Vercel: vercel --prod
# - Nginx: Copy to /var/www/vfootball-frontend
```

### Access
- URL: https://vfootball.com
- Admin Panel: https://vfootball.com/admin (or https://admin.vfootball.com)

---

## 🔐 Security Checklist

### Before Production
- [ ] Generate NEW JWT_SECRET (128+ characters)
- [ ] Generate NEW API keys for production
- [ ] Change ADMIN_SECRET from default
- [ ] Update ALLOWED_ORIGINS with production URLs only
- [ ] Never commit .env files
- [ ] Enable HTTPS for all applications
- [ ] Set NODE_ENV=production
- [ ] Review rate limiting settings
- [ ] Test CORS from all frontends
- [ ] Verify JWT expiration (24h default)

### Generate Production Keys
```bash
# JWT Secret (128 chars)
node backend/scripts/generateApiKeys.js

# Copy output to production .env files
```

---

## 🧪 Testing All Applications

### 1. Backend API
```bash
# Start backend
cd backend
npm start

# Test endpoints
curl http://localhost:5001/api/health
curl -X POST http://localhost:5001/api/v1/auth/admin/login \
  -H "X-API-Key: vf_web_xxx" \
  -d '{"password":"vfootball2025!"}'
```

### 2. Backend Admin
```bash
# Start backend admin (separate terminal)
cd backend-admin
npm start  # or npm run dev

# Visit http://localhost:3002
# Login with: vfootball2025!
# Test provider management, system stats
```

### 3. User Frontend
```bash
# Start user frontend (separate terminal)
cd frontend
npm start

# Visit http://localhost:3000
# Browse matches, channels
# Test admin at http://localhost:3000/admin
```

### 4. All Together
```bash
# Terminal 1: Backend
cd backend && npm start

# Terminal 2: Backend Admin
cd backend-admin && npm run dev

# Terminal 3: User Frontend
cd frontend && npm start

# Test cross-app communication:
# - Backend Admin → Backend API ✓
# - User Frontend → Backend API ✓
# - Frontend Admin → Backend API ✓
```

---

## 🔄 CI/CD Pipeline (Optional)

### GitHub Actions Example
```yaml
# .github/workflows/deploy.yml
name: Deploy VFootball

on:
  push:
    branches: [main]

jobs:
  deploy-backend:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v2
      - name: Deploy to VPS
        run: |
          scp -r backend/* ${{ secrets.VPS_USER }}@${{ secrets.VPS_HOST }}:/var/www/vfootball/backend
          ssh ${{ secrets.VPS_USER }}@${{ secrets.VPS_HOST }} "cd /var/www/vfootball/backend && npm install && pm2 restart vfootball-api"

  deploy-frontends:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v2
      - name: Deploy to Vercel
        run: |
          cd frontend && vercel --prod
          cd ../backend-admin && vercel --prod
```

---

## 📊 Monitoring

### Logs
```bash
# Backend API logs
pm2 logs vfootball-api

# Or check Winston logs
tail -f backend/logs/app-2025-10-31.log
tail -f backend/logs/error-2025-10-31.log
```

### Health Checks
- Backend: https://api.vfootball.com/api/health
- Uptime monitoring: UptimeRobot, Pingdom

---

## 🆘 Troubleshooting

### CORS Issues
```bash
# Check ALLOWED_ORIGINS in backend/.env
# Must include all frontend URLs:
ALLOWED_ORIGINS=https://vfootball.com,https://admin.vfootball.com,https://backend-admin.vfootball.com
```

### Authentication Fails
```bash
# Verify API key is set in frontend .env
# Verify JWT_SECRET matches in backend
# Check token in localStorage (browser DevTools)
```

### 404 Errors on Refresh
```bash
# For Nginx: Configure try_files
location / {
    try_files $uri /index.html;
}

# For Vercel: Add vercel.json
{
  "rewrites": [{ "source": "/(.*)", "destination": "/index.html" }]
}
```

---

## 📞 Support

**Issues?**
1. Check logs: `pm2 logs vfootball-api`
2. Verify environment variables
3. Test API endpoints directly with curl
4. Check CORS and API keys

**Ready to deploy!** 🎉
