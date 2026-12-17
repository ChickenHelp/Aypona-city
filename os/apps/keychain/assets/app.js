// =====================================================
// Aypona Keychain — Contrôleur principal
// =====================================================
// Gère le cycle de vie : verrouillage → déverrouillage → gestion → re-verrouillage
// La clé dérivée et les entrées en clair vivent UNIQUEMENT en mémoire,
// jamais persistées. À chaque modification, on rechiffre tout le coffre.
// =====================================================

import {
  deriveKey, encryptData, decryptData,
  generateSalt, base64ToBuffer,
} from './crypto.js';

import {
  vaultExists, getVault, saveVault,
  buildVault, updateVaultPayload, destroyVault,
  downloadVaultExport, importVaultFile,
} from './storage.js';

// =====================================================
// État applicatif (en mémoire uniquement)
// =====================================================
const state = {
  derivedKey: null,         // CryptoKey — non persistée
  saltBytes: null,          // Uint8Array du sel courant
  entries: [],              // [{id, name, username, password, createdAt, updatedAt}]
  revealed: new Set(),      // IDs des entrées temporairement révélées
  revealTimeouts: new Map(),
  searchQuery: '',
  autoLockTimer: null,
};

const AUTO_LOCK_MS = 5 * 60 * 1000;     // 5 minutes d'inactivité
const REVEAL_DURATION_MS = 15 * 1000;    // 15 secondes
const COPY_CLEAR_MS = 30 * 1000;         // efface le presse-papier après 30s

// =====================================================
// Initialisation
// =====================================================
document.addEventListener('DOMContentLoaded', () => {
  setupLockScreen();
  bindLockEvents();
  bindVaultEvents();
  bindModalEvents();
  bindActivityListeners();
});

// =====================================================
// ÉCRAN DE VERROUILLAGE
// =====================================================
function setupLockScreen() {
  const isFirst = !vaultExists();
  qs('#lock-title').textContent = isFirst ? 'Créer votre coffre' : 'Aypona Keychain';
  qs('#lock-subtitle').textContent = isFirst
    ? 'Choisissez un mot de passe maître. Il ne quittera jamais cet appareil et ne peut pas être récupéré.'
    : 'Entrez votre mot de passe maître pour déverrouiller votre coffre.';

  qs('#confirm-password-field').classList.toggle('hidden', !isFirst);
  qs('#unlock-btn').textContent = isFirst ? 'Créer le coffre' : 'Déverrouiller';
  qs('#reset-link').classList.toggle('hidden', isFirst);
  qs('#import-link').classList.toggle('hidden', !isFirst);
  qs('#master-password').value = '';
  qs('#confirm-password').value = '';
  qs('#lock-error').textContent = '';
  setTimeout(() => qs('#master-password').focus(), 250);
}

function bindLockEvents() {
  qs('#unlock-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    await handleUnlockOrCreate();
  });

  // Toggle visibilité mot de passe maître
  qs('#toggle-master-pw').addEventListener('click', () => togglePasswordVisibility('#master-password', '#toggle-master-pw'));
  qs('#toggle-confirm-pw').addEventListener('click', () => togglePasswordVisibility('#confirm-password', '#toggle-confirm-pw'));

  // Réinitialisation totale (efface localStorage)
  qs('#reset-link').addEventListener('click', () => {
    if (confirm("Réinitialiser votre coffre ?\nToutes les entrées chiffrées seront définitivement supprimées de cet appareil. Pensez à exporter avant.")) {
      destroyVault();
      setupLockScreen();
      showToast('Coffre réinitialisé', 'success');
    }
  });

  // Import depuis l'écran de verrouillage (avant création)
  qs('#import-link').addEventListener('click', () => qs('#lock-import-input').click());
  qs('#lock-import-input').addEventListener('change', async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    try {
      await importVaultFile(file);
      showToast('Coffre importé. Entrez votre mot de passe maître.', 'success');
      setupLockScreen();
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      e.target.value = '';
    }
  });
}

