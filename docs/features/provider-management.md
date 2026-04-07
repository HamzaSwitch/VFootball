# IPTV Provider Management

## Overview

The VFootball backend uses a dynamic provider system that allows you to add, remove, and configure IPTV providers **without editing code**. All provider configuration is centralized in `backend/data/providers.json`.

## Quick Start

### Adding a New Provider

1. **Place the M3U playlist file** in `backend/data/Playlists/`
   ```
   backend/data/Playlists/NewProvider.m3u
   ```

2. **Option A: Auto-Discovery (Easiest)**
   - That's it! The system will auto-discover the provider with default settings
   - Priority will be set to 99 (low priority)

3. **Option B: Manual Configuration (Recommended)**
   - Edit `backend/data/providers.json`
   - Add your provider:
   ```json
   {
     "id": "NewProvider",
     "name": "My New Provider",
     "description": "10,000 channels - Great quality",
     "enabled": true,
     "priority": 1,
     "requiresAuth": true,
     "baseUrl": "http://newprovider.com:8080",
     "envPrefix": "NEWPROVIDER",
     "playlistFile": "NewProvider.m3u",
     "features": {
       "sports": true,
       "movies": true,
       "live": true
     },
     "region": "Global",
     "status": "working"
   }
   ```

### Removing a Provider

**Option 1: Disable in config** (recommended)
```json
{
  "id": "OldProvider",
  "enabled": false,
  ...
}
```

**Option 2: Delete from config**
- Remove the provider entry from `providers.json`

**Option 3: Delete playlist file**
- Remove `backend/data/Playlists/OldProvider.m3u`

### Changing Provider Priority

Edit the `priority` field in `providers.json`:
```json
{
  "id": "XXIP9",
  "priority": 1,  // Lower = higher priority
  ...
}
```

Providers are tried in priority order when searching for channels.

## Configuration Reference

### Provider Fields

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `id` | string | ✅ Yes | Unique provider identifier (matches M3U filename) |
| `name` | string | ✅ Yes | Display name for the provider |
| `description` | string | No | Brief description (channel count, quality, etc.) |
| `enabled` | boolean | ✅ Yes | Enable/disable provider |
| `priority` | number | ✅ Yes | Priority order (1 = highest, 99 = lowest) |
| `requiresAuth` | boolean | No | Whether provider needs credentials |
| `baseUrl` | string | No | Provider API base URL |
| `envPrefix` | string | No | Environment variable prefix (defaults to `id`) |
| `playlistFile` | string | No | M3U filename (defaults to `{id}.m3u`) |
| `features` | object | No | Features: `{sports, movies, live}` |
| `region` | string | No | Geographic region |
| `status` | string | No | Status: `working`, `not_working`, `unknown` |
| `notes` | string | No | Additional notes |

### Environment Variables

For providers with `requiresAuth: true`, set these environment variables:

```bash
# Format: {envPrefix}_USERNAME and {envPrefix}_PASSWORD
XXIP9_USERNAME=your_username
XXIP9_PASSWORD=your_password
XXIP9_BASE_URL=http://xxip9.top:8080  # Optional override

BEST4U_USERNAME=your_username
BEST4U_PASSWORD=your_password
```

## Auto-Discovery

When `autoDiscovery: true` in the config (default), the system will:

1. Scan `backend/data/Playlists/` for `.m3u` files
2. Check if each file is already configured in `providers.json`
3. Auto-add unconfigured providers with:
   - Priority: 99 (low)
   - Status: unknown
   - Default features
   - `autoDiscovered: true` flag

**Example:**
```
Playlists/
├── XXIP9.m3u         ← Configured in providers.json (priority 2)
├── Best4U.m3u        ← Configured in providers.json (priority 3)
└── NewStream.m3u     ← Auto-discovered (priority 99)
```

### Disabling Auto-Discovery

Edit `providers.json`:
```json
{
  "autoDiscovery": false,
  "providers": [...]
}
```

## API Functions

### `loadProviders()`
Loads all enabled providers from config and auto-discovery.

```javascript
const { loadProviders } = require('./utils/providerConfig');
const providers = loadProviders();
// Returns: Array of provider objects sorted by priority
```

### `getProvider(providerId)`
Get a specific provider configuration.

```javascript
const { getProvider } = require('./utils/providerConfig');
const xxip9 = getProvider('XXIP9');
console.log(xxip9.name); // "XXIP9 Sports Provider"
```

### `isProviderEnabled(providerId)`
Check if a provider is enabled.

```javascript
const { isProviderEnabled } = require('./utils/providerConfig');
if (isProviderEnabled('LUNAR')) {
  // Provider is enabled
}
```

### `reloadProviders()`
Reload provider configuration (useful after updating `providers.json`).

```javascript
const { reloadProviders } = require('./utils/providerConfig');
const providers = reloadProviders();
```

## Examples

### Example 1: Add New Provider Manually

1. Download M3U playlist → save as `backend/data/Playlists/StreamHub.m3u`

2. Edit `backend/data/providers.json`:
```json
{
  "providers": [
    ...existing providers...,
    {
      "id": "StreamHub",
      "name": "StreamHub Provider",
      "description": "5,000 channels - European focus",
      "enabled": true,
      "priority": 2,
      "requiresAuth": true,
      "baseUrl": "http://streamhub.tv:8080",
      "envPrefix": "STREAMHUB",
      "playlistFile": "StreamHub.m3u",
      "features": {
        "sports": true,
        "movies": true,
        "live": true
      },
      "region": "Europe",
      "status": "working"
    }
  ]
}
```

3. Add credentials to `.env`:
```
STREAMHUB_USERNAME=myusername
STREAMHUB_PASSWORD=mypassword
```

4. Restart backend

### Example 2: Temporarily Disable Provider

Edit `providers.json`:
```json
{
  "id": "LUNAR",
  "enabled": false,  // ← Changed from true to false
  ...
}
```

Restart backend. LUNAR will not be loaded.

### Example 3: Change Provider Order

Before:
```json
{ "id": "XXIP9", "priority": 2 },
{ "id": "BEST4U", "priority": 3 }
```

After (swap priorities):
```json
{ "id": "XXIP9", "priority": 3 },
{ "id": "BEST4U", "priority": 2 }
```

Now BEST4U will be tried before XXIP9 when searching for channels.

## Troubleshooting

### Provider Not Loading

**Check logs for:**
- `⚠️ Provider {ID}: No playlist file and no credentials`
  - Solution: Add M3U file OR add credentials to .env

- `⏭️ Skipping disabled provider: {ID}`
  - Solution: Set `enabled: true` in providers.json

### Auto-Discovered Providers Have Low Priority

Manually add the provider to `providers.json` with your desired priority.

### Provider Shows Wrong Region/Status

Edit the provider entry in `providers.json` to update metadata.

## Best Practices

1. **Use priority wisely**
   - Priority 1-10: High-quality, reliable providers
   - Priority 11-50: Medium-quality providers
   - Priority 51-99: Backup/testing providers

2. **Document provider status**
   - Update `status` field: `working`, `not_working`, `unknown`
   - Add `notes` for important information

3. **Version control**
   - Commit `providers.json` to git
   - Do NOT commit M3U files or `.env` credentials

4. **Testing new providers**
   - Start with `enabled: false`
   - Set `priority: 99`
   - Test thoroughly before enabling

5. **Environment variables**
   - Keep credentials in `.env`
   - Never hardcode credentials in `providers.json`
