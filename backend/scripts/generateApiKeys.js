/**
 * API Key Generator
 * Generates secure API keys for different frontend types
 * Run with: node scripts/generateApiKeys.js
 */

const crypto = require('crypto');

/**
 * Generate a secure API key
 * @param {string} prefix - Key prefix (e.g., 'vf_web', 'vf_mobile')
 * @param {number} length - Random part length (default: 32)
 * @returns {string} Generated API key
 */
function generateApiKey(prefix, length = 32) {
  const randomBytes = crypto.randomBytes(length);
  const randomString = randomBytes.toString('base64')
    .replace(/\+/g, '')
    .replace(/\//g, '')
    .replace(/=/g, '')
    .substring(0, length);

  return `${prefix}_${randomString}`;
}

/**
 * Generate JWT secret
 * @param {number} length - Secret length (default: 64)
 * @returns {string} Generated secret
 */
function generateJwtSecret(length = 64) {
  return crypto.randomBytes(length).toString('hex');
}

// Generate keys for all frontend types
const keys = {
  jwtSecret: generateJwtSecret(),
  web: generateApiKey('vf_web'),
  mobile: generateApiKey('vf_mobile'),
  desktop: generateApiKey('vf_desktop'),
  tv: generateApiKey('vf_tv')
};

console.log('');
console.log('='.repeat(80));
console.log('  VFootball API Keys Generated');
console.log('='.repeat(80));
console.log('');
console.log('Copy these to your .env file:');
console.log('');
console.log('# JWT Secret (keep this absolutely secret!)');
console.log(`JWT_SECRET=${keys.jwtSecret}`);
console.log('');
console.log('# Frontend API Keys');
console.log(`WEB_API_KEY=${keys.web}`);
console.log(`MOBILE_API_KEY=${keys.mobile}`);
console.log(`DESKTOP_API_KEY=${keys.desktop}`);
console.log(`TV_API_KEY=${keys.tv}`);
console.log('');
console.log('='.repeat(80));
console.log('');
console.log('⚠️  IMPORTANT SECURITY NOTES:');
console.log('');
console.log('1. Store these keys securely - never commit to version control');
console.log('2. Use different keys for development, staging, and production');
console.log('3. Rotate keys every 90 days for security');
console.log('4. Each frontend type should use its designated key');
console.log('5. The JWT_SECRET must be at least 32 characters long');
console.log('');
console.log('='.repeat(80));
console.log('');
console.log('📱 Frontend Configuration Examples:');
console.log('');
console.log('// Web Frontend (React)');
console.log(`const API_KEY = '${keys.web}';`);
console.log('axios.defaults.headers.common["X-API-Key"] = API_KEY;');
console.log('');
console.log('// Mobile App (React Native)');
console.log(`const API_KEY = '${keys.mobile}';`);
console.log('fetch(url, { headers: { "X-API-Key": API_KEY } });');
console.log('');
console.log('// Desktop App (Tauri)');
console.log(`const API_KEY: &str = "${keys.desktop}";`);
console.log('');
console.log('// TV App');
console.log(`val API_KEY = "${keys.tv}"`)
console.log('');
console.log('='.repeat(80));
console.log('');
