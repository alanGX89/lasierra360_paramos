-- ═══════════════════════════════════════════════════════════════════════════════
-- SEED DE PRUEBA: Nota de Salida real, folio 73 (Río Verde)
-- Fuente: SALIDA_PRODUCTOS_73.jpeg (SP-INV-26-73)
--
-- Crea la OA + NS entregada con los 8 productos exactos del papel, para que
-- desde "Nuevo Descargo" se pueda hacer el Descargo (y probar la Devolución
-- automática si se aplica menos de lo que salió aquí). Idempotente: se puede
-- correr de nuevo sin duplicar nada.
-- ═══════════════════════════════════════════════════════════════════════════════

DO $$
DECLARE
    v_orden_id INTEGER;
    v_ns_id INTEGER;
BEGIN
    INSERT INTO ordenes (
        numero_orden, fecha_orden, hora_orden, fecha_ejecucion,
        propiedad, campania, tecnico, cultivo, variedad,
        autoriza, area_total, estado, fecha_aprobacion
    ) VALUES (
        'OA-26-0073', '2026-08-26', '15:00', '2026-08-26',
        'RIO VERDE', 'INVIERNO', 'EDWIN MEJIA', 'SOYA', 'SW 4864',
        'Ricardo', 73, 'aprobada', NOW()
    )
    ON CONFLICT (numero_orden) DO UPDATE SET estado = 'aprobada'
    RETURNING id INTO v_orden_id;

    INSERT INTO notas_salida (
        numero_ns, orden_aplicacion_id, numero_oa,
        fecha_emision, fecha_despacho, fecha_entrega,
        despachado_por, recibido_por, estado
    ) VALUES (
        'SP-INV-26-73', v_orden_id, 'OA-26-0073',
        '2026-08-26', '2026-08-26 15:30:00-04', '2026-08-26 15:30:00-04',
        'Bodega Rio Verde', 'Edwin Mejia', 'entregada'
    )
    ON CONFLICT (numero_ns) DO UPDATE SET estado = 'entregada'
    RETURNING id INTO v_ns_id;

    -- Limpia items previos por si se vuelve a correr el seed
    DELETE FROM notas_salida_items WHERE nota_salida_id = v_ns_id;

    INSERT INTO notas_salida_items (nota_salida_id, producto_nombre, cantidad_solicitada, cantidad_despachada, unidad)
    VALUES
        (v_ns_id, 'VIGILANT',    22,   22,   'L'),
        (v_ns_id, 'ALGA 300',    21,   21,   'L'),
        (v_ns_id, 'VIGORA TM',   73,   73,   'L'),
        (v_ns_id, 'DAGGER',      18,   18,   'L'),
        (v_ns_id, 'NOCTUR PLUS', 20,   20,   'L'),
        (v_ns_id, 'PAC CONTROL', 2,    2,    'L'),
        (v_ns_id, 'TENAZI 43',   22,   22,   'L'),
        (v_ns_id, 'CITRO',       7.5,  7.5,  'L');

    RAISE NOTICE 'Orden % (id %) y NS % (id %) listas para descargo.', 'OA-26-0073', v_orden_id, 'SP-INV-26-73', v_ns_id;
END $$;
