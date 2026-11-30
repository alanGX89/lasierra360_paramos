-- ═══════════════════════════════════════════════════════════════════════════════
-- 032 · Los borradores de OA no ocupan el correlativo de la campaña
-- ═══════════════════════════════════════════════════════════════════════════════
-- Un borrador lleva un número provisional (BORRADOR-<id>) y recibe el número
-- oficial (OA-INV-26-007…) recién al emitirse. Así, si se emite otra orden
-- mientras el borrador espera, ninguna salta ni repite número.
--
-- Pasa a número provisional los borradores guardados antes de este cambio.
-- Solo toca órdenes en borrador: aún no tienen Nota de Salida, descargo ni
-- devolución (esos documentos heredan el número recién al emitirse la OA).
-- Idempotente: los que ya dicen BORRADOR-… no se tocan.

UPDATE ordenes
SET numero_orden = 'BORRADOR-' || id
WHERE estado = 'borrador'
  AND numero_orden NOT LIKE 'BORRADOR-%';
