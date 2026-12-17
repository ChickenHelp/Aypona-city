// =====================================================
// Aypona Keychain — Module Stockage
// =====================================================
// Persistance locale (localStorage) du coffre CHIFFRÉ uniquement.
// Aucune donnée en clair n'est jamais écrite sur disque.
// Gère également l'export/import du coffre chiffré (.json).
// =====================================================

import { bufferToBase64 } from './crypto.js';

const VAULT_KEY = 'aypona_keychain_vault_v1';
const VAULT_VERSION = 1;

// ----------- Lecture / Écriture localStorage -----------

/** True si un coffre existe déjà sur cet appareil. */
export function vaultExists() {
  return localStorage.getItem(VAULT_KEY) !== null;
}

/** Récupère le coffre chiffré (objet JSON). */
export function getVault() {
  const raw = localStorage.getItem(VAULT_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

/** Persiste le coffre chiffré. */
export function saveVault(vault) {
  localStorage.setItem(VAULT_KEY, JSON.stringify(vault));
}

/** Supprime entièrement le coffre (réinitialisation). */
export function destroyVault() {
  localStorage.removeItem(VAULT_KEY);
}

// ----------- Construction du payload -----------

/**
 * Construit un nouveau coffre à partir du sel et du payload chiffré.
 */
export function buildVault(salt, encryptedPayload) {
  const now = new Date().toISOString();
  return {
    version: VAULT_VERSION,
    application: 'Aypona Keychain',
    createdAt: now,
    updatedAt: now,
    salt: bufferToBase64(salt),
    iv: encryptedPayload.iv,
    ciphertext: encryptedPayload.ciphertext,
  };
}

/**
 * Met à jour un coffre existant : on conserve le sel (donc la clé dérivée),
 * on ne remplace que iv + ciphertext.
 */
export function updateVaultPayload(vault, encryptedPayload) {
  return {
    ...vault,
    iv: encryptedPayload.iv,
    ciphertext: encryptedPayload.ciphertext,
    updatedAt: new Date().toISOString(),
  };
}

// ----------- Export / Import -----------

/**
 * Déclenche le téléchargement du coffre chiffré au format .json.
 * Le contenu reste chiffré : sans le mot de passe maître, c'est inutilisable.
 */
export function downloadVaultExport() {
  const vault = getVault();
  if (!vault) throw new Error('Aucun coffre à exporter.');

  const payload = {
    application: 'Aypona Keychain',
    exportFormat: 'encrypted-vault',
    exportedAt: new Date().toISOString(),
    ...vault,
  };

  const blob = new Blob([JSON.stringify(payload, null, 2)], {
    type: 'application/json',
  });
  const url = URL.createObjectURL(blob);

  const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  const a = document.createElement('a');
  a.href = url;
  a.download = `aypona-keychain-vault-${stamp}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);

  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Importe un coffre depuis un fichier JSON exporté.
 * Validation stricte : on n'écrase pas la sauvegarde locale si le fichier est invalide.
 * @param {File} file
 * @returns {Promise<object>} le coffre importé
 */
export async function importVaultFile(file) {
  if (!file) throw new Error('Aucun fichier fourni.');

  const text = await file.text();
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error('Fichier illisible (JSON invalide).');
  }

  // Validation de structure
  const required = ['version', 'salt', 'iv', 'ciphertext'];
  for (const k of required) {
    if (typeof data[k] !== 'string' && typeof data[k] !== 'number') {
      throw new Error(`Fichier de coffre invalide : champ « ${k} » manquant.`);
    }
  }
  if (data.version > VAULT_VERSION) {
    throw new Error('Version de coffre non supportée (fichier plus récent).');
  }

  const vault = {
    version: data.version,
    application: 'Aypona Keychain',
    createdAt: data.createdAt || new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    salt: data.salt,
    iv: data.iv,
    ciphertext: data.ciphertext,
  };

  saveVault(vault);
  return vault;
}
