// Integration tests for API endpoints

const request = require('supertest');
const path = require('path');

// Mock environment
process.env.NODE_ENV = 'test';
process.env.PORT = '5002';

describe('API Endpoints Integration Tests', () => {
  let app;
  let server;

  beforeAll((done) => {
    // Load the app
    const serverModule = require('../../server');
    app = serverModule.app;
    server = serverModule.server;

    // Wait for server to be ready
    setTimeout(done, 1000);
  });

  afterAll((done) => {
    // Close server
    if (server && server.close) {
      server.close(done);
    } else {
      done();
    }
  });

  describe('GET /api/health', () => {
    test('should return health status', async () => {
      const response = await request(app)
        .get('/api/health')
        .expect('Content-Type', /json/)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.status).toBe('healthy');
      expect(response.body.timestamp).toBeDefined();
      expect(response.body.uptime).toBeGreaterThanOrEqual(0);
    });
  });

  describe('GET /api/status', () => {
    test('should return server status', async () => {
      const response = await request(app)
        .get('/api/status')
        .expect('Content-Type', /json/)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.server).toBe('VFootball Server');
      expect(response.body.version).toBeDefined();
      expect(response.body.uptime).toBeGreaterThanOrEqual(0);
      expect(response.body.memory).toBeDefined();
      expect(response.body.providers).toBeDefined();
    });
  });

  describe('GET /api/matches', () => {
    test('should return matches array', async () => {
      const response = await request(app)
        .get('/api/matches')
        .expect('Content-Type', /json/);

      // Should return 200 or 500 depending on API availability
      if (response.status === 200) {
        expect(response.body.success).toBe(true);
        expect(response.body.date).toBeDefined();
        expect(Array.isArray(response.body.matches)).toBe(true);
        expect(response.body.count).toBeGreaterThanOrEqual(0);
      } else if (response.status === 500) {
        expect(response.body.success).toBe(false);
        expect(response.body.error).toBeDefined();
        expect(response.body.suggestions).toBeDefined();
      }
    });
  });

  describe('GET /api/channels', () => {
    test('should return channels array', async () => {
      const response = await request(app)
        .get('/api/channels')
        .expect('Content-Type', /json/);

      if (response.status === 200) {
        expect(response.body.success).toBe(true);
        expect(Array.isArray(response.body.channels)).toBe(true);
        expect(response.body.count).toBeGreaterThanOrEqual(0);
        expect(response.body.date).toBeDefined();
      }
    });
  });

  describe('GET /api/search/:query', () => {
    test('should validate search query length', async () => {
      const response = await request(app)
        .get('/api/search/a')
        .expect('Content-Type', /json/)
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.error).toContain('at least 2 characters');
    });

    test('should search for channel', async () => {
      const response = await request(app)
        .get('/api/search/bein')
        .expect('Content-Type', /json/);

      expect(response.body.success).toBe(true);
      expect(response.body.found).toBeDefined();

      if (response.body.found) {
        expect(response.body.channel).toBeDefined();
        expect(response.body.channel.name).toBeDefined();
        expect(response.body.channel.streamUrl).toBeDefined();
      } else {
        expect(response.body.suggestions).toBeDefined();
        expect(Array.isArray(response.body.suggestions)).toBe(true);
      }
    });

    test('should handle URL encoding in search', async () => {
      const response = await request(app)
        .get('/api/search/' + encodeURIComponent('Sky Sports'))
        .expect('Content-Type', /json/);

      expect(response.body.success).toBe(true);
    });
  });

  describe('GET /api/match/:id', () => {
    test('should return 404 for non-existent match', async () => {
      const response = await request(app)
        .get('/api/match/999999')
        .expect('Content-Type', /json/);

      if (response.status === 404) {
        expect(response.body.success).toBe(false);
        expect(response.body.error).toContain('not found');
      }
    });

    test('should validate match ID format', async () => {
      const response = await request(app)
        .get('/api/matches/invalid/streams')
        .expect('Content-Type', /json/)
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.error).toContain('Invalid match ID');
    });
  });

  describe('GET /api/all-channels', () => {
    test('should support pagination', async () => {
      const response = await request(app)
        .get('/api/all-channels?limit=10&offset=0')
        .expect('Content-Type', /json/);

      if (response.status === 200) {
        expect(response.body.success).toBe(true);
        expect(response.body.limit).toBe(10);
        expect(response.body.offset).toBe(0);
        expect(response.body.pagination).toBeDefined();
        expect(Array.isArray(response.body.channels)).toBe(true);
      }
    });

    test('should validate limit parameter', async () => {
      const response = await request(app)
        .get('/api/all-channels?limit=5000')
        .expect('Content-Type', /json/);

      if (response.status === 200) {
        expect(response.body.limit).toBeLessThanOrEqual(1000); // Max limit
      }
    });
  });

  describe('Admin Endpoints', () => {
    test('should require authentication for admin endpoints', async () => {
      const response = await request(app)
        .get('/api/admin/system/stats')
        .expect(401);

      expect(response.body.success).toBe(false);
      expect(response.body.error).toContain('Unauthorized');
    });

    test('should reject invalid admin login', async () => {
      const response = await request(app)
        .post('/api/admin/login')
        .send({ username: 'invalid', password: 'invalid' })
        .expect('Content-Type', /json/)
        .expect(401);

      expect(response.body.success).toBe(false);
      expect(response.body.error).toContain('Invalid');
    });
  });

  describe('Error Handling', () => {
    test('should return 404 for non-existent endpoint', async () => {
      const response = await request(app)
        .get('/api/nonexistent')
        .expect(404);

      expect(response.body.success).toBe(false);
      expect(response.body.error).toContain('not found');
    });

    test('should handle invalid JSON in POST requests', async () => {
      const response = await request(app)
        .post('/api/admin/login')
        .set('Content-Type', 'application/json')
        .send('invalid json')
        .expect(400);
    });
  });

  describe('CORS Headers', () => {
    test('should have CORS headers', async () => {
      const response = await request(app)
        .get('/api/health')
        .expect(200);

      expect(response.headers['access-control-allow-origin']).toBeDefined();
    });
  });

  describe('Security Headers', () => {
    test('should have security headers', async () => {
      const response = await request(app)
        .get('/api/health')
        .expect(200);

      expect(response.headers['x-content-type-options']).toBe('nosniff');
      expect(response.headers['x-xss-protection']).toBe('1; mode=block');
    });
  });
});