const crypto = require('crypto');

/**
 * Stream URL Encryption Utility
 * Encrypts provider credentials in stream URLs for security
 */

class StreamEncryption {
  constructor() {
    // Use environment variable or generate a key
    this.encryptionKey = process.env.ENCRYPTION_KEY || this.generateKey();
    this.algorithm = 'aes-256-cbc';
    this.ivLength = 16;
  }

  // Generate a secure encryption key
  generateKey() {
    return crypto.randomBytes(32).toString('hex');
  }

  // Encrypt stream URL
  encrypt(streamUrl) {
    try {
      const iv = crypto.randomBytes(this.ivLength);
      const key = Buffer.from(this.encryptionKey, 'hex');
      const cipher = crypto.createCipheriv(this.algorithm, key, iv);

      let encrypted = cipher.update(streamUrl, 'utf8', 'hex');
      encrypted += cipher.final('hex');

      // Return IV + encrypted data
      return iv.toString('hex') + ':' + encrypted;
    } catch (error) {
      console.error('❌ Encryption error:', error.message);
      return null;
    }
  }

  // Decrypt stream URL
  decrypt(encryptedData) {
    try {
      const parts = encryptedData.split(':');
      if (parts.length !== 2) {
        throw new Error('Invalid encrypted data format');
      }

      const iv = Buffer.from(parts[0], 'hex');
      const encrypted = parts[1];
      const key = Buffer.from(this.encryptionKey, 'hex');

      const decipher = crypto.createDecipheriv(this.algorithm, key, iv);
      let decrypted = decipher.update(encrypted, 'hex', 'utf8');
      decrypted += decipher.final('utf8');

      return decrypted;
    } catch (error) {
      console.error('❌ Decryption error:', error.message);
      return null;
    }
  }

  // Check if a string is encrypted
  isEncrypted(str) {
    return str && typeof str === 'string' && str.includes(':') && str.length > 32;
  }
}

// Singleton instance
const encryptionService = new StreamEncryption();

module.exports = {
  encrypt: (url) => encryptionService.encrypt(url),
  decrypt: (encryptedUrl) => encryptionService.decrypt(encryptedUrl),
  isEncrypted: (str) => encryptionService.isEncrypted(str),
  StreamEncryption
};
