// Unit tests for configuration module

describe('Server Configuration', () => {
  let config;

  beforeEach(() => {
    // Clear module cache before each test
    jest.resetModules();
    config = require('../../config/server');
  });

  describe('Basic Configuration', () => {
    test('should load configuration successfully', () => {
      expect(config).toBeDefined();
      expect(config.server).toBeDefined();
      expect(config.cache).toBeDefined();
      expect(config.streaming).toBeDefined();
    });

    test('should have valid server port', () => {
      expect(config.server.port).toBeDefined();
      expect(typeof config.server.port).toBe('string');
      const port = parseInt(config.server.port);
      expect(port).toBeGreaterThanOrEqual(1000);
      expect(port).toBeLessThanOrEqual(65535);
    });

    test('should have correct environment', () => {
      expect(config.server.environment).toBe('test');
    });

    test('should have valid host configuration', () => {
      expect(config.server.host).toBeDefined();
      expect(typeof config.server.host).toBe('string');
      expect(config.server.host.length).toBeGreaterThan(0);
    });
  });

  describe('Cache Configuration', () => {
    test('should have stream cache settings', () => {
      expect(config.cache.stream).toBeDefined();
      expect(config.cache.stream.ttl).toBeGreaterThan(0);
      expect(config.cache.stream.maxSize).toBeGreaterThan(0);
      expect(config.cache.stream.cleanupInterval).toBeGreaterThan(0);
    });

    test('should have segment cache settings', () => {
      expect(config.cache.segment).toBeDefined();
      expect(config.cache.segment.ttl).toBeGreaterThan(0);
      expect(config.cache.segment.maxSize).toBeGreaterThan(0);
    });

    test('should have provider cache settings', () => {
      expect(config.cache.provider).toBeDefined();
      expect(config.cache.provider.ttl).toBeGreaterThan(0);
      expect(config.cache.provider.maxSize).toBeGreaterThan(0);
    });
  });

  describe('Streaming Configuration', () => {
    test('should have valid streaming timeouts', () => {
      expect(config.streaming.timeout).toBeGreaterThan(0);
      expect(config.streaming.retryTimeout).toBeGreaterThan(0);
      expect(config.streaming.retryTimeout).toBeLessThanOrEqual(config.streaming.timeout);
    });

    test('should have valid max retries', () => {
      expect(config.streaming.maxRetries).toBeGreaterThanOrEqual(0);
      expect(config.streaming.maxRetries).toBeLessThanOrEqual(10);
    });

    test('should have user agent string', () => {
      expect(config.streaming.userAgent).toBeDefined();
      expect(typeof config.streaming.userAgent).toBe('string');
      expect(config.streaming.userAgent.length).toBeGreaterThan(0);
    });

    test('should have HLS configuration', () => {
      expect(config.streaming.hls).toBeDefined();
      expect(config.streaming.hls.version).toBeGreaterThanOrEqual(1);
      expect(typeof config.streaming.hls.allowCache).toBe('boolean');
      expect(config.streaming.hls.maxAge).toBeGreaterThan(0);
    });
  });

  describe('API Configuration', () => {
    test('should have valid API timeout settings', () => {
      expect(config.api.timeout).toBeGreaterThan(0);
      expect(config.api.maxRetries).toBeGreaterThanOrEqual(0);
      expect(config.api.retryDelay).toBeGreaterThan(0);
    });

    test('should have rate limit configuration', () => {
      expect(config.api.rateLimit).toBeDefined();
      expect(config.api.rateLimit.windowMs).toBeGreaterThan(0);
      expect(config.api.rateLimit.max).toBeGreaterThan(0);
    });
  });

  describe('Security Configuration', () => {
    test('should have encryption key', () => {
      expect(config.security.encryptionKey).toBeDefined();
      expect(typeof config.security.encryptionKey).toBe('string');
      expect(config.security.encryptionKey.length).toBeGreaterThan(0);
    });

    test('should have admin secret', () => {
      expect(config.security.adminSecret).toBeDefined();
      expect(typeof config.security.adminSecret).toBe('string');
      expect(config.security.adminSecret.length).toBeGreaterThan(0);
    });

    test('should have security headers configuration', () => {
      expect(config.security.headers).toBeDefined();
      expect(typeof config.security.headers.noSniff).toBe('boolean');
      expect(typeof config.security.headers.xssFilter).toBe('boolean');
    });
  });

  describe('Feature Flags', () => {
    test('should have feature flags defined', () => {
      expect(config.features).toBeDefined();
      expect(typeof config.features.enableHealthCheck).toBe('boolean');
      expect(typeof config.features.enableStreamValidation).toBe('boolean');
      expect(typeof config.features.enableAdvancedLogging).toBe('boolean');
    });

    test('should have health check enabled', () => {
      expect(config.features.enableHealthCheck).toBe(true);
    });
  });

  describe('Frontend Configuration', () => {
    test('should have frontend path configuration', () => {
      expect(config.frontend.distPath).toBeDefined();
      expect(config.frontend.indexFile).toBeDefined();
      expect(config.frontend.staticMaxAge).toBeDefined();
    });

    test('should have valid index file', () => {
      expect(config.frontend.indexFile).toMatch(/\.html$/);
    });
  });

  describe('Environment-specific Settings', () => {
    test('should apply test environment overrides', () => {
      // In test environment, these should be set accordingly
      expect(config.server.environment).toBe('test');
    });
  });
});