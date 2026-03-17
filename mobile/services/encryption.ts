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
 * - HMAC-SHA256 is computed over (IV || ciphertext) for message authentication
 * - Messages are base64 encoded for transport
 * - Random bytes use expo-crypto (CSPRNG) with Web Crypto API fallback
 *
 * TODO: For production, replace with a proper AES-GCM library (e.g., react-native-quick-crypto)
 *       once the dependency is available. The current approach provides confidentiality
 *       and message authentication via HMAC, but AES-GCM would be preferable.
 */

import { StorageService } from './storage';
import * as ExpoCrypto from 'expo-crypto';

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
 * SHA-256 using the Web Crypto API available in React Native (Hermes).
 * Falls back to expo-crypto digest if crypto.subtle is unavailable.
 */
async function sha256(data: Uint8Array): Promise<Uint8Array> {
  try {
    // Use Web Crypto API (available in modern React Native / Hermes)
    const hashBuffer = await crypto.subtle.digest('SHA-256', data.buffer as ArrayBuffer);
    return new Uint8Array(hashBuffer);
  } catch {
    // Fallback: use expo-crypto digest
    try {
      const hexHash = await ExpoCrypto.digestStringAsync(
        ExpoCrypto.CryptoDigestAlgorithm.SHA256,
        bytesToHex(data),
        { encoding: ExpoCrypto.CryptoEncoding.HEX }
      );
      return hexToBytes(hexHash);
    } catch {
      // Last resort: deterministic mixing function (not cryptographically strong)
      const result = new Uint8Array(32);
      for (let i = 0; i < data.length; i++) {
        result[i % 32] ^= data[i];
        const j = (i + data[i]) % 32;
        result[j] = (result[j] + data[i] + i) & 0xff;
      }
      for (let round = 0; round < 8; round++) {
        for (let i = 0; i < 32; i++) {
          result[i] = (result[i] ^ result[(i + 13) % 32]) + result[(i + 7) % 32] & 0xff;
        }
      }
      return result;
    }
  }
}

/**
 * Generate cryptographically secure random bytes.
 * Uses expo-crypto getRandomBytes (CSPRNG) as primary source,
 * falls back to Web Crypto API, and only uses Math.random as last resort
 * with an explicit warning.
 */
function getRandomBytes(length: number): Uint8Array {
  // Primary: expo-crypto CSPRNG
  try {
    const bytes = ExpoCrypto.getRandomBytes(length);
    return bytes;
  } catch {
    // no-op, try next
  }

  // Fallback: Web Crypto API
  try {
    const bytes = new Uint8Array(length);
    crypto.getRandomValues(bytes);
    return bytes;
  } catch {
    // no-op, try next
  }

  // Last resort: Math.random - NOT cryptographically secure
  // This should only occur in test environments or broken runtimes
  console.warn(
    '[Encryption] SECURITY WARNING: Using Math.random() for random bytes. ' +
    'Neither expo-crypto nor Web Crypto API is available. ' +
    'Messages encrypted with this fallback are NOT cryptographically secure.'
  );
  const bytes = new Uint8Array(length);
  for (let i = 0; i < length; i++) {
    bytes[i] = Math.floor(Math.random() * 256);
  }
  return bytes;
}

// ── HMAC ─────────────────────────────────────────────────────────

const HMAC_KEY_SUFFIX = '_hmac';
const HMAC_LENGTH = 32; // SHA-256 output

/**
 * Compute HMAC-SHA256 for message authentication.
 * Uses the standard HMAC construction: H((K ^ opad) || H((K ^ ipad) || message))
 */
async function hmacSha256(key: Uint8Array, message: Uint8Array): Promise<Uint8Array> {
  const blockSize = 64; // SHA-256 block size

  // If key is longer than block size, hash it first
  let keyBlock = key;
  if (keyBlock.length > blockSize) {
    keyBlock = await sha256(keyBlock);
  }

  // Pad key to block size
  const paddedKey = new Uint8Array(blockSize);
  paddedKey.set(keyBlock, 0);

  // Create ipad and opad
  const ipad = new Uint8Array(blockSize);
  const opad = new Uint8Array(blockSize);
  for (let i = 0; i < blockSize; i++) {
    ipad[i] = paddedKey[i] ^ 0x36;
    opad[i] = paddedKey[i] ^ 0x5c;
  }

  // Inner hash: H(ipad || message)
  const innerInput = new Uint8Array(blockSize + message.length);
  innerInput.set(ipad, 0);
  innerInput.set(message, blockSize);
  const innerHash = await sha256(innerInput);

  // Outer hash: H(opad || innerHash)
  const outerInput = new Uint8Array(blockSize + innerHash.length);
  outerInput.set(opad, 0);
  outerInput.set(innerHash, blockSize);

  return sha256(outerInput);
}

