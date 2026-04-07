// Unit tests for providers service

// Mock the iptv-checker module to avoid ES module issues
jest.mock('iptv-checker', () => ({
  check: jest.fn().mockResolvedValue({ ok: true, metadata: {} })
}));

const SimpleProviders = require('../../services/providers');

describe('Providers Service', () => {
  let providers;

  beforeEach(() => {
    providers = new SimpleProviders();
  });

  afterEach(() => {
    if (providers && providers.clearCache) {
      providers.clearCache();
    }
  });

  describe('Initialization', () => {
    test('should initialize providers service', () => {
      expect(providers).toBeDefined();
      expect(providers.providers).toBeDefined();
      expect(Array.isArray(providers.providers)).toBe(true);
    });

    test('should have cache initialized', () => {
      expect(providers.cache).toBeDefined();
      expect(providers.cache instanceof Map).toBe(true);
    });

    test('should have provider health tracking', () => {
      expect(providers.providerHealth).toBeDefined();
      expect(providers.providerHealth instanceof Map).toBe(true);
    });
  });

  describe('Language Extraction', () => {
    test('should extract language from channel name', () => {
      expect(providers.extractLanguageFromName('EN: Sky Sports 1')).toBe('EN');
      expect(providers.extractLanguageFromName('FR: Canal+ Sport')).toBe('FR');
      expect(providers.extractLanguageFromName('AR: beIN Sports 1')).toBe('AR');
      expect(providers.extractLanguageFromName('Random Channel')).toBe('OTHER');
    });

    test('should handle null or undefined channel names', () => {
      expect(providers.extractLanguageFromName(null)).toBe('OTHER');
      expect(providers.extractLanguageFromName(undefined)).toBe('OTHER');
      expect(providers.extractLanguageFromName('')).toBe('OTHER');
    });

    test('should detect language from indicators', () => {
      expect(providers.extractLanguageFromName('Sky Sports UK')).toBe('EN');
      expect(providers.extractLanguageFromName('Canal+ France')).toBe('FR');
      expect(providers.extractLanguageFromName('beIN Sports MENA')).toBe('AR');
    });
  });

  describe('Channel Numbers Extraction', () => {
    test('should extract channel numbers correctly', () => {
      expect(providers.extractChannelNumbers('beIN Sports 1')).toEqual([1]);
      expect(providers.extractChannelNumbers('Sky Sports 4 HD')).toEqual([4]);
      expect(providers.extractChannelNumbers('ESPN 2')).toEqual([2]);
      expect(providers.extractChannelNumbers('Channel 17')).toEqual([17]);
    });

    test('should handle channels without numbers', () => {
      expect(providers.extractChannelNumbers('ESPN')).toEqual([]);
      expect(providers.extractChannelNumbers('Sky Sports Main Event')).toEqual([]);
    });

    test('should handle multiple numbers', () => {
      const numbers = providers.extractChannelNumbers('Sport 1 vs Sport 2');
      expect(numbers).toContain(1);
      expect(numbers).toContain(2);
    });

    test('should filter out years and large numbers', () => {
      expect(providers.extractChannelNumbers('Euro 2024')).not.toContain(2024);
      expect(providers.extractChannelNumbers('Channel 99')).not.toContain(99);
    });
  });

  describe('Brand Extraction', () => {
    test('should extract channel brand correctly', () => {
      expect(providers.extractChannelBrand('beIN Sports 1')).toBe('BEIN');
      expect(providers.extractChannelBrand('Sky Sports F1')).toBe('SKY SPORTS');
      expect(providers.extractChannelBrand('ESPN 2')).toBe('ESPN');
      expect(providers.extractChannelBrand('SuperSport 4')).toBe('SUPERSPORT');
    });

    test('should handle unknown brands', () => {
      expect(providers.extractChannelBrand('Random Channel')).toBe(null);
      expect(providers.extractChannelBrand('Local TV')).toBe(null);
    });
  });

  describe('Provider Health Tracking', () => {
    test('should track provider health as healthy', () => {
      const health = providers.trackProviderHealth('TestProvider', true);
      expect(health.isHealthy).toBe(true);
      expect(health.consecutiveFailures).toBe(0);
      expect(health.lastSuccess).toBeDefined();
    });

    test('should track provider health as unhealthy', () => {
      const health = providers.trackProviderHealth('TestProvider', false, 'Connection error');
      expect(health.isHealthy).toBe(false);
      expect(health.errorDetails).toBe('Connection error');
      expect(health.consecutiveFailures).toBeGreaterThan(0);
    });

    test('should increment consecutive failures', () => {
      providers.trackProviderHealth('TestProvider', false, 'Error 1');
      const health2 = providers.trackProviderHealth('TestProvider', false, 'Error 2');
      expect(health2.consecutiveFailures).toBe(2);
    });

    test('should reset consecutive failures on success', () => {
      providers.trackProviderHealth('TestProvider', false, 'Error');
      providers.trackProviderHealth('TestProvider', false, 'Error');
      const health = providers.trackProviderHealth('TestProvider', true);
      expect(health.consecutiveFailures).toBe(0);
      expect(health.isHealthy).toBe(true);
    });
  });

  describe('Provider Health Retrieval', () => {
    test('should get provider health status', () => {
      providers.trackProviderHealth('TestProvider', true);
      const health = providers.getProviderHealth('TestProvider');
      expect(health).toBeDefined();
      expect(health.isHealthy).toBe(true);
    });

    test('should return default health for unknown provider', () => {
      const health = providers.getProviderHealth('UnknownProvider');
      expect(health).toBeDefined();
      expect(health.isHealthy).toBe(true); // Default to healthy
      expect(health.consecutiveFailures).toBe(0);
    });

    test('should get all provider health statuses', () => {
      providers.trackProviderHealth('Provider1', true);
      providers.trackProviderHealth('Provider2', false, 'Error');

      const allHealth = providers.getAllProviderHealth();
      expect(allHealth).toBeDefined();
      expect(Object.keys(allHealth).length).toBeGreaterThanOrEqual(0);
    });
  });

  describe('Provider Exclusion Logic', () => {
    test('should exclude provider with too many failures', () => {
      // Simulate 3 consecutive failures
      providers.trackProviderHealth('FailingProvider', false);
      providers.trackProviderHealth('FailingProvider', false);
      providers.trackProviderHealth('FailingProvider', false);

      expect(providers.shouldExcludeProvider('FailingProvider')).toBe(true);
    });

    test('should not exclude healthy provider', () => {
      providers.trackProviderHealth('HealthyProvider', true);
      expect(providers.shouldExcludeProvider('HealthyProvider')).toBe(false);
    });

    test('should exclude recently failed provider', () => {
      providers.trackProviderHealth('RecentFailProvider', false);
      expect(providers.shouldExcludeProvider('RecentFailProvider')).toBe(true);
    });
  });

  describe('Cache Management', () => {
    test('should clear cache', () => {
      providers.cache.set('test-key', { data: 'test' });
      expect(providers.cache.size).toBeGreaterThan(0);

      providers.clearCache();
      expect(providers.cache.size).toBe(0);
    });

    test('should get stats', () => {
      const stats = providers.getStats();
      expect(stats).toBeDefined();
      expect(stats.providers).toBeDefined();
      expect(stats.cacheSize).toBeDefined();
      expect(stats.enabledProviders).toBeDefined();
    });
  });

  describe('Fuzzy Matching', () => {
    test('should validate input parameters', () => {
      expect(providers.fuzzyMatch(null, 'test')).toBe(false);
      expect(providers.fuzzyMatch('test', null)).toBe(false);
      expect(providers.fuzzyMatch(123, 'test')).toBe(false);
      expect(providers.fuzzyMatch('test', {})).toBe(false);
    });

    test('should match similar channel names', () => {
      expect(providers.fuzzyMatch('beIN Sports 1', 'bein sports 1')).toBe(true);
      expect(providers.fuzzyMatch('Sky Sports F1', 'sky sports f1')).toBe(true);
    });

    test('should not match different channel numbers', () => {
      expect(providers.fuzzyMatch('beIN Sports 1', 'beIN Sports 4')).toBe(false);
      expect(providers.fuzzyMatch('ESPN 1', 'ESPN 2')).toBe(false);
    });
  });

  describe('Channel Language Defaults', () => {
    test('should get language defaults for known channels', () => {
      const beinDefaults = providers.getChannelLanguageDefaults('BEIN');
      expect(beinDefaults).toContain('AR');

      const skyDefaults = providers.getChannelLanguageDefaults('SKY SPORTS');
      expect(skyDefaults).toContain('EN');

      const canalDefaults = providers.getChannelLanguageDefaults('CANAL+');
      expect(canalDefaults).toContain('FR');
    });

    test('should return empty array for unknown channels', () => {
      const defaults = providers.getChannelLanguageDefaults('UNKNOWN CHANNEL');
      expect(defaults).toEqual([]);
    });
  });
});