async function handleUnlockOrCreate() {
  const isFirst = !vaultExists();
  const masterPw = qs('#master-password').value;
  const confirmPw = qs('#confirm-password').value;
  const errorEl = qs('#lock-error');
  errorEl.textContent = '';

  if (!masterPw || masterPw.length < 8) {
    errorEl.textContent = 'Le mot de passe maître doit contenir au moins 8 caractères.';
    return;
  }
  if (isFirst && masterPw !== confirmPw) {
    errorEl.textContent = 'Les deux mots de passe ne correspondent pas.';
    return;
  }

  setLockLoading(true);

  try {
    if (isFirst) {
      // Création : nouveau sel, payload vide chiffré
      const salt = generateSalt();
      const key = await deriveKey(masterPw, salt);
      const initialEntries = [];
      const encrypted = await encryptData(JSON.stringify({ entries: initialEntries }), key);
      saveVault(buildVault(salt, encrypted));

      state.derivedKey = key;
      state.saltBytes = salt;
      state.entries = initialEntries;
    } else {
      // Déverrouillage : on dérive la clé avec le sel existant et on tente le déchiffrement
      const vault = getVault();
      const salt = base64ToBuffer(vault.salt);
      const key = await deriveKey(masterPw, salt);
      let plaintext;
      try {
        plaintext = await decryptData({ iv: vault.iv, ciphertext: vault.ciphertext }, key);
      } catch {
        // L'auth-tag GCM rejette le message → mauvais mot de passe
        throw new Error('Mot de passe maître incorrect.');
      }
      const data = JSON.parse(plaintext);

      state.derivedKey = key;
      state.saltBytes = salt;
      state.entries = Array.isArray(data.entries) ? data.entries : [];
    }

    showVaultScreen();
    resetAutoLockTimer();
  } catch (err) {
    errorEl.textContent = err.message || 'Erreur de déverrouillage.';
  } finally {
    setLockLoading(false);
  }
}

function setLockLoading(loading) {
  const btn = qs('#unlock-btn');
  btn.disabled = loading;
  btn.textContent = loading
    ? 'Déchiffrement…'
    : (vaultExists() ? 'Déverrouiller' : 'Créer le coffre');
}

// =====================================================
// ÉCRAN COFFRE (DASHBOARD)
// =====================================================
function showVaultScreen() {
  qs('#lock-screen').classList.remove('visible');
  qs('#vault-screen').classList.add('visible');
  renderEntries();
  qs('#search-input').value = '';
}

function lockApp() {
  // Effacer toute trace en mémoire
  state.derivedKey = null;
  state.saltBytes = null;
  state.entries = [];
  state.revealed.clear();
  state.revealTimeouts.forEach(t => clearTimeout(t));
  state.revealTimeouts.clear();
  state.searchQuery = '';
  clearTimeout(state.autoLockTimer);

  qs('#vault-screen').classList.remove('visible');
  qs('#lock-screen').classList.add('visible');
  closeAllModals();
  setupLockScreen();
}

function bindVaultEvents() {
  // FAB d'ajout
  qs('#fab-add').addEventListener('click', () => openAddEntryModal());
  qs('#header-add').addEventListener('click', () => openAddEntryModal());

  // Settings (export / import / verrouiller)
  qs('#header-settings').addEventListener('click', () => openSettingsModal());

  // Recherche
  qs('#search-input').addEventListener('input', (e) => {
    state.searchQuery = e.target.value.toLowerCase().trim();
    renderEntries();
  });
}

