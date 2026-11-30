-- ═══════════════════════════════════════════════════════════════════════════════
-- 051 — FIRMA DIGITAL POR USUARIO
-- Aditiva e idempotente.
--
-- Cada usuario guarda su propia firma (dibujada con el dedo/lápiz en el
-- módulo "Mi firma" del sidebar, responsive para celular/tablet). Se
-- reutiliza automáticamente:
--   - usuarios.firma_url            -> firma vigente de la persona.
--   - descargos_agroquimicos.firma_tecnico     -> se copia de usuarios.firma_url
--     del técnico al registrar el descargo (TÉCNICO EN CAMPO en el PDF).
--   - descargos_agroquimicos.firma_validacion  -> se copia de usuarios.firma_url
--     de quien valida (Mayerly) al dar el OK (FIRMA AUTORIZADA en el PDF).
-- ═══════════════════════════════════════════════════════════════════════════════

ALTER TABLE usuarios
    ADD COLUMN IF NOT EXISTS firma_url VARCHAR(300);

ALTER TABLE descargos_agroquimicos
    ADD COLUMN IF NOT EXISTS firma_validacion VARCHAR(300);
