/**
 * Ayudas compartidas por Planificación, Preparación del Área y Siembra
 * (PlanCampaniaService, PreparacionService, SiembraService).
 */
'use strict';

class ErrorProduccion extends Error {
    constructor(status, message) { super(message); this.status = status; }
}

const texto = (v, max = 150) => (v === undefined || v === null ? null : String(v).trim().slice(0, max) || null);
const numero = (v) => (v === '' || v === null || v === undefined || isNaN(Number(v)) ? null : Number(v));
const entero = (v) => { const n = parseInt(v, 10); return Number.isInteger(n) ? n : null; };
const fechaValida = (v) => (v && /^\d{4}-\d{2}-\d{2}$/.test(String(v).slice(0, 10)) ? String(v).slice(0, 10) : null);
const iso = (d) => (d instanceof Date ? d.toLocaleDateString('en-CA') : (d ? String(d).slice(0, 10) : null));
const hoyBolivia = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/La_Paz' });
const sumarDias = (f, dias) => { const d = new Date(f + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + dias); return d.toISOString().slice(0, 10); };
const diasEntre = (desde, hasta) => Math.round((Date.parse(hasta + 'T12:00:00Z') - Date.parse(desde + 'T12:00:00Z')) / 86400000);
const si = (v) => v === true || v === 'true' || v === 'on' || v === 1 || v === '1';
const n2 = (v) => Math.round(Number(v || 0) * 100) / 100;

/** Ciclo por cultivo cuando la variedad no tiene uno propio (los mismos del Calendario agrícola) */
const CICLO_CULTIVO = { soya: 120, maiz: 105, 'maíz': 105, girasol: 115, sorgo: 100, trigo: 140, arroz: 150, 'caña': 365, chia: 110, 'chía': 110, frejol: 90, 'frijol': 90 };
const cicloDeCultivo = (cultivo) => CICLO_CULTIVO[String(cultivo || '').trim().toLowerCase()] || 120;

module.exports = { ErrorProduccion, texto, numero, entero, fechaValida, iso, hoyBolivia, sumarDias, diasEntre, si, n2, cicloDeCultivo };
