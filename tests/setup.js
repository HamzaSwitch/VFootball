// Test Setup File
// Configure test environment and global test utilities

// Set test environment
process.env.NODE_ENV = 'test';
process.env.PORT = '5002'; // Use different port for tests

// Suppress console logs during tests unless needed
if (!process.env.DEBUG_TESTS) {
  global.console = {
    ...console,
    log: jest.fn(),
    debug: jest.fn(),
    info: jest.fn(),
    warn: jest.fn(),
    // Keep error for debugging test failures
    error: console.error
  };
}

// Global test timeout
jest.setTimeout(10000);

// Clean up after all tests
afterAll(async () => {
  // Close any open handles
  await new Promise(resolve => setTimeout(resolve, 100));
});