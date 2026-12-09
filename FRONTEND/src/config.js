const metaEnv = typeof import.meta !== 'undefined' && import.meta.env ? import.meta.env : {};
const globalCfg = typeof window !== 'undefined' && window.__DENTALCARE_CONFIG__ ? window.__DENTALCARE_CONFIG__ : {};

export const APP_CONFIG = {
  apiBaseUrl: globalCfg.apiBaseUrl || metaEnv.VITE_API_BASE_URL || 'http://localhost:3000/api/v1',
  holidaysApiUrl: globalCfg.holidaysApiUrl || metaEnv.VITE_HOLIDAYS_API_URL || 'https://date.nager.at/api/v3/PublicHolidays',
  defaultCountry: globalCfg.defaultCountry || metaEnv.VITE_DEFAULT_COUNTRY || 'CO',
  tokenKey: 'dentalcare_token',
  userKey: 'dentalcare_user',
};
