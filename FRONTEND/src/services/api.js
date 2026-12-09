import { APP_CONFIG } from '../config.js';

export function getToken() {
  return sessionStorage.getItem(APP_CONFIG.tokenKey) || localStorage.getItem(APP_CONFIG.tokenKey) || '';
}

export function setSession(token, user) {
  if (token) sessionStorage.setItem(APP_CONFIG.tokenKey, token);
  if (user) sessionStorage.setItem(APP_CONFIG.userKey, JSON.stringify(user));
}

export function clearSession() {
  sessionStorage.removeItem(APP_CONFIG.tokenKey);
  sessionStorage.removeItem(APP_CONFIG.userKey);
  localStorage.removeItem(APP_CONFIG.tokenKey);
  localStorage.removeItem(APP_CONFIG.userKey);
}

export function getCurrentUser() {
  try {
    const raw = sessionStorage.getItem(APP_CONFIG.userKey);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export async function apiRequest(endpoint, { method = 'GET', body = null, params = null } = {}) {
  const url = new URL(`${APP_CONFIG.apiBaseUrl}${endpoint.startsWith('/') ? endpoint : `/${endpoint}`}`);

  if (params && typeof params === 'object') {
    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== '') {
        url.searchParams.set(key, String(value));
      }
    });
  }

  const headers = { 'Content-Type': 'application/json' };
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;

  const response = await fetch(url.toString(), {
    method,
    headers,
    body: body ? JSON.stringify(body) : null,
  });

  if (response.status === 401 || response.status === 403) {
    clearSession();
    const err = new Error(response.status === 401 ? 'Sesión expirada o no autenticada.' : 'No tienes permisos para esta acción.');
    err.status = response.status;
    throw err;
  }

  let payload = null;
  const contentType = response.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    payload = await response.json();
  } else {
    const text = await response.text();
    payload = text ? { message: text } : null;
  }

  if (!response.ok) {
    const err = new Error(payload?.message || payload?.error || `Error HTTP ${response.status}`);
    err.status = response.status;
    err.payload = payload;
    throw err;
  }

  return payload;
}

export async function fetchColombiaHolidays(year = new Date().getFullYear(), countryCode = APP_CONFIG.defaultCountry) {
  const endpoint = `${APP_CONFIG.holidaysApiUrl}/${year}/${countryCode}`;
  const response = await fetch(endpoint);
  if (!response.ok) {
    throw new Error(`No fue posible consultar festivos (${response.status})`);
  }
  return response.json();
}