function renderEntries() {
  const container = qs('#entries-list');
  const empty = qs('#empty-state');

  let list = state.entries;
  if (state.searchQuery) {
    list = list.filter(en =>
      (en.name || '').toLowerCase().includes(state.searchQuery) ||
      (en.username || '').toLowerCase().includes(state.searchQuery)
    );
  }

  if (list.length === 0) {
    container.innerHTML = '';
    empty.classList.remove('hidden');
    empty.querySelector('h2').textContent = state.searchQuery
      ? 'Aucun résultat'
      : 'Coffre vide';
    empty.querySelector('p').textContent = state.searchQuery
      ? 'Aucune entrée ne correspond à votre recherche.'
      : 'Appuyez sur le « + » pour ajouter votre premier identifiant Aypona OS.';
    return;
  }
  empty.classList.add('hidden');

  // Tri : nom A-Z
  const sorted = [...list].sort((a, b) => (a.name || '').localeCompare(b.name || ''));

  container.innerHTML = sorted.map((en, i) => renderEntryCard(en, i)).join('');

  // Brancher les actions (délégation simple)
  container.querySelectorAll('.entry-action').forEach(btn => {
    btn.addEventListener('click', (e) => {
      const action = btn.dataset.action;
      const id = btn.dataset.id;
      handleEntryAction(action, id);
    });
  });
}

function renderEntryCard(entry, idx) {
  const initial = (entry.name || '?').trim().charAt(0).toUpperCase();
  const isRevealed = state.revealed.has(entry.id);
  const pwDisplay = isRevealed
    ? escapeHtml(entry.password)
    : '••••••••••';
  const eyeIcon = isRevealed ? icon('eye-off') : icon('eye');
  const delay = `style="animation-delay: ${idx * 30}ms"`;

  return `
    <article class="entry-card" data-id="${entry.id}" ${delay}>
      <div class="entry-head">
        <div class="entry-icon">${escapeHtml(initial)}</div>
        <div class="entry-meta">
          <div class="entry-name">${escapeHtml(entry.name)}</div>
          <div class="entry-username">${escapeHtml(entry.username || '—')}</div>
        </div>
      </div>
      <div class="entry-password-row">
        <span class="pw ${isRevealed ? '' : 'masked'}">${pwDisplay}</span>
        <button class="entry-action" data-action="reveal" data-id="${entry.id}" aria-label="Révéler">
          ${eyeIcon}
        </button>
        <button class="entry-action" data-action="copy" data-id="${entry.id}" aria-label="Copier">
          ${icon('copy')}
        </button>
        <button class="entry-action danger" data-action="delete" data-id="${entry.id}" aria-label="Supprimer">
          ${icon('trash')}
        </button>
      </div>
    </article>
  `;
}

async function handleEntryAction(action, id) {
  resetAutoLockTimer();
  const entry = state.entries.find(e => e.id === id);
  if (!entry) return;

  if (action === 'reveal') {
    if (state.revealed.has(id)) {
      state.revealed.delete(id);
      const t = state.revealTimeouts.get(id);
      if (t) { clearTimeout(t); state.revealTimeouts.delete(id); }
    } else {
      state.revealed.add(id);
      const t = setTimeout(() => {
        state.revealed.delete(id);
        state.revealTimeouts.delete(id);
        renderEntries();
      }, REVEAL_DURATION_MS);
      state.revealTimeouts.set(id, t);
    }
    renderEntries();
  }

  if (action === 'copy') {
    try {
      await navigator.clipboard.writeText(entry.password);
      showToast('Mot de passe copié', 'success');
      // Effacement automatique du presse-papier
      setTimeout(async () => {
        try {
          const current = await navigator.clipboard.readText();
          if (current === entry.password) {
            await navigator.clipboard.writeText('');
          }
        } catch { /* permission refusée — pas grave */ }
      }, COPY_CLEAR_MS);
    } catch {
      showToast('Impossible de copier', 'error');
    }
  }

  if (action === 'delete') {
    if (confirm(`Supprimer l'entrée « ${entry.name} » ?\nCette action est irréversible.`)) {
      state.entries = state.entries.filter(e => e.id !== id);
      await persistVault();
      renderEntries();
      showToast('Entrée supprimée', 'success');
    }
  }
}

