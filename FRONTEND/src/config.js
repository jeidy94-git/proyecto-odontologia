/* ==========================================================================
   config.js — Configuración del cliente. Se carga ANTES que services/api.js en todas las páginas.
   Sin secretos: solo URLs públicas. Los valores por defecto son los de FRONTEND/.env.example.

   El frontend es HTML/CSS/JS sin empaquetador, así que el navegador no lee .env: para otro
   backend, cambia API_URL aquí o defínelo antes de este script:
     <script>window.DC_API_URL = 'http://192.168.1.10:3000/api'</script>
   (tests/e2e/server.mjs lo hace con la variable de entorno API_URL).
   ========================================================================== */
window.DC_CONFIG = Object.freeze({
  /** Backend Express (backend/): todas las rutas cuelgan de /api. */
  API_URL: window.DC_API_URL || 'http://localhost:3000/api',
  /** Spec 013: festivos públicos de Nager.Date → GET {FESTIVOS_URL}/{año}/{PAIS} */
  FESTIVOS_URL: 'https://date.nager.at/api/v3/PublicHolidays',
  PAIS: 'CO',
});
