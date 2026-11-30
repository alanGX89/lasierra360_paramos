const express = require('express');
const router = express.Router();
const { requireAuth, requirePermiso } = require('../middlewares/auth');
const multer = require('multer');
const upload = multer({ dest: 'uploads/temp/' }); // requires a temp directory

module.exports = (controller) => {
    // Todos los que pueden ver
    router.get('/', requireAuth, requirePermiso('preci:ver'), (req, res) => controller.findAll(req, res));
    router.get('/pluviometros', requireAuth, requirePermiso('preci:ver'), (req, res) => controller.getPluviometros(req, res));
    router.get('/export', requireAuth, requirePermiso('preci:ver'), (req, res) => controller.exportCSV(req, res));
    
    // Los que pueden crear (y por lo tanto importar)
    router.post('/', requireAuth, requirePermiso('preci:crear'), (req, res) => controller.create(req, res));
    router.post('/grid', requireAuth, requirePermiso('preci:crear'), (req, res) => controller.saveGrid(req, res));
    router.post('/import', requireAuth, requirePermiso('preci:crear'), upload.single('file'), (req, res) => controller.importCSV(req, res));
    
    // Los que pueden eliminar/restaurar
    router.delete('/:id', requireAuth, requirePermiso('preci:eliminar'), (req, res) => controller.deleteLogic(req, res));
    router.put('/:id/restore', requireAuth, requirePermiso('preci:eliminar'), (req, res) => controller.restore(req, res));
    
    return router;
};