// =====================================================
// MODALES
// =====================================================
function bindModalEvents() {
  // Add modal
  qs('#add-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    await handleAddEntry();
  });
  qs('#close-add-modal').addEventListener('click', () => closeModal('#add-modal'));
  qs('#toggle-new-pw').addEventListener('click', () => togglePasswordVisibility('#new-password', '#toggle-new-pw'));
  qs('#generate-pw-btn').addEventListener('click', () => {
    qs('#new-password').value = generateStrongPassword(20);
    // S'assurer que le champ est visible pour qu'on voie le résultat
    qs('#new-password').type = 'text';
    qs('#toggle-new-pw').innerHTML = icon('eye-off');
  });

  // Backdrop & ESC
  qs('#modal-backdrop').addEventListener('click', closeAllModals);
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeAllModals();
  });

  // Settings modal
  qs('#close-settings-modal').addEventListener('click', () => closeModal('#settings-modal'));
  qs('#settings-export').addEventListener('click', handleExport);
  qs('#settings-import').addEventListener('click', () => qs('#vault-import-input').click());
  qs('#vault-import-input').addEventListener('change', handleImportInVault);
  qs('#settings-lock').addEventListener('click', () => {
    closeAllModals();
    lockApp();
  });
}

function openAddEntryModal() {
  qs('#new-name').value = '';
  qs('#new-username').value = '';
  qs('#new-password').value = '';
  qs('#new-password').type = 'password';
  qs('#toggle-new-pw').innerHTML = icon('eye');
  qs('#add-error').textContent = '';
  openModal('#add-modal');
  setTimeout(() => qs('#new-name').focus(), 350);
}

function openSettingsModal() { openModal('#settings-modal'); }

function openModal(selector) {
  qs('#modal-backdrop').classList.add('visible');
  qs(selector).classList.add('visible');
  document.body.style.overflow = 'hidden';
}

function closeModal(selector) {
  qs(selector).classList.remove('visible');
  // Si plus aucune modale ouverte, masquer le backdrop
  setTimeout(() => {
    if (!document.querySelector('.modal.visible')) {
      qs('#modal-backdrop').classList.remove('visible');
      document.body.style.overflow = '';
    }
  }, 50);
}

function closeAllModals() {
  document.querySelectorAll('.modal.visible').forEach(m => m.classList.remove('visible'));
  qs('#modal-backdrop').classList.remove('visible');
  document.body.style.overflow = '';
}

