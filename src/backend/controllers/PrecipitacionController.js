const { parseAsync } = require('json2csv');
const fs = require('fs');

class PrecipitacionController {
    constructor(precipitacionService) {
        this.service = precipitacionService;
    }

    async create(req, res) {
        try {
            const data = req.body;
            const usuario_id = req.usuario.id;
            const result = await this.service.create(data, usuario_id);
            res.status(201).json(result);
        } catch (error) {
            res.status(400).json({ message: error.message });
        }
    }

    async findAll(req, res) {
        try {
            const filters = {
                mes: req.query.mes,
                anio: req.query.anio,
                pluviometro: req.query.pluviometro
            };
            const results = await this.service.findAll(filters);
            res.json(results);
        } catch (error) {
            res.status(500).json({ message: error.message });
        }
    }

    async getPluviometros(req, res) {
        try {
            const results = await this.service.findUniquePluviometros();
            res.json(results);
        } catch (error) {
            res.status(500).json({ message: error.message });
        }
    }

    async saveGrid(req, res) {
        try {
            const { anio, pluviometro, datos } = req.body;
            const usuario_id = req.usuario.id;
            const result = await this.service.saveGrid(anio, pluviometro, datos, usuario_id);
            res.json(result);
        } catch (error) {
            res.status(400).json({ message: error.message });
        }
    }

    async deleteLogic(req, res) {
        try {
            const id = req.params.id;
            const usuario_id = req.usuario.id;
            const result = await this.service.deleteLogic(id, usuario_id);
            res.json(result);
        } catch (error) {
            res.status(400).json({ message: error.message });
        }
    }

    async restore(req, res) {
        try {
            const id = req.params.id;
            const result = await this.service.restore(id);
            res.json(result);
        } catch (error) {
            res.status(400).json({ message: error.message });
        }
    }

    async importCSV(req, res) {
        try {
            if (!req.file) {
                return res.status(400).json({ message: 'No se subió ningún archivo' });
            }
            const result = await this.service.importFromCSV(req.file.path, req.usuario.id);
            
            // Eliminar archivo temporal
            fs.unlinkSync(req.file.path);
            
            if (result.success) {
                res.json(result);
            } else {
                res.status(400).json(result);
            }
        } catch (error) {
            if (req.file && fs.existsSync(req.file.path)) {
                fs.unlinkSync(req.file.path);
            }
            res.status(500).json({ message: error.message });
        }
    }

    async exportCSV(req, res) {
        try {
            // Ignorar filtros para asegurar la exportación de toda la base de datos (evita problemas de caché del navegador)
            const results = await this.service.findAll({});
            
            if (results.length === 0) {
                return res.status(404).send('No hay datos para exportar');
            }

            // Mapear datos exactamente como en Precipitacion1.csv
            const dataToExport = results.map(r => ({
                Fecha: new Date(r.fecha).toLocaleDateString('es-ES', { timeZone: 'UTC' }),
                'Ubicacion Pluviometro': r.pluviometro,
                precipitacion: r.precipitacion
            }));

            const csv = await parseAsync(dataToExport, { delimiter: ';' });
            
            res.header('Content-Type', 'text/csv');
            res.attachment('Precipitaciones.csv');
            return res.send(csv);
        } catch (error) {
            res.status(500).send('Error al exportar: ' + error.message);
        }
    }
}

module.exports = PrecipitacionController;
