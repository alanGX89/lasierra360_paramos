-- ═══════════════════════════════════════════════════════════════════════════════
-- 046 — INVENTARIO GENERAL: categorías alineadas a cuentas contables + ficha técnica
-- Idempotente. También la aplica init.js al arrancar el servidor.
--
-- 1) Renombra categorías para que coincidan con los términos contables.
-- 2) Agrega "Características" y "Función" a cada ítem (texto libre, como en la ficha
--    técnica de maquinaria en papel).
-- ═══════════════════════════════════════════════════════════════════════════════

UPDATE inv_gral_categorias SET nombre = 'Herramientas' WHERE codigo = 'TAL';
UPDATE inv_gral_categorias SET nombre = 'Equipos de Computación' WHERE codigo = 'TEC';
UPDATE inv_gral_categorias SET nombre = 'Vehículos y Maquinaria' WHERE codigo = 'VEH';
UPDATE inv_gral_categorias SET nombre = 'Equipos e Instalaciones' WHERE codigo = 'LAB';
UPDATE inv_gral_categorias SET nombre = 'Muebles y Enseres' WHERE codigo = 'MOB';

ALTER TABLE inv_gral_items ADD COLUMN IF NOT EXISTS caracteristicas TEXT;
ALTER TABLE inv_gral_items ADD COLUMN IF NOT EXISTS funcion TEXT;
