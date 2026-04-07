# VFootball Backend API

Live football streaming API with HLS proxy, match data aggregation, and multi-provider IPTV integration.

## Features

- 🎯 **Live Match Data** - Real-time updates every 12 seconds from API-Football
- 📺 **Multi-Provider Streaming** - Aggregate streams from multiple IPTV providers
- 🔒 **Encrypted Stream URLs** - Protect provider credentials
- 🗂️ **Data Persistence** - Save enriched match data with channels and logos
- 🔄 **Auto-Failover** - Multiple provider support with automatic fallback
- 📊 **Channel Indexing** - Fast fuzzy search across 600+ sports channels
- 🎬 **HLS Proxy** - Bypass CORS and authentication issues
- ⚡ **Caching System** - Optimized performance with smart caching

## Tech Stack

- **Runtime:** Node.js 22+
- **Framework:** Express.js
- **Streaming:** HLS.js proxy with M3U8 parsing
- **Data Sources:** API-Football, LiveSoccerTV, IPTV providers
- **Security:** AES-256-CBC encryption for stream URLs

## Prerequisites

- Node.js 22+ and npm
- API-Football API key ([get one here](https://www.api-football.com/))
- At least one IPTV provider credentials

## Installation

```bash
# Install dependencies
npm install

# Copy environment template
cp .env.example .env

# Edit .env and add your credentials
nano .env
```

## Configuration

Edit `.env` with your credentials:

```env
# Required
API_FOOTBALL_KEY=your_key_here
XXIP9_USERNAME=your_username
XXIP9_PASSWORD=your_password

# Optional (add more providers)
BEST4U_USERNAME=your_username
BEST4U_PASSWORD=your_password

# Security (generate random keys)
ENCRYPTION_KEY=your_32_char_hex_key
ADMIN_TOKEN=your_admin_secret
```

## Usage

```bash
# Development
npm start

# Production
NODE_ENV=production npm start
```

Server runs on `http://localhost:5001`

## API Endpoints

### Matches

```
GET /api/matches              - Get today's matches
GET /api/matches?date=YYYY-MM-DD  - Get matches for specific date
GET /api/matches/:id/streams  - Get available streams for a match
```

### Channels

```
GET /api/channels             - Get all indexed channels
GET /api/channels/search?q=bein  - Search channels
```

### Streaming

```
GET /api/stream/:channelName  - Get HLS proxy stream
GET /api/hls-proxy            - HLS proxy endpoint
```

### Health

```
GET /api/health               - Server health check
GET /api/stats                - Provider statistics
```

## Architecture

```
User → Frontend → Backend API → IPTV Providers
                       ↓
                  API-Football
                       ↓
                  Data Storage
```

### Data Flow

1. **Match Collection**: Fetch from API-Football + LiveSoccerTV
2. **Provider Filtering**: Check which channels are available
3. **Data Enrichment**: Add logos, stream URLs, quality info
4. **Persistence**: Save to `data/matches/YYYY-MM-DD.json`
5. **12s Updates**: Live scores and status updates
6. **Stream Proxy**: HLS proxy with credential encryption

## Project Structure

```
backend/
├── server.js              # Main Express server
├── services/
│   ├── matches.js         # Match data service
│   ├── providers.js       # IPTV provider management
│   └── scheduler.js       # Channel indexing
├── utils/
│   ├── encryption.js      # Stream URL encryption
│   └── providerConfig.js  # Provider configuration
├── middleware/
│   └── admin-auth.js      # Admin authentication
└── data/
    ├── Playlists/         # M3U playlists (gitignored)
    ├── matches/           # Saved match data
    ├── index/             # Channel indexes
    └── manual-data/       # LiveSoccerTV HTML data
```

## Security

- **Never commit `.env`** - Contains IPTV credentials
- **Never commit `data/Playlists/`** - Contains provider M3U files
- **Use encryption** - Stream URLs are encrypted with AES-256-CBC
- **Private repo recommended** - Keep provider logic private

## Deployment

### Render.com (Recommended)

```yaml
# render.yaml
services:
  - type: web
    name: vfootball-api
    env: node
    buildCommand: npm install
    startCommand: npm start
    envVars:
      - key: NODE_ENV
        value: production
```

Add environment variables in Render dashboard.

### Docker

```dockerfile
FROM node:22-alpine
WORKDIR /app
COPY package*.json ./
RUN npm ci --production
COPY . .
EXPOSE 5001
CMD ["npm", "start"]
```

## Performance

- **Channel Indexing**: ~611 channels indexed in <2 seconds
- **Match Updates**: 12-second refresh interval
- **Stream Latency**: <500ms proxy overhead
- **Cache Hit Rate**: ~95% for match data

## Troubleshooting

**Port already in use:**
```bash
# Windows
netstat -ano | findstr :5001
taskkill /PID <PID> /F

# Linux/Mac
lsof -i :5001
kill -9 <PID>
```

**Provider connection failed:**
- Check credentials in `.env`
- Verify provider URLs are accessible
- Check M3U playlists exist in `data/Playlists/`

**No matches found:**
- Verify API_FOOTBALL_KEY is valid
- Check manual data in `data/manual-data/`
- Run initial indexing: `node scripts/index-providers.js`

## License

Private - All Rights Reserved

## Support

For issues and questions, contact: [your-email]

---

**⚠️ Important:** This is for personal/educational use. Respect copyright and broadcasting rights in your region.
