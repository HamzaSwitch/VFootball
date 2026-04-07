# VFootball IPTV Platform

## 📺 What is VFootball?

**VFootball is a simple, reliable platform that shows today's football matches with available streaming channels.**

- **Shows today's matches** from major leagues and competitions
- **Lists available channels** for each match from IPTV providers
- **Streams channels** directly to users through a clean web interface
- **Updates automatically** every 12 seconds with live scores and match status

## 🎯 Core Purpose

**"Show today's matches with channels"** - That's it. Simple and effective.

## 🏗️ How It Works

1. **Fetches Today's Matches**: Gets football fixtures from live sports APIs
2. **Indexes IPTV Channels**: Connects to multiple IPTV providers securely
3. **Matches Channels to Games**: Links available channels to specific matches
4. **Serves Clean Interface**: React frontend displays matches and streaming options
5. **Updates Live**: Real-time score updates and match status changes

## 🚀 Quick Start

```bash
# Install dependencies
npm install

# Set up environment variables (see setup guide)
cp .env.example .env

# Start the server
npm start

# Visit http://localhost:5001
```

## 📁 Project Structure

```
VFootball/
├── docs/                    # Documentation
├── routes/                  # API endpoints (modular)
│   ├── api.js              # Core API (matches, channels, search)
│   ├── streaming.js        # Video streaming functionality
│   └── admin.js            # Admin panel endpoints
├── services/               # Business logic
│   ├── matches.js          # Football match data
│   ├── providers.js        # IPTV provider management
│   └── scheduler.js        # Background tasks
├── config/                 # Configuration
│   └── server.js           # Centralized settings
├── frontend/               # React web interface
├── middleware/             # Express middleware
└── server.js               # Main entry point (215 lines)
```

## 🔧 Key Features

### **Live Match Updates**
- Real-time scores and match status
- Updates every 12 seconds
- Automatic refresh of match data

### **IPTV Integration**
- Multiple provider support
- Secure credential management
- Automatic failover between providers
- Provider health monitoring

### **Smart Channel Matching**
- Advanced fuzzy matching for channel names
- Language detection (English, Arabic, French)
- Brand recognition (beIN Sports, Sky Sports, etc.)
- Quality prioritization (4K > HD > SD)

### **Streaming Infrastructure**
- HLS video streaming support
- Segment caching for performance
- M3U8 playlist processing
- Cross-origin support

## 🌐 API Endpoints

### **Core Endpoints**
- `GET /api/matches` - Today's football matches
- `GET /api/channels` - Available channels for today's matches
- `GET /api/search/:query` - Search for specific channels
- `GET /api/stream/:channel` - Stream a specific channel

### **Match-Specific**
- `GET /api/match/:id` - Get specific match details
- `GET /api/matches/:id/streams` - Get streams for a match

### **System**
- `GET /api/health` - Health check
- `GET /api/status` - Server status and statistics

### **Admin Panel** (Authentication Required)
- `POST /api/admin/login` - Admin authentication
- `GET /api/admin/providers` - Manage IPTV providers
- `GET /api/admin/system/stats` - System statistics

## 🔐 Security Features

- Encrypted IPTV credentials
- Admin authentication with JWT
- Stream URL encryption (hides provider credentials)
- CORS protection
- Rate limiting
- Security headers

## 🎮 Technology Stack

### **Backend**
- **Node.js** + **Express.js** - Server framework
- **Axios** - HTTP client for API calls
- **TypeScript** - Type safety (gradual migration)

### **Frontend**
- **React** - User interface
- **Modern JavaScript** - ES6+ features

### **Infrastructure**
- **Jest** - Testing framework
- **GitHub Actions** - CI/CD pipeline
- **Docker-ready** - Containerization support

### **External Services**
- **Football APIs** - Live match data
- **IPTV Providers** - Streaming sources

## 📊 Performance

- **Fast startup** - Optimized initialization
- **Efficient caching** - Smart cache management
- **Provider failover** - Automatic backup providers
- **Minimal footprint** - ~27MB memory usage
- **Real-time updates** - 12-second refresh cycle

## 🎯 Built for Simplicity

VFootball follows the principle: **"Do one thing and do it well"**

✅ **Shows today's matches**
✅ **Lists available channels**
✅ **Streams reliably**
✅ **Updates automatically**
✅ **Simple to use**

No unnecessary features, no bloat - just reliable football streaming.

## 📖 Complete Documentation Index

### 🚀 Deployment Documentation

Production deployment, server architecture, and hosting strategies:

- **[Deployment Strategy](./deployment/DEPLOYMENT_STRATEGY.md)** - Complete deployment architecture guide
  - Single server vs multi-server setup
  - Docker compose configuration
  - Resource expectations and scaling paths
  - Cost analysis and performance metrics

- **[Server Protection Guide](./deployment/SERVER_PROTECTION_GUIDE.md)** - IP hiding and security strategies
  - Cloudflare proxy setup (FREE, recommended)
  - Nginx reverse proxy configuration
  - VPN + proxy chain setup
  - Security best practices

- **[Hosting Options](./deployment/HOSTING_OPTIONS.md)** - VPS provider comparison
  - Standard VPS providers (Hostinger, Hetzner, DigitalOcean)
  - Offshore DMCA-ignored hosting (VpsBunker, UltaHost)
  - Legal considerations and recommendations
  - Cost-benefit analysis

