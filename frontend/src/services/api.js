import { executeLocalAction } from './localStoreBackend.js';

const STORAGE_KEYS = {
  DEV_GAS_URL: 'pray_team_dev_gas_url',
  LEGACY_GAS_URL: 'pray_team_gas_url',
  LEGACY_REMEMBERED_PWD: 'pray_team_remembered_account',
  TOKEN: 'pray_team_session_token',
  THEME: 'pray_team_theme',
  COMPOSER_DRAFT_PREFIX: 'pray_team_composer_draft_',
};

// Trusted production deployment URL (can be overridden at build time via VITE_GAS_API_URL)
export const TRUSTED_PROD_GAS_URL =
  import.meta.env?.VITE_GAS_API_URL ||
  'https://script.google.com/macros/s/AKfycbwMXVr2JlohKB7VxBmNb4vj-l2Sk1YQUjsmKVU5cWWeEWyLGcR0UcfkYvgjMfbC97wcbQ/exec';

export function isProductionBuild() {
  return Boolean(import.meta.env?.PROD);
}

/**
 * Security (Mục 20):
 * - Production build NEVER reads ?api= or localStorage to change backend URL, and NEVER falls back to Local Demo.
 * - Dev/test builds allow ?api=... / localStorage for pointing at a TEST GAS Web App or Local Demo.
 */
export function getGasApiUrl() {
  if (isProductionBuild()) {
    return TRUSTED_PROD_GAS_URL;
  }

  if (typeof window !== 'undefined') {
    const params = new URLSearchParams(window.location.search);
    const paramUrl = params.get('api');
    if (paramUrl === 'local') {
      localStorage.setItem(STORAGE_KEYS.DEV_GAS_URL, 'local');
      return '';
    }
    if (paramUrl && paramUrl.startsWith('https://script.google.com/')) {
      localStorage.setItem(STORAGE_KEYS.DEV_GAS_URL, paramUrl.trim());
    }
    const stored = localStorage.getItem(STORAGE_KEYS.DEV_GAS_URL);
    if (stored === 'local') return '';
    if (stored) return stored;
  }

  return import.meta.env.VITE_GAS_API_URL || '';
}

export function setDevGasApiUrl(url) {
  if (isProductionBuild()) return;
  const cleaned = String(url || '').trim();
  if (!cleaned) {
    localStorage.setItem(STORAGE_KEYS.DEV_GAS_URL, 'local');
  } else {
    localStorage.setItem(STORAGE_KEYS.DEV_GAS_URL, cleaned);
  }
}

export function clearLegacyInsecureStorage() {
  if (typeof window === 'undefined') return;
  try {
    // Mục 20: Never store plaintext passwords in localStorage
    localStorage.removeItem(STORAGE_KEYS.LEGACY_REMEMBERED_PWD);
    if (isProductionBuild()) {
      localStorage.removeItem(STORAGE_KEYS.LEGACY_GAS_URL);
      localStorage.removeItem(STORAGE_KEYS.DEV_GAS_URL);
    }
  } catch {
    // Ignore storage errors
  }
}

export function getStoredToken() {
  if (typeof window === 'undefined') return '';
  const tok = localStorage.getItem(STORAGE_KEYS.TOKEN) || '';
  if (tok === '[object Object]') {
    localStorage.removeItem(STORAGE_KEYS.TOKEN);
    return '';
  }
  return tok;
}

export function setStoredToken(token) {
  if (typeof window === 'undefined') return;
  if (typeof token === 'string' && token && token !== '[object Object]') {
    localStorage.setItem(STORAGE_KEYS.TOKEN, token);
  } else {
    localStorage.removeItem(STORAGE_KEYS.TOKEN);
  }
}

export function saveComposerDraftLocal(userId, draftObj) {
  if (typeof window === 'undefined' || !userId) return;
  try {
    localStorage.setItem(
      `${STORAGE_KEYS.COMPOSER_DRAFT_PREFIX}${userId}`,
      JSON.stringify(draftObj)
    );
  } catch {
    // Ignore
  }
}