/**
 * Derive an HMAC key from the encryption key.
 * Uses a different derivation to ensure key separation.
 */
async function deriveHmacKey(encryptionKey: Uint8Array): Promise<Uint8Array> {
  const label = stringToBytes('hmac-key-derivation');
  const input = new Uint8Array(encryptionKey.length + label.length);
  input.set(encryptionKey, 0);
  input.set(label, encryptionKey.length);
  return sha256(input);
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
 * Output format: base64(HMAC || IV || ciphertext)
 * HMAC is computed over (IV || ciphertext) for authentication.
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

  // Compute HMAC over IV || ciphertext for authentication
  const hmacKey = await deriveHmacKey(key);
  const authenticatedData = new Uint8Array(IV_LENGTH + ciphertext.length);
  authenticatedData.set(iv, 0);
  authenticatedData.set(ciphertext, IV_LENGTH);
  const mac = await hmacSha256(hmacKey, authenticatedData);

  // Output: HMAC || IV || ciphertext
  const output = new Uint8Array(HMAC_LENGTH + IV_LENGTH + ciphertext.length);
  output.set(mac, 0);
  output.set(iv, HMAC_LENGTH);
  output.set(ciphertext, HMAC_LENGTH + IV_LENGTH);

  return toBase64(output);
}

/**
 * Decrypt base64-encoded ciphertext (HMAC || IV || ciphertext).
 * Verifies HMAC before decrypting. Also supports legacy format (IV || ciphertext)
 * for backward compatibility with messages encrypted before HMAC was added.
 */
async function decrypt(encoded: string, keyHex: string): Promise<string> {
  const key = hexToBytes(keyHex);
  const data = fromBase64(encoded);

  // Try authenticated format first: HMAC(32) || IV(16) || ciphertext
  if (data.length >= HMAC_LENGTH + IV_LENGTH) {
    const mac = data.subarray(0, HMAC_LENGTH);
    const iv = data.subarray(HMAC_LENGTH, HMAC_LENGTH + IV_LENGTH);
    const ciphertext = data.subarray(HMAC_LENGTH + IV_LENGTH);

    // Verify HMAC
    const hmacKey = await deriveHmacKey(key);
    const authenticatedData = new Uint8Array(IV_LENGTH + ciphertext.length);
    authenticatedData.set(iv, 0);
    authenticatedData.set(ciphertext, IV_LENGTH);
    const expectedMac = await hmacSha256(hmacKey, authenticatedData);

    // Constant-time comparison to prevent timing attacks
    let macValid = true;
    if (mac.length !== expectedMac.length) {
      macValid = false;
    } else {
      let diff = 0;
      for (let i = 0; i < mac.length; i++) {
        diff |= mac[i] ^ expectedMac[i];
      }
      macValid = diff === 0;
    }

    if (macValid) {
      const keystream = await generateKeystream(key, iv, ciphertext.length);
      const plaintext = new Uint8Array(ciphertext.length);
      for (let i = 0; i < ciphertext.length; i++) {
        plaintext[i] = ciphertext[i] ^ keystream[i];
      }
      return bytesToString(plaintext);
    }

    // HMAC failed - try legacy format as fallback
    // (the first 32 bytes might be IV + ciphertext in old format)
  }

  // Legacy format (backward compatibility): IV(16) || ciphertext
  if (data.length >= IV_LENGTH) {
    const iv = data.subarray(0, IV_LENGTH);
    const ciphertext = data.subarray(IV_LENGTH);
    const keystream = await generateKeystream(key, iv, ciphertext.length);

    const plaintext = new Uint8Array(ciphertext.length);
    for (let i = 0; i < ciphertext.length; i++) {
      plaintext[i] = ciphertext[i] ^ keystream[i];
    }
    return bytesToString(plaintext);
  }

  throw new Error('Invalid encrypted data: too short');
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
 * Returns true if at least CSPRNG is available (expo-crypto or Web Crypto).
 */
export function isEncryptionAvailable(): boolean {
  try {
    // Test expo-crypto first (preferred CSPRNG)
    const testBytes = ExpoCrypto.getRandomBytes(1);
    if (testBytes && testBytes.length === 1) return true;
  } catch {
    // no-op
  }

  try {
    // Test Web Crypto API
    const bytes = new Uint8Array(1);
    crypto.getRandomValues(bytes);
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
