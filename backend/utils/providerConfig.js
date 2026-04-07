/**
 * Dynamic IPTV Provider Configuration
 * Loads providers from JSON config file with auto-discovery support
 */

const fs = require('fs');
const path = require('path');

/**
 * Load IPTV providers from providers.json with auto-discovery
 * @returns {Array} Array of configured provider objects
 */
function loadProviders() {
  const configPath = path.join(__dirname, '../data/providers.json');
  const playlistDir = path.join(__dirname, '../data/Playlists');

  let config = { providers: [], autoDiscovery: true };

  // Load providers.json if it exists
  if (fs.existsSync(configPath)) {
    try {
      config = JSON.parse(fs.readFileSync(configPath, 'utf8'));
    } catch (error) {
      console.error('❌ Error loading providers.json:', error.message);
      console.log('⚠️  Using fallback provider discovery');
    }
  }

  const providers = [];
  const discoveredProviders = new Set();

  // Process configured providers
  for (const providerConfig of config.providers || []) {
    // Skip if disabled
    if (providerConfig.enabled === false) {
      console.log(`⏭️  Skipping disabled provider: ${providerConfig.id}`);
      continue;
    }

    // Check if playlist file exists
    const playlistPath = path.join(playlistDir, providerConfig.playlistFile || `${providerConfig.id}.m3u`);
    const hasPlaylist = fs.existsSync(playlistPath);

    // Check for environment credentials
    const envPrefix = providerConfig.envPrefix || providerConfig.id;
    const hasCredentials = process.env[`${envPrefix}_USERNAME`] && process.env[`${envPrefix}_PASSWORD`];

    // Only include if playlist exists OR credentials are provided
    if (hasPlaylist || hasCredentials || !providerConfig.requiresAuth) {
      providers.push({
        id: providerConfig.id,
        name: providerConfig.name,
        description: providerConfig.description,
        username: process.env[`${envPrefix}_USERNAME`],
        password: process.env[`${envPrefix}_PASSWORD`],
        baseUrl: process.env[`${envPrefix}_BASE_URL`] || providerConfig.baseUrl,
        enabled: true,
        priority: providerConfig.priority || 99,
        status: providerConfig.status || 'unknown',
        features: providerConfig.features || {},
        region: providerConfig.region || 'Global'
      });

      discoveredProviders.add(providerConfig.id);
    } else {
      console.log(`⚠️  Provider ${providerConfig.id}: No playlist file and no credentials`);
    }
  }

  // Auto-discovery: Find M3U files not in config
  if (config.autoDiscovery && fs.existsSync(playlistDir)) {
    const files = fs.readdirSync(playlistDir);

    for (const file of files) {
      if (!file.endsWith('.m3u')) continue;

      const providerId = file.replace('.m3u', '');

      // Skip if already configured (case-insensitive check)
      const alreadyConfigured = Array.from(discoveredProviders).some(
        id => id.toLowerCase() === providerId.toLowerCase()
      );

      if (alreadyConfigured) continue;

      console.log(`🔍 Auto-discovered provider: ${providerId}`);

      // Add with default settings
      providers.push({
        id: providerId,
        name: `${providerId} Provider`,
        description: 'Auto-discovered provider',
        username: process.env[`${providerId.toUpperCase()}_USERNAME`],
        password: process.env[`${providerId.toUpperCase()}_PASSWORD`],
        baseUrl: process.env[`${providerId.toUpperCase()}_BASE_URL`] || 'http://localhost',
        enabled: true,
        priority: 99, // Low priority for auto-discovered
        status: 'unknown',
        features: {},
        region: 'Unknown',
        autoDiscovered: true
      });
    }
  }

  // Sort by priority (lower = higher priority)
  providers.sort((a, b) => a.priority - b.priority);

  return providers;
}

/**
 * Get provider configuration by ID
 * @param {string} providerId - Provider ID
 * @returns {Object|null} Provider configuration
 */
function getProvider(providerId) {
  const providers = loadProviders();
  return providers.find(p => p.id === providerId) || null;
}

/**
 * Check if a provider is enabled
 * @param {string} providerId - Provider ID
 * @returns {boolean} True if enabled
 */
function isProviderEnabled(providerId) {
  const provider = getProvider(providerId);
  return provider ? provider.enabled : false;
}

/**
 * Reload providers configuration (useful after updating providers.json)
 */
function reloadProviders() {
  // Clear require cache for providers.json
  const configPath = path.join(__dirname, '../data/providers.json');
  delete require.cache[require.resolve(configPath)];
  return loadProviders();
}

module.exports = {
  loadProviders,
  getProvider,
  isProviderEnabled,
  reloadProviders
};