export function loadComposerDraftLocal(userId) {
  if (typeof window === 'undefined' || !userId) return null;
  try {
    const raw = localStorage.getItem(`${STORAGE_KEYS.COMPOSER_DRAFT_PREFIX}${userId}`);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function clearComposerDraftLocal(userId) {
  if (typeof window === 'undefined' || !userId) return;
  try {
    localStorage.removeItem(`${STORAGE_KEYS.COMPOSER_DRAFT_PREFIX}${userId}`);
  } catch {
    // Ignore
  }
}

export function clearAllAccountScopedLocalData(userId) {
  setStoredToken('');
  if (userId) clearComposerDraftLocal(userId);
}

export function getStoredTheme() {
  if (typeof window === 'undefined') return 'light';
  return localStorage.getItem(STORAGE_KEYS.THEME) || 'light';
}

export function setStoredTheme(theme) {
  if (typeof window === 'undefined') return;
  localStorage.setItem(STORAGE_KEYS.THEME, theme);
}

export function createMutationId() {
  const rand = Math.random().toString(36).slice(2, 10);
  return `mut_${Date.now().toString(36)}_${rand}`;
}

let _lastOutboxKickTs = 0;

/**
 * Fires asynchronous Web Push outbox dispatch in background after a committed mutation.
 * Never blocks UI interaction or primary mutation calls.
 */
export function kickPushOutboxDispatch({ delayMs = 0, force = false } = {}) {
  const now = Date.now();
  if (!force && !delayMs && now - _lastOutboxKickTs < 1200) {
    return Promise.resolve({ skippedDebounce: true });
  }
  _lastOutboxKickTs = now;
  const payload = delayMs > 0 ? { delayMs } : {};
  return callApi('processPushOutbox', payload, { background: true }).catch(() => ({
    skippedError: true,
  }));
}

function maybeKickOutbox(action, result) {
  if (result && result.pushQueued && action !== 'processPushOutbox' && action !== 'sendTestPush') {
    setTimeout(() => {
      kickPushOutboxDispatch();
    }, 0);
  }
}

export async function callApi(action, payload = {}, options = {}) {
  const gasUrl = options.overrideGasUrl !== undefined ? options.overrideGasUrl : getGasApiUrl();
  const token = options.token !== undefined ? options.token : getStoredToken();
  const timeoutMs = options.timeoutMs || 30000;

  if (!gasUrl) {
    if (isProductionBuild()) {
      const cfgErr = new Error(
        'Lỗi cấu hình Production: Thiếu VITE_GAS_API_URL tin cậy. Không thể kết nối máy chủ.'
      );
      cfgErr.code = 'MISSING_CONFIG';
      throw cfgErr;
    }
    const res = await executeLocalAction(action, token, payload);
    if (!res.ok) {
      const err = new Error(res.error || 'Có lỗi xảy ra.');
      err.code = res.code || 'APP_ERROR';
      throw err;
    }
    return res;
  }

  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;

  try {
    const response = await fetch(gasUrl, {
      method: 'POST',
      headers: {
        // text/plain avoids CORS preflight OPTIONS which Google Apps Script does not handle
        'Content-Type': 'text/plain;charset=utf-8',
      },
      body: JSON.stringify({ action, token, payload }),
      signal: controller ? controller.signal : undefined,
    });

    if (!response.ok) {
      const httpErr = new Error(`Không kết nối được Google Apps Script (HTTP ${response.status}).`);
      httpErr.code = 'NETWORK_HTTP_ERROR';
      throw httpErr;
    }

    const data = await response.json();
    if (!data.ok) {
      const apiErr = new Error(data.error || 'Máy chủ Apps Script trả về lỗi.');
      apiErr.code = data.code || 'API_ERROR';
      apiErr.minAppVersion = data.minAppVersion || '';
      const retryCount = Number(options._retryCount || 0);
      const isBusyRetryable =
        !options.noAutoRetry &&
        Boolean(payload?.clientMutationId) &&
        retryCount < 2 &&
        (apiErr.code === 'BUSY' || /quá lâu|đang bận/i.test(apiErr.message));
      if (isBusyRetryable) {
        const delay = (retryCount === 0 ? 800 : 1800) + Math.floor(Math.random() * 600);
        await new Promise((r) => setTimeout(r, delay));
        return callApi(action, payload, { ...options, _retryCount: retryCount + 1 });
      }
      throw apiErr;
    }
    maybeKickOutbox(action, data);
    return data;
  } catch (err) {
    if (err.name === 'AbortError') {
      const timeoutErr = new Error('Kết nối máy chủ bị quá thời gian. Vui lòng thử lại.');
      timeoutErr.code = 'TIMEOUT';
      throw timeoutErr;
    }
    throw err;
  } finally {
    if (timer) clearTimeout(timer);
  }
}
