// =====================================================
// Aypona Keychain — Module Cryptographie
// =====================================================
// Utilise la Web Crypto API native (aucune dépendance)
// - Dérivation de clé : PBKDF2 (250 000 itérations, SHA-256)
// - Chiffrement      : AES-256-GCM (auth tag intégré)
// - La clé dérivée n'est jamais persistée, uniquement en mémoire
// =====================================================

export const CRYPTO_CONFIG = Object.freeze({
  PBKDF2_ITERATIONS: 250_000,
  PBKDF2_HASH: 'SHA-256',
  AES_KEY_LENGTH: 256,
  AES_ALGORITHM: 'AES-GCM',
  SALT_LENGTH: 16, // bytes
  IV_LENGTH: 12,   // bytes — recommandé pour AES-GCM
});

// ----------- Génération aléatoire -----------

/** Sel aléatoire (16 octets) pour la dérivation PBKDF2. */
export function generateSalt() {
  return crypto.getRandomValues(new Uint8Array(CRYPTO_CONFIG.SALT_LENGTH));
}

/** IV aléatoire (12 octets) pour AES-GCM — unique à chaque chiffrement. */
export function generateIV() {
  return crypto.getRandomValues(new Uint8Array(CRYPTO_CONFIG.IV_LENGTH));
}

// ----------- Dérivation de clé -----------

/**
 * Dérive une clé AES-256 depuis le mot de passe maître via PBKDF2.
 * @param {string} masterPassword
 * @param {Uint8Array} salt
 * @returns {Promise<CryptoKey>}
 */
export async function deriveKey(masterPassword, salt) {
  const encoder = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    encoder.encode(masterPassword),
    { name: 'PBKDF2' },
    false,
    ['deriveKey']
  );

  return crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt,
      iterations: CRYPTO_CONFIG.PBKDF2_ITERATIONS,
      hash: CRYPTO_CONFIG.PBKDF2_HASH,
    },
    keyMaterial,
    { name: CRYPTO_CONFIG.AES_ALGORITHM, length: CRYPTO_CONFIG.AES_KEY_LENGTH },
    false, // non extractable
    ['encrypt', 'decrypt']
  );
}

// ----------- Chiffrement / Déchiffrement -----------

/**
 * Chiffre une chaîne en AES-256-GCM.
 * @param {string} plaintext
 * @param {CryptoKey} key
 * @returns {Promise<{iv: string, ciphertext: string}>}  (encodés en base64)
 */
export async function encryptData(plaintext, key) {
  const encoder = new TextEncoder();
  const iv = generateIV();
  const cipherBuf = await crypto.subtle.encrypt(
    { name: CRYPTO_CONFIG.AES_ALGORITHM, iv },
    key,
    encoder.encode(plaintext)
  );
  return {
    iv: bufferToBase64(iv),
    ciphertext: bufferToBase64(new Uint8Array(cipherBuf)),
  };
}

/**
 * Déchiffre. Lève une exception si l'auth-tag GCM échoue
 * (= mauvais mot de passe ou données corrompues).
 * @param {{iv: string, ciphertext: string}} payload
 * @param {CryptoKey} key
 * @returns {Promise<string>}
 */
export async function decryptData({ iv, ciphertext }, key) {
  const decoder = new TextDecoder();
  const plainBuf = await crypto.subtle.decrypt(
    { name: CRYPTO_CONFIG.AES_ALGORITHM, iv: base64ToBuffer(iv) },
    key,
    base64ToBuffer(ciphertext)
  );
  return decoder.decode(plainBuf);
}

// ----------- Utils encodage Base64 -----------

export function bufferToBase64(buffer) {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

export function base64ToBuffer(base64) {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}
