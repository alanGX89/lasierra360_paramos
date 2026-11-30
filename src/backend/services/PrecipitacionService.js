const fs = require('fs');
const { parse } = require('csv-parse');

class PrecipitacionService {
    constructor(precipitacionRepository) {
        this.repo = precipitacionRepository;
    }

    async create(data, usuario_id) {
        if (!data.fecha || !data.pluviometro || data.precipitacion === undefined) {
            throw new Error('Faltan datos obligatorios');
        }
        
        data.creado_por_id = usuario_id;
        return await this.repo.create(data);
    }

    async findAll(filters) {
        return await this.repo.findAll(filters);
    }

    async findUniquePluviometros() {
        return await this.repo.findUniquePluviometros();
    }

    async saveGrid(anio, pluviometro, dataRecords, usuario_id) {
        if (!anio || !pluviometro || !Array.isArray(dataRecords)) {
            throw new Error('Datos de cuadrícula inválidos o incompletos');
        }

        const parsedYear = parseInt(anio);
        if (isNaN(parsedYear) || parsedYear < 2000 || parsedYear > 2100) {
            throw new Error('Año inválido');
        }

        const cleanPluviometro = pluviometro.trim();
        if (!cleanPluviometro) {
            throw new Error('El nombre del pluviómetro no puede estar vacío');
        }

        const cleanRecords = [];
        for (const r of dataRecords) {
            if (!r.fecha) continue;
            
            // Validar que la fecha sea válida
            const date = new Date(r.fecha);
            if (isNaN(date.getTime())) {
                throw new Error(`Fecha inválida: ${r.fecha}`);
            }
            
            // Validar que corresponda al año en UTC
            const recordYear = date.getUTCFullYear();
            if (recordYear !== parsedYear) {
                throw new Error(`La fecha ${r.fecha} no corresponde al año ${parsedYear}`);
            }

            const value = parseFloat(r.precipitacion);
            if (isNaN(value) || value < 0) {
                throw new Error(`Valor de precipitación inválido en la fecha ${r.fecha}: ${r.precipitacion}`);
            }

            cleanRecords.push({
                fecha: r.fecha,
                precipitacion: value
            });
        }

        return await this.repo.saveGridData(parsedYear, cleanPluviometro, cleanRecords, usuario_id);
    }

    async deleteLogic(id, usuario_id) {
        const record = await this.repo.findById(id);
        if (!record) throw new Error('Registro no encontrado');
        if (record.eliminado) throw new Error('El registro ya está eliminado');
        
        return await this.repo.deleteLogic(id, usuario_id);
    }

    async restore(id) {
        const record = await this.repo.findById(id);
        if (!record) throw new Error('Registro no encontrado');
        if (!record.eliminado) throw new Error('El registro no está eliminado');
        
        return await this.repo.restore(id);
    }

    async importFromCSV(filePath, usuario_id) {
        return new Promise((resolve, reject) => {
            const records = [];
            const errors = [];
            let rowNumber = 1; // Header is 1

            fs.createReadStream(filePath)
                .pipe(parse({ delimiter: ';', from_line: 2 }))
                .on('data', (row) => {
                    rowNumber++;
                    try {
                        const [fechaStr, pluviometro, preciStr] = row;
                        
                        if (!fechaStr || !pluviometro || !preciStr) {
                            throw new Error('Fila incompleta');
                        }
                        
                        // Parse date DD/MM/YYYY to YYYY-MM-DD
                        const [day, month, year] = fechaStr.split('/');
                        if (!day || !month || !year) throw new Error('Formato de fecha inválido. Use DD/MM/YYYY');
                        const fecha = `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`;
                        
                        // Parse precipitacion: replace comma with dot
                        const precipitacion = parseFloat(preciStr.replace(',', '.'));
                        if (isNaN(precipitacion)) throw new Error('Valor de precipitación no es un número válido');
                        
                        records.push({
                            fecha,
                            pluviometro: pluviometro.trim(),
                            precipitacion
                        });
                    } catch (e) {
                        errors.push(`Fila ${rowNumber}: ${e.message}`);
                    }
                })
                .on('end', async () => {
                    try {
                        if (records.length === 0) {
                            return resolve({ success: false, message: 'No se encontraron registros válidos para importar', errors });
                        }
                        
                        const inserted = await this.repo.createMany(records, usuario_id);
                        resolve({
                            success: true,
                            message: `Se importaron ${inserted.length} registros correctamente.`,
                            errors
                        });
                    } catch (e) {
                        reject(e);
                    }
                })
                .on('error', (err) => {
                    reject(err);
                });
        });
    }
}

module.exports = PrecipitacionService;
