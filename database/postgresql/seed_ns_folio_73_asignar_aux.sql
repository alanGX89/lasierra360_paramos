-- ═══════════════════════════════════════════════════════════════════════════════
-- Asigna la Orden OA-26-0073 (folio 73) al usuario aux_demo1
-- Correr DESPUES de seed_ns_folio_73.sql
-- ═══════════════════════════════════════════════════════════════════════════════

DO $$
DECLARE
    v_user_id INTEGER;
    v_user_nombre VARCHAR(100);
BEGIN
    SELECT id, COALESCE(nombre_completo, username) INTO v_user_id, v_user_nombre
    FROM usuarios WHERE username = 'aux_demo1';

    IF v_user_id IS NULL THEN
        RAISE EXCEPTION 'No existe ningun usuario con username = aux_demo1';
    END IF;

    UPDATE ordenes
    SET tecnico_id = v_user_id,
        tecnico = v_user_nombre,
        auxiliar_id = v_user_id,
        auxiliar_nombre = v_user_nombre
    WHERE numero_orden = 'OA-26-0073';

    RAISE NOTICE 'OA-26-0073 asignada a % (id %)', v_user_nombre, v_user_id;
END $$;
