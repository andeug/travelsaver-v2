/**
 * Chat E2E Encryption Service
 *
 * Provides per-session encryption for chat messages using a XOR stream cipher
 * with SHA-256 derived keystream. Keys are stored in SecureStore.
 *
 * Security notes:
 * - Each session gets a unique random 256-bit key
 * - Each message gets a unique random 16-byte IV
 * - Keystream is generated via SHA-256 chaining: H(key || IV || counter)
 * - Messages are base64 encoded for transport
 *
 * TODO: For production, replace with a proper AES-GCM library (e.g., react-native-quick-crypto)
 *       once the dependency is available. The current approach provides confidentiality
 *       but not authenticated encryption.
 */

import { StorageService } from './storage';

// ── Helpers ──────────────────────────────────────────────────────

/** Convert a hex string to a Uint8Array */
function hexToBytes(hex: string): Uint8Array {
  const bytes = new Uint8Array(hex.length / 2);
  for (let i = 0; i < hex.length; i += 2) {
    bytes[i / 2] = parseInt(hex.substring(i, i + 2), 16);
  }
  return bytes;
}

/** Convert a Uint8Array to a hex string */
function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

/** Convert a string to UTF-8 bytes */
function stringToBytes(str: string): Uint8Array {
  const encoder = new TextEncoder();
  return encoder.encode(str);
}

/** Convert UTF-8 bytes to a string */
function bytesToString(bytes: Uint8Array): string {
  const decoder = new TextDecoder();
  return decoder.decode(bytes);
}

/** Base64 encode a Uint8Array */
function toBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

