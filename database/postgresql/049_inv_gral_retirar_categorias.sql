-- Retira las tres categorías solicitadas solo si no tienen artículos asociados,
-- incluyendo artículos dados de baja. No borra bienes ni su historial.
DELETE FROM inv_gral_categorias c
WHERE c.codigo IN ('CAB', 'ENE', 'COC')
  AND NOT EXISTS (SELECT 1 FROM inv_gral_items i WHERE i.categoria_id = c.id);
