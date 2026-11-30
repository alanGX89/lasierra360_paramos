/**
 * ═══════════════════════════════════════════════════════════════════════════════
 * CALENDARIO NOTIFICADOR — LaSierra360 ERP
 * Scheduler diario que verifica cosechas próximas y envía push notifications
 * ═══════════════════════════════════════════════════════════════════════════════
 */

const cron = require('node-cron');
const db   = require('../config/database');

// Ciclos de cultivo en días desde la siembra
const CICLOS_CULTIVO = {
    soya:    { total: 120, nombre: 'Soya',           icono: '🌿' },
    maiz:    { total: 105, nombre: 'Maíz',            icono: '🌽' },
    girasol: { total: 115, nombre: 'Girasol',         icono: '🌻' },
    sorgo:   { total: 100, nombre: 'Sorgo',           icono: '🌾' },
    trigo:   { total: 140, nombre: 'Trigo',           icono: '🌾' },
    arroz:   { total: 150, nombre: 'Arroz',           icono: '🍚' },
    'caña':  { total: 365, nombre: 'Caña de Azúcar',  icono: '🎋' },
    otro:    { total: 120, nombre: 'Cultivo',         icono: '🌱' },
};

class CalendarioNotificador {
    constructor(notificacionService) {
        this.notificacionService = notificacionService;
        this._task = null;
    }

    /**
     * Inicia el cron job — se ejecuta todos los días a las 7:00 AM
     */
    iniciar() {
        // Todos los días a las 7:00 AM (zona horaria Bolivia UTC-4)
        this._task = cron.schedule('0 7 * * *', async () => {
            console.log('\n📅 [CalendarioNotificador] Verificando cosechas del día...');
            try {
                await this.verificarCosechasManana();
                await this.verificarFasesProximas();
            } catch (err) {
                console.error('[CalendarioNotificador] Error en verificación diaria:', err.message);
            }
        }, { timezone: 'America/La_Paz' });

        console.log('   ✓ CalendarioNotificador iniciado — verifica cosechas diariamente a las 7:00 AM');
    }

    detener() {
        if (this._task) this._task.stop();
    }

    /**
     * Calcula la fecha estimada de cosecha para un lote
     */
    _calcularFechaCosecha(fechaSiembra, cultivo) {
        const ciclo = CICLOS_CULTIVO[cultivo?.toLowerCase()] || CICLOS_CULTIVO.otro;
        const fecha = new Date(fechaSiembra);
        fecha.setDate(fecha.getDate() + ciclo.total);
        return { fecha, ciclo };
    }

    /**
     * Verifica lotes cuya cosecha es mañana y envía notificaciones push
     */
    async verificarCosechasManana() {
        const lotes = await this._obtenerLotesConSiembra();
        if (!lotes.length) return;

        const manana = new Date();
        manana.setDate(manana.getDate() + 1);
        manana.setHours(0, 0, 0, 0);

        const cosechasManana = [];

        for (const lote of lotes) {
            const meta = lote.metadatos || {};
            if (!meta.fecha_siembra || !meta.cultivo) continue;

            const { fecha, ciclo } = this._calcularFechaCosecha(meta.fecha_siembra, meta.cultivo);
            fecha.setHours(0, 0, 0, 0);

            if (fecha.getTime() === manana.getTime()) {
                cosechasManana.push({ lote, ciclo, meta });
            }
        }

        if (!cosechasManana.length) {
            console.log('   ℹ️  Sin cosechas programadas para mañana.');
            return;
        }

        console.log(`   🌾 ${cosechasManana.length} cosecha(s) para mañana — enviando notificaciones...`);

        for (const { lote, ciclo, meta } of cosechasManana) {
            const payload = {
                title: `${ciclo.icono} Cosecha mañana — ${lote.nombre}`,
                body:  `El lote "${lote.nombre}" (${ciclo.nombre}) alcanza su cosecha estimada mañana. Área: ${meta.area_ha || '—'} ha.`,
                url:   '/erp#calendario',
                icon:  '/frontend/images/icon-192.png',
                badge: '/frontend/images/badge-72.png',
                data: {
                    tipo:    'cosecha_proxima',
                    loteId:  lote.id,
                    cultivo: meta.cultivo,
                }
            };

            // Notificar a gerente y técnico responsable
            await this.notificacionService.enviarARol('gerente', payload).catch(console.error);
            await this.notificacionService.enviarARol('tecnico', payload).catch(console.error);
        }
    }

    /**
     * Notifica cuando una fase agronómica inicia mañana (floración, maduración)
     */
    async verificarFasesProximas() {
        const lotes = await this._obtenerLotesConSiembra();
        if (!lotes.length) return;

        const manana = new Date();
        manana.setDate(manana.getDate() + 1);
        manana.setHours(0, 0, 0, 0);

        const FASES_CRITICAS = {
            floracion:  { offset: 0.65, label: 'Floración',  icono: '🌸', tip: 'Período crítico de polinización.' },
            maduracion: { offset: 0.85, label: 'Maduración', icono: '🌾', tip: 'Controlar humedad y plagas.' },
        };

        for (const lote of lotes) {
            const meta = lote.metadatos || {};
            if (!meta.fecha_siembra || !meta.cultivo) continue;

            const ciclo = CICLOS_CULTIVO[meta.cultivo?.toLowerCase()] || CICLOS_CULTIVO.otro;
            const siembra = new Date(meta.fecha_siembra);

            for (const [fase, info] of Object.entries(FASES_CRITICAS)) {
                const diasFase = Math.round(ciclo.total * info.offset);
                const fechaFase = new Date(siembra);
                fechaFase.setDate(fechaFase.getDate() + diasFase);
                fechaFase.setHours(0, 0, 0, 0);

                if (fechaFase.getTime() === manana.getTime()) {
                    const payload = {
                        title: `${info.icono} ${info.label} mañana — ${lote.nombre}`,
                        body:  `El lote "${lote.nombre}" entra en fase de ${info.label.toLowerCase()} mañana. ${info.tip}`,
                        url:   '/erp#calendario',
                    };
                    await this.notificacionService.enviarARol('gerente', payload).catch(console.error);
                    await this.notificacionService.enviarARol('tecnico', payload).catch(console.error);
                }
            }
        }
    }

    /**
     * Ejecuta la verificación manual (para testing o trigger desde API)
     * @returns {Object} resumen de lotes verificados
     */
    async ejecutarManual() {
        await this.verificarCosechasManana();
        await this.verificarFasesProximas();
        return { ok: true, ejecutadoEn: new Date().toISOString() };
    }

    async _obtenerLotesConSiembra() {
        try {
            const result = await db.query(`
                SELECT id, nombre, proyecto_id, metadatos, geometria
                FROM lotes_mapa
                WHERE metadatos->>'fecha_siembra' IS NOT NULL
                  AND metadatos->>'cultivo'       IS NOT NULL
                ORDER BY nombre
            `);
            return result.rows.map(r => {
                const geo = r.geometria;
                let centroide = null;
                try {
                    const g = typeof geo === 'string' ? JSON.parse(geo) : geo;
                    if (g && g.coordinates && g.coordinates[0]) {
                        const ring = g.coordinates[0];
                        centroide = [
                            ring.reduce((s, c) => s + c[0], 0) / ring.length,
                            ring.reduce((s, c) => s + c[1], 0) / ring.length
                        ];
                    }
                } catch {}
                return { ...r, metadatos: r.metadatos || {}, centroide };
            });
        } catch (e) {
            console.error('[CalendarioNotificador] Error consultando lotes:', e.message);
            return [];
        }
    }
}

module.exports = CalendarioNotificador;
