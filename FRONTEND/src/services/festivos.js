/* ==========================================================================
   services/festivos.js — Festivos públicos (spec 013-festivos-nager-date).
   Script clásico: expone `window.DC.festivos`. Va después de config.js y services/api.js.

   GET {FESTIVOS_URL}/{año}/{PAIS} → [{ date: 'AAAA-MM-DD', localName, name, countryCode, types }]
   - La URL y el país salen de config.js (RF-FES-02), no de las páginas.
   - Se usa la fecha `date` que devuelve la API (ya trasladada por Ley Emiliani).
   - Caché por año en sessionStorage durante la sesión (RF-FES-06): no se repite la llamada.
   - Arreglo vacío = año sin festivos (no es error). Error de red o HTTP → se rechaza la promesa
     y la pantalla sigue sin festivos (RF-FES-05).
   - La petición no lleva token ni datos del usuario.
   ========================================================================== */
(() => {
  'use strict';

  const URL_BASE = window.DC_CONFIG?.FESTIVOS_URL ?? 'https://date.nager.at/api/v3/PublicHolidays';
  const PAIS = window.DC_CONFIG?.PAIS ?? 'CO';
  const clave = (anio) => `dc_festivos_${PAIS}_${anio}`;
  const pendientes = new Map(); // año → promesa (dos pantallas que piden el mismo año comparten la llamada)

  /** Festivos de un año: Map('AAAA-MM-DD' → nombre local). */
  function delAnio(anio) {
    const guardado = sessionStorage.getItem(clave(anio));
    if (guardado) {
      try {
        return Promise.resolve(new Map(JSON.parse(guardado)));
      } catch {
        sessionStorage.removeItem(clave(anio));
      }
    }
    if (!pendientes.has(anio)) {
      const promesa = fetch(`${URL_BASE}/${anio}/${PAIS}`, { headers: { Accept: 'application/json' } })
        .catch(() => {
          throw new Error('No se pudieron consultar los festivos (sin conexión con Nager.Date).');
        })
        .then(async (r) => {
          if (!r.ok) throw new Error(`No se pudieron consultar los festivos (Nager.Date respondió ${r.status}).`);
          const texto = await r.text();
          const lista = texto ? JSON.parse(texto) : [];
          if (!Array.isArray(lista)) throw new Error('No se pudieron consultar los festivos (respuesta inesperada).');
          const mapa = new Map(lista.filter((f) => f?.date).map((f) => [String(f.date).slice(0, 10), f.localName || f.name]));
          sessionStorage.setItem(clave(anio), JSON.stringify([...mapa]));
          return mapa;
        })
        .finally(() => pendientes.delete(anio));
      pendientes.set(anio, promesa);
    }
    return pendientes.get(anio);
  }

  /** Festivos de varios años juntos (p. ej. una semana que cruza de diciembre a enero). */
  async function deAnios(...anios) {
    const mapas = await Promise.all([...new Set(anios.map(Number))].map(delAnio));
    return new Map(mapas.flatMap((m) => [...m]));
  }

  /** ¿Ese año ya está en la caché de la sesión? (para no repintar sin necesidad) */
  const enCache = (anio) => sessionStorage.getItem(clave(anio)) !== null;

  window.DC = Object.assign(window.DC || {}, { festivos: { delAnio, deAnios, enCache, PAIS } });
})();
