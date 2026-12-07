/**
 * Crypto helpers using Node.js built-in `node:crypto` only.
 * No external packages (bcrypt, argon2, etc.) used.
 */
import { scryptSync, randomBytes, createHash, timingSafeEqual } from 'node:crypto';

const SCRYPT_PARAMS = { N: 16384, r: 8, p: 1 };
const KEY_LEN = 64;
const SALT_LEN = 32;

/**
 * Hash a password using scrypt.
 * Returns "salt_hex:hash_hex" string safe to store in DB.
 */
export function hashPassword(password: string): string {
  const salt = randomBytes(SALT_LEN).toString('hex');
  const hash = scryptSync(password, salt, KEY_LEN, SCRYPT_PARAMS).toString('hex');
  return `${salt}:${hash}`;
}

/**
 * Verify a plain password against a stored "salt:hash" string.
 * Uses timingSafeEqual to prevent timing attacks.
 */
export function verifyPassword(password: string, stored: string): boolean {
  const [salt, storedHash] = stored.split(':');
  if (!salt || !storedHash) return false;
  try {
    const derived = scryptSync(password, salt, KEY_LEN, SCRYPT_PARAMS);
    const storedBuf = Buffer.from(storedHash, 'hex');
    if (derived.length !== storedBuf.length) return false;
    return timingSafeEqual(derived, storedBuf);
  } catch {
    return false;
  }
}

/**
 * Generate a cryptographically random session token (hex string, 64 chars = 32 bytes).
 */
export function generateToken(): string {
  return randomBytes(32).toString('hex');
}

/**
 * SHA-256 hash of a token for storage in the DB (never store raw token).
 */
export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}
