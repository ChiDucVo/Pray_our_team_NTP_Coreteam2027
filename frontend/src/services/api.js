import { executeLocalAction } from './localStoreBackend.js';

const STORAGE_KEYS = {
  GAS_URL: 'pray_team_gas_url',
  TOKEN: 'pray_team_session_token',
  REMEMBERED_ACCOUNT: 'pray_team_remembered_account',
  THEME: 'pray_team_theme',
};

export const DEFAULT_GAS_API_URL =
  'https://script.google.com/macros/s/AKfycbwMXVr2JlohKB7VxBmNb4vj-l2Sk1YQUjsmKVU5cWWeEWyLGcR0UcfkYvgjMfbC97wcbQ/exec';

export function getGasApiUrl() {
  if (typeof window !== 'undefined') {
    const params = new URLSearchParams(window.location.search);
    const paramUrl = params.get('api');
    if (paramUrl === 'local') {
      localStorage.setItem(STORAGE_KEYS.GAS_URL, 'local');
      return '';
    }
    if (paramUrl && paramUrl.startsWith('https://script.google.com/')) {
      localStorage.setItem(STORAGE_KEYS.GAS_URL, paramUrl.trim());
    }
    const stored = localStorage.getItem(STORAGE_KEYS.GAS_URL);
    if (stored === 'local') return '';
    if (stored) return stored;
  }
  return import.meta.env.VITE_GAS_API_URL || DEFAULT_GAS_API_URL;
}

export function setGasApiUrl(url) {
  const cleaned = String(url || '').trim();
  if (!cleaned) {
    localStorage.setItem(STORAGE_KEYS.GAS_URL, 'local');
  } else if (cleaned === 'default') {
    localStorage.removeItem(STORAGE_KEYS.GAS_URL);
  } else {
    localStorage.setItem(STORAGE_KEYS.GAS_URL, cleaned);
  }
}

export function getStoredToken() {
  return localStorage.getItem(STORAGE_KEYS.TOKEN) || '';
}

export function setStoredToken(token) {
  if (token) localStorage.setItem(STORAGE_KEYS.TOKEN, token);
  else localStorage.removeItem(STORAGE_KEYS.TOKEN);
}

export function getRememberedAccount() {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.REMEMBERED_ACCOUNT);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function saveRememberedAccount(username, password, remember) {
  if (!remember) {
    localStorage.removeItem(STORAGE_KEYS.REMEMBERED_ACCOUNT);
    return;
  }
  localStorage.setItem(
    STORAGE_KEYS.REMEMBERED_ACCOUNT,
    JSON.stringify({ username, password })
  );
}

export function getStoredTheme() {
  return localStorage.getItem(STORAGE_KEYS.THEME) || 'light';
}

export function setStoredTheme(theme) {
  localStorage.setItem(STORAGE_KEYS.THEME, theme);
}

export async function callApi(action, payload = {}, overrideGasUrl) {
  const gasUrl = overrideGasUrl !== undefined ? overrideGasUrl : getGasApiUrl();
  const token = getStoredToken();

  if (!gasUrl) {
    const res = await executeLocalAction(action, token, payload);
    if (!res.ok) throw new Error(res.error || 'Có lỗi xảy ra.');
    return res;
  }

  const response = await fetch(gasUrl, {
    method: 'POST',
    headers: {
      // text/plain avoids CORS preflight OPTIONS which Google Apps Script does not handle
      'Content-Type': 'text/plain;charset=utf-8',
    },
    body: JSON.stringify({ action, token, payload }),
  });

  if (!response.ok) {
    throw new Error(`Không kết nối được Google Apps Script (HTTP ${response.status}).`);
  }

  const data = await response.json();
  if (!data.ok) {
    throw new Error(data.error || 'Máy chủ Apps Script trả về lỗi.');
  }
  return data;
}
