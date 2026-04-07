# Server Protection & IP Hiding Guide

## Overview

This guide covers **how to hide your backend server IP address** to protect it from being discovered, blocked, or taken down. Essential for IPTV restreaming services.

---

## Table of Contents

1. [Why Hide Your Server IP?](#why-hide-your-server-ip)
2. [Method 1: Cloudflare Proxy (Recommended)](#method-1-cloudflare-proxy-recommended)
3. [Method 2: Reverse Proxy with Nginx](#method-2-reverse-proxy-with-nginx)
4. [Method 3: VPN + Proxy Chain](#method-3-vpn--proxy-chain)
5. [Security Best Practices](#security-best-practices)
6. [Testing IP Protection](#testing-ip-protection)
7. [Troubleshooting](#troubleshooting)

---

## Why Hide Your Server IP?

### Risks of Exposed IP

| Risk | Impact | Solution |
|------|--------|----------|
| **DDoS Attacks** | Server overwhelmed, downtime | Hide IP behind CDN |
| **Direct Blocking** | ISP/Hosts block your IP | Use proxy/CDN |
| **Port Scanning** | Attackers find vulnerabilities | Firewall + Hidden IP |
| **DMCA Takedowns** | Hosting provider shuts down server | Offshore hosting + Proxy |
| **Provider Blocking** | IPTV providers block your IP | Rotate IPs, use residential proxies |

### What Hiding IP Achieves

✅ **Anonymity**: No one can find your real server location
✅ **DDoS Protection**: CDN absorbs attacks
✅ **Bypass Blocking**: Even if front IP is blocked, backend stays safe
✅ **Legal Protection**: Harder to trace to you
✅ **Uptime**: Server stays online even if proxy is attacked

---

## Method 1: Cloudflare Proxy (Recommended)

**Best For:** Beginners, budget-conscious, good DDoS protection
**Cost:** FREE (or $20/month for Pro)
**Difficulty:** ⭐ Easy
**Effectiveness:** ⭐⭐⭐⭐ (4/5)

### How It Works

```
[User Browser]
      ↓
[Cloudflare CDN] ← Shows Cloudflare IP (not yours!)
      ↓
[Your Domain: api.vfootball.com]
      ↓
[Your Server: Hidden IP ✅]
```

Cloudflare acts as a reverse proxy, hiding your real server IP behind their network.

---

### Step-by-Step Setup

#### Step 1: Sign Up for Cloudflare

1. Go to [https://cloudflare.com](https://cloudflare.com)
2. Create free account
3. Add your domain (e.g., `vfootball.com`)

#### Step 2: Point Domain to Cloudflare

Cloudflare will give you nameservers:
```
ns1.cloudflare.com
ns2.cloudflare.com
```

Go to your domain registrar (GoDaddy, Namecheap, etc.) and update nameservers.

#### Step 3: Add DNS Records (PROXIED)

In Cloudflare dashboard → DNS:

```
Type    Name    Content             Proxy Status    TTL
────────────────────────────────────────────────────────
A       @       YOUR_SERVER_IP      🟠 Proxied      Auto
A       api     YOUR_SERVER_IP      🟠 Proxied      Auto
CNAME   www     vfootball.com       🟠 Proxied      Auto
```

**CRITICAL:** Ensure "Proxy status" is 🟠 **Proxied** (orange cloud), NOT ☁️ DNS only (gray cloud)!

- 🟠 **Proxied** = IP hidden through Cloudflare ✅
- ☁️ **DNS only** = Your real IP exposed ❌

#### Step 4: Configure SSL/TLS

Go to SSL/TLS → Overview:
- Select: **Full (strict)** or **Full**

This encrypts traffic between:
- Browser ↔ Cloudflare (HTTPS)
- Cloudflare ↔ Your Server (HTTPS)

#### Step 5: Update Your Server

**A. Update Backend URL in .env:**
```env
# Before
CORS_ORIGIN=http://localhost:3000

# After
CORS_ORIGIN=https://vfootball.com
FRONTEND_URL=https://vfootball.com
```

**B. Configure Nginx (if using):**
```nginx
server {
    listen 80;
    server_name api.vfootball.com;

    # Trust Cloudflare IPs only
    set_real_ip_from 103.21.244.0/22;
    set_real_ip_from 103.22.200.0/22;
    set_real_ip_from 103.31.4.0/22;
    # ... (add all Cloudflare IPs from their docs)
    real_ip_header CF-Connecting-IP;

    location / {
        proxy_pass http://localhost:5001;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header CF-Connecting-IP $http_cf_connecting_ip;
    }
}
```

#### Step 6: Rotate Server IP (Important!)

**Why?** Your old IP may be cached or leaked from before Cloudflare setup.

**How:**
1. Contact your VPS provider (Hostinger, DigitalOcean, etc.)
2. Request new IP address
3. Update DNS records in Cloudflare with new IP
4. Old IP is now useless to attackers ✅

**Alternative (If can't rotate):**
- Deploy to new VPS with fresh IP
- Migrate data
- Decommission old server

---

### Advanced Cloudflare Settings

#### Enable Bot Protection

Go to **Security → Bots**:
- Enable "Bot Fight Mode" (FREE)
- Blocks known bad bots

#### Rate Limiting

Go to **Security → WAF → Rate Limiting Rules**:

```
Rule: Protect API endpoints
If: (http.request.uri.path contains "/api/")
Then: Rate limit
    - 100 requests per minute
    - Block for 10 minutes
```

#### DDoS Protection

Cloudflare automatically protects against DDoS attacks (included in FREE plan).

Go to **Security → DDoS** to see attack logs.

---

### Cloudflare Limitations for IPTV

⚠️ **Important Limitations:**

1. **Port Restrictions**
   Cloudflare proxy only works on specific ports:
   - HTTP: 80, 8080, 8880, 2052, 2082, 2086, 2095
   - HTTPS: 443, 2053, 2083, 2087, 2096, 8443

   **Solution:** Use port 443 (HTTPS) for your backend API.

2. **Video Streaming Policy**
   Cloudflare's TOS states:
   > "Use of the Service for serving video or a disproportionate percentage of pictures, audio files, or other non-HTML content is prohibited."

   **What this means:**
   - ❌ Don't serve video files directly through Cloudflare (e.g., `/api/segment/*.ts`)
   - ✅ DO serve API endpoints (e.g., `/api/matches`, `/api/stream`)
   - ✅ DO serve HLS playlists (`.m3u8` files - text, not video)

   **Workaround:**
   ```
   ┌─────────────────────────────────────┐
   │ Architecture for Cloudflare         │
   └─────────────────────────────────────┘

   API Endpoints → Through Cloudflare ✅
   /api/matches
   /api/stream/:id
   /api/restream/:id/playlist.m3u8

   Video Segments → Direct to Server ⚠️
   /api/restream/:id/segment/*.ts
   (Use separate subdomain without Cloudflare proxy)
   ```

   **Setup:**
   ```
   DNS Records:
   A    api      YOUR_IP    🟠 Proxied      (API endpoints)
   A    stream   YOUR_IP    ☁️ DNS only     (Video segments)
   ```

   **Backend URLs:**
   - API: `https://api.vfootball.com` (proxied)
   - Segments: `https://stream.vfootball.com` (direct)

3. **Bandwidth Limits**
   - FREE plan: Unlimited bandwidth (for allowed content)
   - Pro plan ($20/month): Same, but better performance

---

## Method 2: Reverse Proxy with Nginx

**Best For:** Full control, custom setup, multiple backends
**Cost:** $12-24/month (additional VPS for proxy)
**Difficulty:** ⭐⭐⭐ Advanced
**Effectiveness:** ⭐⭐⭐⭐⭐ (5/5)

### Architecture

```
┌─────────────────────────────────────────────┐
│         Two-Server Architecture             │
└─────────────────────────────────────────────┘

[User Browser]
      ↓
[Domain: vfootball.com]
      ↓
┌────────────────────┐
│  Proxy Server      │  ← Public IP (exposed)
│  (Nginx)           │     Location: USA/Europe
│  Port 80/443       │     Cost: $6-12/month
│                    │     Purpose: Face the world
└──────────┬─────────┘
           │ Private Network / VPN
           ↓
┌────────────────────┐
│  Backend Server    │  ← Hidden IP ✅
│  (Node.js+FFmpeg)  │     Location: Offshore/DMCA-ignored
│  Port 5001         │     Cost: $20-40/month
│  ONLY accessible   │     Purpose: Do the actual work
│  through proxy     │
└────────────────────┘
```

### Benefits

✅ **Complete IP Isolation**: Backend IP never exposed
✅ **Flexible**: Can add more backends easily
✅ **No CDN Restrictions**: Works with video segments
✅ **Custom Configuration**: Full control over proxy rules
✅ **Load Balancing**: Can distribute traffic across multiple backends

---

### Step-by-Step Setup

#### Step 1: Set Up Proxy Server

**Get cheap VPS for proxy:**
- Contabo: $4/month (1 CPU, 4GB RAM)
- Hetzner: €5/month
- Vultr: $6/month

**Install Nginx:**
```bash
# On Proxy Server
sudo apt update
sudo apt install nginx certbot python3-certbot-nginx
```

#### Step 2: Configure Firewall on Backend

**CRITICAL:** Backend must ONLY accept connections from proxy!

```bash
# On Backend Server
sudo ufw default deny incoming
sudo ufw default allow outgoing

# Allow SSH (your IP only)
sudo ufw allow from YOUR_HOME_IP to any port 22

# Allow ONLY proxy server IP
sudo ufw allow from PROXY_SERVER_IP to any port 5001

# Enable firewall
sudo ufw enable
```

#### Step 3: Set Up Private Network (Optional but Recommended)

**Using WireGuard VPN:**

**On Backend Server:**
```bash
# Install WireGuard
sudo apt install wireguard

# Generate keys
wg genkey | tee privatekey | wg pubkey > publickey

# Configure /etc/wireguard/wg0.conf
[Interface]
Address = 10.0.0.1/24
PrivateKey = BACKEND_PRIVATE_KEY
ListenPort = 51820

[Peer]
PublicKey = PROXY_PUBLIC_KEY
AllowedIPs = 10.0.0.2/32
```

**On Proxy Server:**
```bash
# Install WireGuard
sudo apt install wireguard

# Configure /etc/wireguard/wg0.conf
[Interface]
Address = 10.0.0.2/24
PrivateKey = PROXY_PRIVATE_KEY

[Peer]
PublicKey = BACKEND_PUBLIC_KEY
Endpoint = BACKEND_IP:51820
AllowedIPs = 10.0.0.1/32
PersistentKeepalive = 25
```

**Start WireGuard on both:**
```bash
sudo wg-quick up wg0
sudo systemctl enable wg-quick@wg0
```

Now proxy can reach backend via `10.0.0.1` instead of public IP!

#### Step 4: Configure Nginx Reverse Proxy

**/etc/nginx/sites-available/vfootball**

```nginx
# Upstream backend (via VPN)
upstream vfootball_backend {
    server 10.0.0.1:5001;  # Private IP through VPN
    # Or use public IP if no VPN: server BACKEND_IP:5001;
}

# HTTP → HTTPS redirect
server {
    listen 80;
    server_name vfootball.com www.vfootball.com api.vfootball.com;

    location / {
        return 301 https://$host$request_uri;
    }
}

# HTTPS server
server {
    listen 443 ssl http2;
    server_name vfootball.com www.vfootball.com api.vfootball.com;

    # SSL certificates (Let's Encrypt)
    ssl_certificate /etc/letsencrypt/live/vfootball.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/vfootball.com/privkey.pem;

    # SSL optimization
    ssl_protocols TLSv1.2 TLSv1.3;
    ssl_ciphers HIGH:!aNULL:!MD5;
    ssl_prefer_server_ciphers on;

    # Security headers
    add_header X-Frame-Options "SAMEORIGIN" always;
    add_header X-Content-Type-Options "nosniff" always;
    add_header X-XSS-Protection "1; mode=block" always;

    # Proxy settings
    location / {
        proxy_pass http://vfootball_backend;

        # Headers
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;

        # WebSocket support (if needed)
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";

        # Timeouts
        proxy_connect_timeout 60s;
        proxy_send_timeout 60s;
        proxy_read_timeout 60s;
    }

    # HLS streaming optimization
    location ~ ^/api/restream/.+\.(m3u8|ts)$ {
        proxy_pass http://vfootball_backend;

        # No buffering for streaming
        proxy_buffering off;
        proxy_cache off;

        # Headers for streaming
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;

        # Disable timeouts for streaming
        proxy_read_timeout 3600s;
        proxy_send_timeout 3600s;

        # CORS for video
        add_header Access-Control-Allow-Origin *;
        add_header Access-Control-Allow-Methods "GET, HEAD, OPTIONS";
    }

    # Logs
    access_log /var/log/nginx/vfootball_access.log;
    error_log /var/log/nginx/vfootball_error.log;
}
```

#### Step 5: Get SSL Certificate

```bash
# On Proxy Server
sudo certbot --nginx -d vfootball.com -d www.vfootball.com -d api.vfootball.com

# Test renewal
sudo certbot renew --dry-run
```

#### Step 6: Enable and Test

```bash
# Enable site
sudo ln -s /etc/nginx/sites-available/vfootball /etc/nginx/sites-enabled/

# Test configuration
sudo nginx -t

# Reload Nginx
sudo systemctl reload nginx

# Test from your browser
curl -I https://vfootball.com
```

---

### Load Balancing (Optional)

If you have multiple backend servers:

```nginx
upstream vfootball_backend {
    least_conn;  # Route to server with fewest connections

    server 10.0.0.1:5001 weight=1;
    server 10.0.0.2:5001 weight=1;
    server 10.0.0.3:5001 weight=1 backup;  # Only used if others fail
}
```

---

## Method 3: VPN + Proxy Chain

**Best For:** Maximum anonymity, offshore hosting
**Cost:** $20-50/month (VPN + proxies)
**Difficulty:** ⭐⭐⭐⭐ Expert
**Effectiveness:** ⭐⭐⭐⭐⭐ (5/5)

### Architecture

```
[User] → [Cloudflare] → [Residential Proxy] → [VPN] → [Offshore VPS]
                            (rotating IP)      (tunnel) (hidden backend)
```

### Components

1. **Residential Proxy Service**
   - Bright Data, Oxylabs, Smartproxy
   - Rotating residential IPs
   - $300-500/month (expensive!)

2. **VPN Provider**
   - Mullvad VPN, IVPN (privacy-focused)
   - $5-10/month
   - No-logs policy

3. **Offshore VPS**
   - DMCA-ignored hosting
   - Netherlands, Russia, Panama
   - $20-40/month

### Setup

**1. Connect Backend to VPN:**
```bash
# On Backend Server
# Install OpenVPN
sudo apt install openvpn

# Download VPN config from provider
# Start VPN
sudo openvpn --config vpn-config.ovpn --daemon

# Verify IP changed
curl ifconfig.me
```

**2. Route Traffic Through Proxy:**
```javascript
// In your backend when calling IPTV providers
const axios = require('axios');
const HttpsProxyAgent = require('https-proxy-agent');

const proxy = 'http://username:password@residential-proxy.com:8080';
const agent = new HttpsProxyAgent(proxy);

const response = await axios.get(iptvProviderUrl, {
  httpsAgent: agent
});
```

**Cost:** High ($300+/month)
**Use Case:** Only if absolutely necessary for maximum anonymity

---

## Security Best Practices

### 1. Firewall Configuration

**Allow ONLY necessary ports:**
```bash
# Reset firewall
sudo ufw --force reset

# Default deny
sudo ufw default deny incoming
sudo ufw default allow outgoing

# SSH (your IP only)
sudo ufw allow from YOUR_IP to any port 22

# HTTP/HTTPS (if using Nginx directly)
sudo ufw allow 80/tcp
sudo ufw allow 443/tcp

# Or allow only Cloudflare IPs
# (see Cloudflare IP list: https://www.cloudflare.com/ips/)

# Enable
sudo ufw enable
```

### 2. Disable SSH Password Login

```bash
# Edit SSH config
sudo nano /etc/ssh/sshd_config

# Change these lines:
PasswordAuthentication no
PermitRootLogin no
PubkeyAuthentication yes

# Restart SSH
sudo systemctl restart sshd
```

### 3. Fail2Ban (Brute Force Protection)

```bash
# Install
sudo apt install fail2ban

# Configure
sudo cp /etc/fail2ban/jail.conf /etc/fail2ban/jail.local
sudo nano /etc/fail2ban/jail.local

# Enable for SSH
[sshd]
enabled = true
port = 22
maxretry = 3
bantime = 3600

# Start
sudo systemctl enable fail2ban
sudo systemctl start fail2ban
```

### 4. Hide Nginx/Server Version

```nginx
# In /etc/nginx/nginx.conf
http {
    server_tokens off;
}
```

### 5. Rate Limiting

```nginx
# In /etc/nginx/nginx.conf
http {
    limit_req_zone $binary_remote_addr zone=api:10m rate=10r/s;
}

# In server block
location /api/ {
    limit_req zone=api burst=20 nodelay;
}
```

### 6. Disable Direct IP Access

```nginx
# Force domain usage only
server {
    listen 80 default_server;
    listen 443 ssl default_server;
    server_name _;
    return 444;  # Close connection
}
```

### 7. Monitor Access Logs

```bash
# Watch for suspicious activity
sudo tail -f /var/log/nginx/access.log | grep -v "200\|304"

# Check for failed attempts
sudo grep "failed" /var/log/auth.log
```

---

## Testing IP Protection

### Test 1: DNS Leak Test

**Without protection:**
```bash
dig vfootball.com +short
# Shows: YOUR_SERVER_IP ❌
```

**With Cloudflare:**
```bash
dig vfootball.com +short
# Shows: 104.26.x.x (Cloudflare IP) ✅
```

### Test 2: HTTP Headers

```bash
curl -I https://vfootball.com
```

**Look for leaks:**
- ❌ `Server: VFootball/1.0` (reveals your app)
- ❌ `X-Powered-By: Express` (reveals tech stack)
- ✅ `Server: cloudflare` (good!)
- ✅ No identifying headers

### Test 3: Traceroute

```bash
traceroute vfootball.com
```

**Expected:**
```
1. Your ISP
2-5. Internet hops
6. Cloudflare network ✅
7. *** (hidden) ✅
```

Should NOT see your server IP in the path!

### Test 4: Port Scan

```bash
# From external machine
nmap -p- vfootball.com
```

**Expected results:**
```
80/tcp   open  http
443/tcp  open  https
```

Should NOT see port 5001 or other internal ports!

### Test 5: Historical DNS Records

Check DNS history sites:
- https://securitytrails.com
- https://dnshistory.org

Search for your domain. Old DNS records may reveal your previous IP!

**Solution:** If old IP is found, rotate to new IP.

---

## Troubleshooting

### Issue: Real IP Still Exposed

**Causes:**
1. DNS record not proxied (gray cloud ☁️ instead of orange 🟠)
2. Old DNS records cached
3. Accessing server directly by IP
4. Email server revealing IP

**Solutions:**
1. Ensure ALL DNS records are proxied (orange cloud)
2. Wait 24-48 hours for DNS propagation
3. Rotate server IP
4. Use separate mail server or Cloudflare Email Routing

---

### Issue: Cloudflare Blocking Video Segments

**Error:** `Error 1020: Access Denied`

**Cause:** Cloudflare detects video traffic

**Solution:**
Use separate subdomain for video:
```
api.vfootball.com  → 🟠 Proxied (API endpoints)
stream.vfootball.com → ☁️ DNS only (video segments)
```

---

### Issue: Cannot Connect After Firewall Setup

**Cause:** Blocked yourself!

**Solution:**
1. Access via VPS console (not SSH)
2. Check firewall rules: `sudo ufw status`
3. Temporarily disable: `sudo ufw disable`
4. Fix rules, re-enable

---

## Comparison Matrix

| Method | Cost | Difficulty | Effectiveness | DDoS Protection | Video Support |
|--------|------|------------|---------------|-----------------|---------------|
| **Cloudflare** | Free-$20 | ⭐ Easy | ⭐⭐⭐⭐ | ✅ Excellent | ⚠️ Limited |
| **Nginx Reverse Proxy** | $10-25 | ⭐⭐⭐ | ⭐⭐⭐⭐⭐ | ⚠️ Manual | ✅ Full |
| **VPN + Proxy Chain** | $300+ | ⭐⭐⭐⭐ | ⭐⭐⭐⭐⭐ | ⚠️ Depends | ✅ Full |

---

## Recommended Setup for VFootball

### Phase 1: Initial Launch

```
[Cloudflare Proxy] → [Hostinger VPS]
```

- Cost: FREE (Cloudflare) + $12-20 (VPS)
- Provides basic IP hiding
- DDoS protection included
- Easy to set up

**Limitations:**
- Video segments should use separate subdomain
- Not ideal for heavy streaming

---

### Phase 2: Growth (When Needed)

```
[Cloudflare] → [Nginx Proxy VPS] → [Backend VPS (Hidden)]
```

- Cost: $20 (proxy) + $30 (backend) = $50/month
- Full video streaming support
- Complete IP isolation
- Custom configuration

---

### Phase 3: Maximum Protection (If Required)

```
[Cloudflare] → [Proxy] → [VPN] → [Offshore DMCA-Ignored VPS]
```

- Cost: $100-300/month
- Maximum anonymity
- DMCA-ignored hosting
- Multiple layers of protection

---

## Conclusion

**For VFootball, I recommend:**

1. **Start with Cloudflare Proxy** (FREE)
   - Easy setup
   - Good protection
   - DDoS included

2. **Add Nginx Reverse Proxy** (when you need video streaming)
   - Complete IP isolation
   - Full control
   - $50/month total

3. **Consider Offshore Hosting** (only if facing legal issues)
   - DMCA-ignored
   - Maximum protection
   - Higher cost

**Next Steps:**
1. Set up Cloudflare (30 minutes)
2. Test IP hiding (use tools above)
3. Monitor for any IP leaks
4. Upgrade to reverse proxy when needed

---

**Related Documents:**
- [DEPLOYMENT_STRATEGY.md](DEPLOYMENT_STRATEGY.md) - Server architecture
- [HOSTING_OPTIONS.md](HOSTING_OPTIONS.md) - Provider comparison