async function handleAddEntry() {
  resetAutoLockTimer();
  const name = qs('#new-name').value.trim();
  const username = qs('#new-username').value.trim();
  const password = qs('#new-password').value;
  const errorEl = qs('#add-error');

  if (!name) { errorEl.textContent = 'Le nom du service est requis.'; return; }
  if (!password) { errorEl.textContent = 'Le mot de passe est requis.'; return; }

  const entry = {
    id: generateId(),
    name,
    username,
    password,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
  state.entries.push(entry);

  try {
    await persistVault();
    closeModal('#add-modal');
    renderEntries();
    showToast('Identifiant ajouté', 'success');
  } catch (err) {
    // Rollback en cas d'échec de persistance
    state.entries = state.entries.filter(e => e.id !== entry.id);
    errorEl.textContent = "Erreur lors de l'enregistrement chiffré.";
  }
}

// =====================================================
// EXPORT / IMPORT
// =====================================================
function handleExport() {
  try {
    downloadVaultExport();
    showToast('Coffre exporté (chiffré)', 'success');
    closeModal('#settings-modal');
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function handleImportInVault(e) {
  const file = e.target.files[0];
  if (!file) return;

  const ok = confirm(
    "Importer un coffre va remplacer le coffre actuel sur cet appareil.\n" +
    "Vous devrez le déverrouiller avec le mot de passe maître associé à l'export.\n\n" +
    "Continuer ?"
  );
  if (!ok) { e.target.value = ''; return; }

  try {
    await importVaultFile(file);
    showToast('Coffre importé. Re-déverrouillage requis.', 'success');
    closeAllModals();
    lockApp(); // on force le re-déverrouillage avec le mot de passe d'origine
  } catch (err) {
    showToast(err.message, 'error');
  } finally {
    e.target.value = '';
  }
}

// =====================================================
// PERSISTANCE CHIFFRÉE
// =====================================================
/** Re-chiffre l'intégralité des entrées et écrit le coffre. */
async function persistVault() {
  if (!state.derivedKey) throw new Error('Coffre verrouillé.');
  const plaintext = JSON.stringify({ entries: state.entries });
  const encrypted = await encryptData(plaintext, state.derivedKey);
  const current = getVault();
  saveVault(updateVaultPayload(current, encrypted));
}

// =====================================================
// AUTO-LOCK
// =====================================================
function bindActivityListeners() {
  ['mousemove', 'keydown', 'click', 'touchstart'].forEach(evt => {
    document.addEventListener(evt, () => {
      if (state.derivedKey) resetAutoLockTimer();
    }, { passive: true });
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && state.derivedKey) {
      // Optionnel : on pourrait verrouiller direct au passage en arrière-plan.
      // Ici on laisse seulement le timer normal courir.
    }
  });
}

function resetAutoLockTimer() {
  clearTimeout(state.autoLockTimer);
  state.autoLockTimer = setTimeout(() => {
    if (state.derivedKey) {
      lockApp();
      showToast('Coffre verrouillé (inactivité)', 'success');
    }
  }, AUTO_LOCK_MS);
}

// =====================================================
// UTILITAIRES UI
// =====================================================
function qs(sel) { return document.querySelector(sel); }

function escapeHtml(str) {
  return String(str ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function generateId() {
  if (crypto.randomUUID) return crypto.randomUUID();
  return 'id-' + Math.random().toString(36).slice(2) + Date.now().toString(36);
}

function generateStrongPassword(length = 20) {
  const charset = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789!@#$%^&*()_+-=[]{}|;:,.<>?';
  const arr = new Uint32Array(length);
  crypto.getRandomValues(arr);
  let pw = '';
  for (let i = 0; i < length; i++) pw += charset[arr[i] % charset.length];
  return pw;
}

function togglePasswordVisibility(inputSel, btnSel) {
  const input = qs(inputSel);
  const btn = qs(btnSel);
  const isPw = input.type === 'password';
  input.type = isPw ? 'text' : 'password';
  btn.innerHTML = isPw ? icon('eye-off') : icon('eye');
}

function showToast(message, type = '') {
  const container = qs('#toast-container');
  const toast = document.createElement('div');
  toast.className = `toast ${type}`;
  const sym = type === 'success' ? icon('check') : type === 'error' ? icon('alert') : '';
  toast.innerHTML = `${sym}<span>${escapeHtml(message)}</span>`;
  container.appendChild(toast);
  setTimeout(() => {
    toast.classList.add('toast-out');
    setTimeout(() => toast.remove(), 300);
  }, 2400);
}

// =====================================================
// ICÔNES SVG (style iOS / Lucide-like)
// =====================================================
function icon(name) {
  const icons = {
    eye: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7z"/><circle cx="12" cy="12" r="3"/></svg>`,
    'eye-off': `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-10-7-10-7a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 10 7 10 7a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"/><line x1="2" y1="2" x2="22" y2="22"/></svg>`,
    copy: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>`,
    trash: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>`,
    plus: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>`,
    settings: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>`,
    search: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>`,
    close: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>`,
    check: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>`,
    alert: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>`,
    download: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>`,
    upload: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>`,
    lock: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>`,
    chevron: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6"/></svg>`,
    sparkle: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l1.9 5.8L20 11l-6.1 2.2L12 19l-1.9-5.8L4 11l6.1-2.2z"/></svg>`,
    folder: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/></svg>`,
    shield: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>`,
  };
  return icons[name] || '';
}

// Exposer pour le HTML inline (icônes dans les boutons définis en HTML)
window.aypIcon = icon;