- **[Restream Lifecycle](./deployment/RESTREAM_LIFECYCLE.md)** - FFmpeg restream management
  - One restream per channel strategy
  - Automatic cleanup triggers (inactivity, midnight, manual)
  - Channel ID generation and reuse logic
  - File structure and segment management

- **[Deployment Summary](./deployment/DEPLOYMENT_SUMMARY.md)** - Quick reference guide
  - Documentation index
  - Recommended setup paths
  - Action plan (week by week)
  - Performance metrics

### 🏗️ Architecture Documentation

System design and technical architecture:

- **[Backend Architecture](./architecture/BACKEND_ARCHITECTURE.md)** - Backend system design
  - Server.js structure (215 lines)
  - Modular route organization
  - Service layer design
  - Configuration management

- **[Stream Serving Architecture](./architecture/STREAM_SERVING_ARCHITECTURE.md)** - Video streaming infrastructure
  - HLS streaming implementation
  - M3U8 playlist processing
  - Segment caching strategy
  - Cross-origin support

- **[Channel Data Flow](./architecture/CHANNEL_DATA_FLOW.md)** - Data flow through the system
  - Provider → Backend → Frontend pipeline
  - Caching strategies
  - Match-channel linking logic
  - Real-time update flow

### 📡 API Documentation

API endpoints and integration guides:

- **[API Endpoints Analysis](./api/API_ENDPOINTS_ANALYSIS.md)** - Complete API reference
  - Core endpoints (matches, channels, search)
  - Match-specific endpoints
  - Streaming endpoints
  - Admin panel endpoints
  - Request/response examples

- **[API Performance Optimization](./api/API_PERFORMANCE_OPTIMIZATION.md)** - Performance tuning
  - Caching strategies
  - Rate limiting
  - Response time optimization
  - Load testing results

### 🎯 Feature Documentation

Feature-specific guides and implementations:

- **[Fuzzy Matching Implementation](./features/FUZZY_MATCHING_IMPLEMENTATION.md)** - Channel name matching
  - Advanced fuzzy matching algorithm
  - Language detection (English, Arabic, French)
  - Brand recognition logic
  - Quality prioritization

- **[Provider Failover Strategy](./features/PROVIDER_FAILOVER_STRATEGY.md)** - Provider redundancy
  - Automatic failover logic
  - Health monitoring
  - Provider rotation
  - Recovery strategies

- **[Live Score Updates](./features/LIVE_SCORE_UPDATES.md)** - Real-time match data
  - 12-second update cycle
  - WebSocket vs polling comparison
  - Frontend update mechanism
  - Efficient data synchronization

### 🛠️ Development Documentation

Development guides and refactoring documentation:

- **[Refactoring Plan](./development/REFACTORING_PLAN.md)** - Code improvement roadmap
  - Modularization strategy
  - Performance improvements
  - Code quality enhancements

- **[Testing Strategy](./development/TESTING_STRATEGY.md)** - Testing approach
  - Unit testing with Jest
  - Integration testing
  - End-to-end testing
  - CI/CD pipeline

- **[Code Organization](./development/CODE_ORGANIZATION.md)** - Project structure
  - Directory layout
  - File naming conventions
  - Module dependencies
  - Import/export patterns

- **[Configuration Management](./development/CONFIGURATION_MANAGEMENT.md)** - Config handling
  - Environment variables
  - Config file structure
  - Sensitive data management
  - Multi-environment support

- **[Error Handling Guide](./development/ERROR_HANDLING_GUIDE.md)** - Error management
  - Error types and categories
  - Logging strategies
  - User-facing error messages
  - Debugging techniques

### 📺 Provider Documentation

IPTV provider setup and management:

- **[IPTV Providers List](./providers/IPTV_PROVIDERS_LIST.md)** - Provider configuration
  - Provider credentials setup
  - API integration guide
  - Provider-specific quirks
  - Health monitoring setup

---

## 🎯 Quick Navigation

**New to VFootball?** Start here:
1. Read this README for overview
2. Check [Deployment Strategy](./deployment/DEPLOYMENT_STRATEGY.md) for hosting setup
3. Review [Server Protection Guide](./deployment/SERVER_PROTECTION_GUIDE.md) for security
4. Follow [Deployment Summary](./deployment/DEPLOYMENT_SUMMARY.md) for step-by-step action plan

**Want to deploy to production?**
1. Choose hosting from [Hosting Options](./deployment/HOSTING_OPTIONS.md)
2. Set up Cloudflare proxy with [Server Protection Guide](./deployment/SERVER_PROTECTION_GUIDE.md)
3. Deploy with Docker using [Deployment Strategy](./deployment/DEPLOYMENT_STRATEGY.md)
4. Monitor with [Restream Lifecycle](./deployment/RESTREAM_LIFECYCLE.md)

**Need to understand the code?**
1. Start with [Backend Architecture](./architecture/BACKEND_ARCHITECTURE.md)
2. Review [API Endpoints Analysis](./api/API_ENDPOINTS_ANALYSIS.md)
3. Check [Channel Data Flow](./architecture/CHANNEL_DATA_FLOW.md)

**Working on features?**
1. Read relevant feature docs in `features/`
2. Follow [Code Organization](./development/CODE_ORGANIZATION.md) patterns
3. Write tests per [Testing Strategy](./development/TESTING_STRATEGY.md)

---

**VFootball v2.0** - Professional, Simple, Reliable Football Streaming Platform

📚 **21 Documentation Files** | 6 Categories | Comprehensive Guides