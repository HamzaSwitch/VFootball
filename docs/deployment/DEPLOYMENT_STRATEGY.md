# VFootball Deployment Strategy

## Executive Summary

**Recommendation:** Deploy VFootball on a **single server architecture** for initial launch and scale (10-20 concurrent streams). This approach balances simplicity, cost-effectiveness, and performance for your current needs.

---

## Table of Contents

1. [Architecture Decision](#architecture-decision)
2. [Single Server Setup (Recommended)](#single-server-setup-recommended)
3. [Performance Expectations](#performance-expectations)
4. [Cost Analysis](#cost-analysis)
5. [Scaling Path](#scaling-path)
6. [Technical Specifications](#technical-specifications)
7. [Deployment Options](#deployment-options)

---

## Architecture Decision

### Why Single Server? ✅

For **10-20 concurrent streams**, a single server is the optimal choice:

```
┌─────────────────────────────────────────────────────┐
│          VFootball Backend (Single Server)          │
│                                                     │
│  ┌──────────────────────────────────────────────┐  │
│  │          Node.js Express Server              │  │
│  │                (Port 5001)                   │  │
│  │                                              │  │
│  │  ┌────────────┐    ┌───────────────────┐    │  │
│  │  │  API Layer │    │  FFmpeg Restreamer│    │  │
│  │  │            │    │                   │    │  │
│  │  │ - Matches  │    │ - 10-20 streams   │    │  │
│  │  │ - Channels │    │ - HLS segments    │    │  │
│  │  │ - EPG Data │    │ - Auto-cleanup    │    │  │
│  │  │ - Auth     │    │ - Health monitor  │    │  │
│  │  └────────────┘    └───────────────────┘    │  │
│  │                                              │  │
│  │  Frontend: http://localhost:3000             │  │
│  │  Backend:  http://localhost:5001             │  │
│  │  Streams:  http://localhost:5001/api/restream│  │
│  └──────────────────────────────────────────────┘  │
│                                                     │
│  Resources:                                         │
│  - CPU: 2-4 cores                                   │
│  - RAM: 2-4 GB                                      │
│  - Storage: 20-50 GB                                │
│  - Bandwidth: 100 Mbps                              │
└─────────────────────────────────────────────────────┘
```

### Advantages

| Benefit | Explanation |
|---------|-------------|
| **Simplicity** | Single Docker container, one deployment pipeline |
| **Lower Cost** | One server = $10-40/month (vs $80+ for multiple servers) |
| **Easy Maintenance** | No inter-service communication, single codebase |
| **No Network Latency** | API and streaming in same process |
| **Faster Development** | No microservices complexity |
| **Perfect for Scale** | Handles 10-20 concurrent streams easily |

### When NOT to Use Single Server

Only separate when you experience:
- ✅ Consistently 30+ concurrent streams
- ✅ API response times > 500ms during streaming
- ✅ CPU usage consistently > 80%
- ✅ Budget allows $80+/month

---

## Single Server Setup (Recommended)

### Architecture Flow

```
[User Browser]
     │
     │ HTTPS
     ▼
[Cloudflare CDN]
     │
     │ Hidden IP
     ▼
[Domain: api.vfootball.com]
     │
     │ Port 443
     ▼
┌────────────────────────────────────┐
│    VFootball Server (VPS)          │
│                                    │
│  Docker Container:                 │
│  ┌──────────────────────────────┐ │
│  │ Node.js + FFmpeg             │ │
│  │                              │ │
│  │ Endpoints:                   │ │
│  │ - /api/matches               │ │
│  │ - /api/stream/:id/:channel   │ │
│  │ - /api/restream/*            │ │
│  │                              │ │
│  │ FFmpeg Processes (10-20):    │ │
│  │ - Provider → FFmpeg → HLS    │ │
│  │ - Unlimited client access    │ │
│  └──────────────────────────────┘ │
│                                    │
│  Data:                             │
│  - /data/restream-output/          │
│  - /data/index/ (EPG)              │
│  - /logs/                          │
└────────────────────────────────────┘
```

### Docker Deployment

**docker-compose.yml**

```yaml
version: '3.8'

services:
  vfootball-backend:
    image: vfootball/backend:latest
    container_name: vfootball-api
    restart: unless-stopped

    ports:
      - "5001:5001"

    environment:
      # Server
      - NODE_ENV=production
      - PORT=5001
      - HOST=0.0.0.0

      # API Keys
      - API_FOOTBALL_KEY=${API_FOOTBALL_KEY}
      - SPORTMONKS_API_TOKEN=${SPORTMONKS_API_TOKEN}

      # IPTV Providers
      - XXIP9_USERNAME=${XXIP9_USERNAME}
      - XXIP9_PASSWORD=${XXIP9_PASSWORD}
      - XXIP9_BASE_URL=${XXIP9_BASE_URL}

      # FFmpeg Restreaming
      - FFMPEG_MAX_CONCURRENT=20
      - FFMPEG_SEGMENT_DURATION=4
      - FFMPEG_PLAYLIST_SIZE=5
      - FFMPEG_OUTPUT_DIR=/app/data/restream-output
      - RESTREAM_CLEANUP_INTERVAL=300000
      - RESTREAM_INACTIVE_TIMEOUT=120000

      # CORS
      - CORS_ORIGIN=https://vfootball.com
      - FRONTEND_URL=https://vfootball.com

    volumes:
      # Persistent data
      - vfootball-data:/app/data
      - vfootball-logs:/app/logs

    networks:
      - vfootball-network

    healthcheck:
      test: ["CMD", "curl", "-f", "http://localhost:5001/api/health"]
      interval: 30s
      timeout: 10s
      retries: 3
      start_period: 40s

    # Resource limits
    deploy:
      resources:
        limits:
          cpus: '2.0'
          memory: 4G
        reservations:
          cpus: '1.0'
          memory: 2G

volumes:
  vfootball-data:
    driver: local
  vfootball-logs:
    driver: local

networks:
  vfootball-network:
    driver: bridge
```

### Dockerfile

```dockerfile
FROM node:18-alpine

# Install FFmpeg
RUN apk add --no-cache ffmpeg

# Create app directory
WORKDIR /app

# Install dependencies
COPY backend/package*.json ./
RUN npm ci --only=production

# Copy application
COPY backend/ .

# Create data directories
RUN mkdir -p data/index data/Playlists data/restream-output logs && \
    chown -R node:node /app

# Use non-root user
USER node

# Expose port
EXPOSE 5001

# Health check
HEALTHCHECK --interval=30s --timeout=10s --start-period=40s --retries=3 \
  CMD node -e "require('http').get('http://localhost:5001/api/health', (r) => {process.exit(r.statusCode === 200 ? 0 : 1)})"

# Start application
CMD ["node", "server.js"]
```

---

## Performance Expectations

### Resource Usage (Single Server)

| Component | Idle | 10 Streams | 20 Streams |
|-----------|------|------------|------------|
| **CPU** | 5-10% | 15-25% | 25-40% |
| **RAM** | 300 MB | 1-1.5 GB | 1.5-2.5 GB |
| **Disk** | 100 MB | 150 MB | 200 MB |
| **Network (Download)** | 0 | 50-100 Mbps | 100-200 Mbps |
| **Network (Upload)** | 0 | Varies by clients | Varies by clients |

### Performance Benchmarks

**FFmpeg Codec Copy (per stream):**
- CPU Usage: 1-2%
- Memory: 50-100 MB
- Startup Time: 2-5 seconds
- Segment Generation: 4 seconds

**API Response Times:**
```
GET /api/matches           → 100-300ms
GET /api/stream/:id/:ch    → 150-400ms (starts restream)
GET /api/restream/:id/playlist.m3u8 → 10-50ms (cached)
GET /api/restream/:id/segment/*.ts  → 5-20ms (disk read)
```

**Concurrent Capacity:**
```
Light Load:    5-10 concurrent streams   → CPU: 10-20%
Normal Load:   10-15 concurrent streams  → CPU: 20-30%
Peak Load:     15-20 concurrent streams  → CPU: 30-40%
Max Capacity:  20-25 concurrent streams  → CPU: 40-50%
```

### Network Requirements

**Bandwidth Per Stream:**
- HD Quality (720p): 3-5 Mbps
- Full HD (1080p): 5-8 Mbps

**Total Bandwidth (20 streams):**
- Download from IPTV: 20 streams × 5 Mbps = **100 Mbps**
- Upload to clients: Varies (100-500 Mbps depending on viewers per stream)

**Recommended VPS Specs:**
- Bandwidth: 1 Gbps (1000 Mbps) unmetered or 10 TB/month
- If limited bandwidth: Calculate 100 Mbps × 24h × 30d = ~32 TB/month

---

## Cost Analysis

### Option 1: Single Server (Recommended)

| Provider | Plan | Specs | Monthly Cost |
|----------|------|-------|--------------|
| **Hostinger VPS** | VPS 2 | 2 vCPU, 4 GB RAM, 100 GB SSD | $12-20 |
| **DigitalOcean** | Droplet | 2 vCPU, 4 GB RAM, 80 GB SSD | $24 |
| **Vultr** | Cloud Compute | 2 vCPU, 4 GB RAM, 80 GB SSD | $24 |
| **Hetzner** | CX31 | 2 vCPU, 8 GB RAM, 80 GB SSD | €11 (~$12) |
| **Contabo** | VPS M | 4 vCPU, 8 GB RAM, 200 GB SSD | $8 |

**Additional Costs:**
- Domain: $10-15/year
- SSL Certificate: FREE (Let's Encrypt)
- Cloudflare CDN: FREE (Pro: $20/month optional)

**Total Monthly: $10-30**

---

### Option 2: Separated Servers (Future)

| Component | Provider | Specs | Monthly Cost |
|-----------|----------|-------|--------------|
| **API Server** | DigitalOcean | 1 vCPU, 2 GB RAM | $12 |
| **Streaming Server** | Vultr | 2 vCPU, 4 GB RAM | $24 |
| **Total** | | | **$36-40** |

**When to use:** 30+ concurrent streams, API performance issues

---

### Option 3: Microservices + CDN (Enterprise)

| Component | Monthly Cost |
|-----------|--------------|
| API Server (AWS) | $30 |
| Streaming Cluster (2 servers) | $50 |
| CDN (BunnyCDN/Cloudflare) | $50-100 |
| Database (Managed) | $15 |
| Load Balancer | $20 |
| **Total** | **$165-215** |

**When to use:** 100+ concurrent streams, international users

---

## Scaling Path

### Phase 1: Launch (NOW) - Single Server
**Duration:** 0-6 months
**Concurrent Streams:** 5-20
**Monthly Cost:** $10-30

```
Action Items:
✅ Deploy single Docker container
✅ Configure Cloudflare proxy (hide IP)
✅ Set up domain with SSL
✅ Enable monitoring (CPU, RAM, bandwidth)
✅ Test with 5-10 concurrent streams
```

**Triggers to Move to Phase 2:**
- Consistently hitting 20+ concurrent streams
- API response times > 500ms during peak
- CPU usage > 70% regularly
- User growth rate > 50 new users/month

---

### Phase 2: Separate Streaming (LATER) - Two Servers
**Duration:** 6-18 months
**Concurrent Streams:** 20-50
**Monthly Cost:** $40-80

```
Architecture:
┌────────────────┐      ┌────────────────┐
│  API Server    │◄────►│ Streaming Server│
│  (Lightweight) │      │   (FFmpeg)      │
└────────────────┘      └────────────────┘
```

**Migration Steps:**
1. Deploy second VPS for streaming
2. Split codebase into two projects
3. Update API to call streaming server
4. Test with 10 streams on streaming server
5. Migrate traffic gradually (10% → 50% → 100%)
6. Decommission old single server

**Benefits:**
- Independent scaling
- Better resource isolation
- Higher concurrent capacity (50 streams)

---

### Phase 3: Add CDN (GROWTH) - Multi-Region
**Duration:** 18+ months
**Concurrent Streams:** 50-200
**Monthly Cost:** $100-200

```
Architecture:
[Cloudflare CDN]
       ↓
[API Gateway] → [API Server]
       ↓
[Streaming Cluster] → [FFmpeg Workers]
```

**When to Add:**
- International users (latency > 200ms)
- 50+ concurrent streams
- Need 99.9% uptime
- Budget allows $100+/month

---

## Technical Specifications

### Recommended VPS Specifications

**Minimum (10 streams):**
- CPU: 2 cores
- RAM: 2 GB
- Storage: 20 GB SSD
- Bandwidth: 100 Mbps or 5 TB/month
- **Monthly: $10-15**

**Recommended (20 streams):**
- CPU: 2-4 cores
- RAM: 4 GB
- Storage: 50 GB SSD
- Bandwidth: 1 Gbps unmetered or 10 TB/month
- **Monthly: $20-30**

**Optimal (20 streams + room for growth):**
- CPU: 4 cores
- RAM: 8 GB
- Storage: 80 GB SSD
- Bandwidth: 1 Gbps unmetered
- **Monthly: $30-50**

### Operating System

**Recommended:** Ubuntu 22.04 LTS or Debian 12

**Why:**
- Long-term support (5 years)
- Docker compatibility
- FFmpeg availability
- Large community
- Security updates

### Software Stack

```
Ubuntu 22.04 LTS
├── Docker 24.x
│   └── Node.js 18 Alpine
│       ├── Express.js 4.x
│       ├── FFmpeg 6.x
│       └── fluent-ffmpeg 2.1.3
├── Nginx (optional reverse proxy)
└── Monitoring (optional)
    ├── PM2 (process manager)
    ├── htop (resource monitor)
    └── netdata (real-time dashboard)
```

---

## Deployment Options

### Option A: Docker Compose (Recommended)

**Pros:**
- ✅ Easy to deploy
- ✅ Reproducible builds
- ✅ Easy rollback
- ✅ Environment isolation
- ✅ One-command deployment

**Deployment:**
```bash
# On VPS
git clone https://github.com/yourusername/vfootball.git
cd vfootball
cp .env.example .env
# Edit .env with your credentials
docker-compose up -d
```

**Updates:**
```bash
git pull
docker-compose down
docker-compose up -d --build
```

---

### Option B: PM2 Process Manager

**Pros:**
- ✅ No Docker overhead
- ✅ Better resource usage
- ✅ Built-in monitoring
- ✅ Auto-restart on crash

**Deployment:**
```bash
# Install dependencies
sudo apt update
sudo apt install ffmpeg nodejs npm
npm install -g pm2

# Deploy app
cd backend
npm install
pm2 start server.js --name vfootball
pm2 save
pm2 startup
```

---

### Option C: Managed Container Platform

**Providers:**
- Railway.app
- Render.com
- Fly.io
- Google Cloud Run

**Pros:**
- ✅ Zero DevOps
- ✅ Auto-scaling
- ✅ CI/CD included

**Cons:**
- ⚠️ Higher cost ($20-100/month)
- ⚠️ Less control
- ⚠️ May have streaming restrictions

---

## Monitoring & Maintenance

### Essential Monitoring

**1. Server Resources:**
```bash
# CPU & Memory
htop

# Disk usage
df -h

# Network
iftop
```

**2. Application Health:**
```bash
# FFmpeg processes
ps aux | grep ffmpeg

# Restream status
curl http://localhost:5001/api/restream/list

# Metrics
curl http://localhost:5001/api/restream/metrics
```

**3. Logs:**
```bash
# Application logs
docker-compose logs -f --tail=100

# Or PM2
pm2 logs vfootball --lines 100
```

### Automated Monitoring Setup

**Install Netdata (Optional but Recommended):**
```bash
# One-line install
bash <(curl -Ss https://my-netdata.io/kickstart.sh)

# Access at: http://your-server-ip:19999
```

**Features:**
- Real-time CPU, RAM, disk, network graphs
- FFmpeg process monitoring
- Alerts on high resource usage
- Web dashboard

---

## Backup Strategy

### What to Backup

1. **Environment Variables** (.env file)
2. **EPG Channel Index** (data/index/)
3. **Application Code** (Git repository)
4. **Configuration Files** (docker-compose.yml, Dockerfile)

**Don't backup:**
- Restream output (auto-regenerated)
- Logs (if too large)
- node_modules (rebuild from package.json)

### Backup Commands

```bash
# Manual backup
tar -czf vfootball-backup-$(date +%Y%m%d).tar.gz \
  .env \
  data/index/ \
  docker-compose.yml

# Upload to cloud (optional)
# scp backup.tar.gz user@backup-server:/backups/
```

### Automated Daily Backup

```bash
# Create backup script
cat > /root/backup-vfootball.sh << 'EOF'
#!/bin/bash
cd /root/vfootball
tar -czf /backups/vfootball-$(date +%Y%m%d).tar.gz .env data/index/
# Keep only last 7 days
find /backups/ -name "vfootball-*.tar.gz" -mtime +7 -delete
EOF

chmod +x /root/backup-vfootball.sh

# Add to crontab (daily at 2 AM)
crontab -e
# Add line:
0 2 * * * /root/backup-vfootball.sh
```

---

## Performance Optimization

### 1. Enable SSD Storage
Ensure VPS uses SSD for faster segment writes/reads

### 2. Optimize FFmpeg
Already optimized in config:
- Codec copy (no transcoding)
- 4-second segments
- Auto-delete old segments

### 3. Use HTTP/2
```nginx
# In Nginx config
listen 443 ssl http2;
```

### 4. Enable Gzip Compression
```nginx
gzip on;
gzip_types application/vnd.apple.mpegurl;
```

### 5. Increase File Descriptors
```bash
# For many concurrent connections
ulimit -n 65536
```

---

## Security Checklist

- ✅ Firewall configured (only ports 80, 443, 22 open)
- ✅ SSH key authentication (disable password login)
- ✅ Regular security updates (`apt update && apt upgrade`)
- ✅ Cloudflare proxy enabled (hide server IP)
- ✅ Environment variables secured (not in git)
- ✅ Docker containers run as non-root user
- ✅ Rate limiting on API endpoints
- ✅ CORS properly configured
- ✅ Strong admin passwords

---

## Troubleshooting

### Issue: High CPU Usage

**Diagnosis:**
```bash
top
# Check FFmpeg processes
```

**Solutions:**
1. Verify codec copy is enabled (should be 1-2% CPU per stream)
2. Check for stuck FFmpeg processes: `ps aux | grep ffmpeg`
3. Restart stuck restreams: `curl -X POST http://localhost:5001/api/restream/cleanup`

---

### Issue: Out of Memory

**Diagnosis:**
```bash
free -m
```

**Solutions:**
1. Increase VPS RAM
2. Lower FFMPEG_MAX_CONCURRENT in .env
3. Enable swap memory (temporary):
```bash
sudo fallocate -l 2G /swapfile
sudo chmod 600 /swapfile
sudo mkswap /swapfile
sudo swapon /swapfile
```

---

### Issue: Restream Not Starting

**Diagnosis:**
```bash
docker-compose logs -f
curl http://localhost:5001/api/restream/metrics
```

**Solutions:**
1. Check FFmpeg is installed: `ffmpeg -version`
2. Verify IPTV provider credentials in .env
3. Check source URL is accessible
4. Review logs for specific error

---

## Conclusion

**Recommended Setup for VFootball:**

1. ✅ **Single Server Architecture** (NOW)
   - Deploy on Hostinger VPS 2 or Hetzner CX31
   - Use Docker Compose for easy deployment
   - Enable Cloudflare proxy for IP protection
   - Cost: $10-30/month
   - Capacity: 10-20 concurrent streams

2. ✅ **Monitor Performance** (ONGOING)
   - Install netdata for real-time monitoring
   - Watch CPU, RAM, bandwidth usage
   - Track concurrent stream count

3. ✅ **Scale When Needed** (FUTURE)
   - Separate servers at 30+ concurrent
   - Add CDN at 50+ concurrent
   - Budget increases accordingly

**This strategy balances:**
- ✅ Cost-effectiveness
- ✅ Simplicity
- ✅ Performance
- ✅ Room for growth

Start with single server, measure performance, scale when metrics demand it. Don't over-engineer early!

---

**Next Steps:** See [SERVER_PROTECTION_GUIDE.md](SERVER_PROTECTION_GUIDE.md) for IP hiding strategies and [HOSTING_OPTIONS.md](HOSTING_OPTIONS.md) for provider comparison.