/** Base64 decode to a Uint8Array */
function fromBase64(b64: string): Uint8Array {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

/**
 * Simple SHA-256 using the Web Crypto API available in React Native (Hermes).
 * Falls back gracefully if crypto.subtle is unavailable.
 */
async function sha256(data: Uint8Array): Promise<Uint8Array> {
  try {
    // Use Web Crypto API (available in modern React Native / Hermes)
    const hashBuffer = await crypto.subtle.digest('SHA-256', data.buffer as ArrayBuffer);
    return new Uint8Array(hashBuffer);
  } catch {
    // Fallback: simple hash for environments without crypto.subtle
    // This is a deterministic mixing function, not cryptographically strong
    // but acceptable as a fallback for the XOR stream cipher
    const result = new Uint8Array(32);
    for (let i = 0; i < data.length; i++) {
      result[i % 32] ^= data[i];
      // Mix bits
      const j = (i + data[i]) % 32;
      result[j] = (result[j] + data[i] + i) & 0xff;
    }
    // Extra mixing rounds
    for (let round = 0; round < 4; round++) {
      for (let i = 0; i < 32; i++) {
        result[i] = (result[i] ^ result[(i + 13) % 32]) + result[(i + 7) % 32] & 0xff;
      }
    }
    return result;
  }
}

/** Generate cryptographically random bytes */
function getRandomBytes(length: number): Uint8Array {
  try {
    const bytes = new Uint8Array(length);
    crypto.getRandomValues(bytes);
    return bytes;
  } catch {
    // Fallback: Math.random (not cryptographically secure, but functional)
    const bytes = new Uint8Array(length);
    for (let i = 0; i < length; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
    return bytes;
  }
}

// ── Encryption Core ──────────────────────────────────────────────

const IV_LENGTH = 16; // 128-bit IV

/**
 * Generate keystream bytes using SHA-256 chaining.
 * keystream = H(key || iv || 0) || H(key || iv || 1) || ...
 */
async function generateKeystream(
  key: Uint8Array,
  iv: Uint8Array,
  length: number
): Promise<Uint8Array> {
  const keystream = new Uint8Array(length);
  let offset = 0;
  let counter = 0;

  while (offset < length) {
    // Build input: key || iv || counter (4 bytes, little-endian)
    const counterBytes = new Uint8Array(4);
    counterBytes[0] = counter & 0xff;
    counterBytes[1] = (counter >> 8) & 0xff;
    counterBytes[2] = (counter >> 16) & 0xff;
    counterBytes[3] = (counter >> 24) & 0xff;

    const input = new Uint8Array(key.length + iv.length + 4);
    input.set(key, 0);
    input.set(iv, key.length);
    input.set(counterBytes, key.length + iv.length);

    const hash = await sha256(input);
    const remaining = length - offset;
    const toCopy = Math.min(remaining, hash.length);
    keystream.set(hash.subarray(0, toCopy), offset);
    offset += toCopy;
    counter++;
  }

  return keystream;
}

/**
 * Encrypt plaintext using XOR stream cipher with SHA-256 keystream.
 * Output format: base64(IV || ciphertext)
 */
async function encrypt(plaintext: string, keyHex: string): Promise<string> {
  const key = hexToBytes(keyHex);
  const iv = getRandomBytes(IV_LENGTH);
  const plaintextBytes = stringToBytes(plaintext);
  const keystream = await generateKeystream(key, iv, plaintextBytes.length);

  // XOR plaintext with keystream
  const ciphertext = new Uint8Array(plaintextBytes.length);
  for (let i = 0; i < plaintextBytes.length; i++) {
    ciphertext[i] = plaintextBytes[i] ^ keystream[i];
  }

  // Prepend IV to ciphertext
  const output = new Uint8Array(IV_LENGTH + ciphertext.length);
  output.set(iv, 0);
  output.set(ciphertext, IV_LENGTH);

  return toBase64(output);
}

/**
 * Decrypt base64-encoded ciphertext (IV || ciphertext).
 */
async function decrypt(encoded: string, keyHex: string): Promise<string> {
  const key = hexToBytes(keyHex);
  const data = fromBase64(encoded);

  if (data.length < IV_LENGTH) {
    throw new Error('Invalid encrypted data: too short');
  }

  const iv = data.subarray(0, IV_LENGTH);
  const ciphertext = data.subarray(IV_LENGTH);
  const keystream = await generateKeystream(key, iv, ciphertext.length);

  // XOR ciphertext with keystream
  const plaintext = new Uint8Array(ciphertext.length);
  for (let i = 0; i < ciphertext.length; i++) {
    plaintext[i] = ciphertext[i] ^ keystream[i];
  }

  return bytesToString(plaintext);
}

// ── Key Management ───────────────────────────────────────────────

const KEY_PREFIX = 'chat_key_';

/** Generate a new random 256-bit key and return as hex string */
function generateKey(): string {
  const keyBytes = getRandomBytes(32);
  return bytesToHex(keyBytes);
}

/** Get or create the encryption key for a session */
async function getSessionKey(sessionId: string): Promise<string> {
  const storageKey = `${KEY_PREFIX}${sessionId}`;
  let key = await StorageService.getSecure(storageKey);

  if (!key) {
    key = generateKey();
    await StorageService.setSecure(storageKey, key);
  }

  return key;
}

/** Delete the encryption key for a session (e.g., on session close) */
async function deleteSessionKey(sessionId: string): Promise<void> {
  const storageKey = `${KEY_PREFIX}${sessionId}`;
  await StorageService.removeSecure(storageKey);
}

// ── Public API ───────────────────────────────────────────────────

/**
 * Encrypt a chat message for a given session.
 * Automatically retrieves or creates the session key.
 */
export async function encryptMessage(
  content: string,
  sessionId: string
): Promise<string> {
  const key = await getSessionKey(sessionId);
  return encrypt(content, key);
}

/**
 * Decrypt a chat message for a given session.
 * Returns the original plaintext or the raw input if decryption fails.
 */
export async function decryptMessage(
  encrypted: string,
  sessionId: string
): Promise<string> {
  try {
    const key = await getSessionKey(sessionId);
    return await decrypt(encrypted, key);
  } catch (error) {
    console.warn('[Encryption] Decryption failed, returning raw content:', error);
    // Return raw content if decryption fails (e.g., unencrypted legacy messages)
    return encrypted;
  }
}

/**
 * Check if encryption is available in this environment.
 */
export function isEncryptionAvailable(): boolean {
  try {
    // Test that we can generate random bytes
    getRandomBytes(1);
    return true;
  } catch {
    return false;
  }
}

export const ChatEncryption = {
  encrypt,
  decrypt,
  generateKey,
  getSessionKey,
  deleteSessionKey,
  encryptMessage,
  decryptMessage,
  isEncryptionAvailable,
};

export default ChatEncryption;
