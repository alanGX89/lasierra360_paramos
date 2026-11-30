const axios = require('axios');
const qs = require('qs');

class SentinelHubService {
    constructor() {
        this.clientId = process.env.SENTINEL_HUB_CLIENT_ID;
        this.clientSecret = process.env.SENTINEL_HUB_CLIENT_SECRET;
        this.token = null;
        this.tokenExpiresAt = null;
    }

    async obtenerToken() {
        if (!this.clientId || !this.clientSecret) {
            throw new Error('Credenciales de Sentinel Hub no configuradas en .env');
        }

        // Si el token es valido y no expirara en los proximos 5 minutos
        if (this.token && this.tokenExpiresAt && Date.now() < this.tokenExpiresAt - 300000) {
            return this.token;
        }

        try {
            const data = qs.stringify({
                'grant_type': 'client_credentials',
                'client_id': this.clientId,
                'client_secret': this.clientSecret
            });

            const config = {
                method: 'post',
                url: 'https://services.sentinel-hub.com/oauth/token',
                headers: { 
                    'Content-Type': 'application/x-www-form-urlencoded'
                },
                data : data
            };

            const response = await axios(config);
            this.token = response.data.access_token;
            // Guardar tiempo de expiracion (expires_in es en segundos)
            this.tokenExpiresAt = Date.now() + (response.data.expires_in * 1000);
            return this.token;
        } catch (error) {
            console.error('Error al obtener token de Sentinel Hub:', error.response?.data || error.message);
            throw new Error('No se pudo autenticar con Sentinel Hub');
        }
    }

    /**
     * Obtiene el mapa satelital interactuando con Sentinel API para un tipo de analisis
     * @param {Array} bbox Bounding box [minX, minY, maxX, maxY] (WGS84)
     * @param {string} tipoAnalisis Tipo (NDVI, NDMI, BSI, TRUE_COLOR)
     * @returns {Buffer} Imagen PNG
     */
    async obtenerAnalisis(bbox, tipoAnalisis = 'NDVI') {
        const token = await this.obtenerToken();

        let evalscript = "";
        
        if (tipoAnalisis === 'NDMI') {
            evalscript = `
                //VERSION=3
                // Moisture Index (NDMI)
                function setup() { return { input: ["B08", "B11", "dataMask"], output: { bands: 4 } }; }
                function evaluatePixel(sample) {
                    if (sample.dataMask === 0) return [0, 0, 0, 0];
                    let ndmi = (sample.B08 - sample.B11) / (sample.B08 + sample.B11);
                    if (ndmi < -0.8) return [0.8, 0, 0, 1]; // Muy seco
                    if (ndmi < -0.4) return [1, 0.6, 0, 1];
                    if (ndmi < 0) return [1, 1, 0, 1];
                    if (ndmi < 0.2) return [0, 1, 1, 1];
                    if (ndmi < 0.4) return [0, 0.6, 1, 1];
                    return [0, 0, 0.8, 1]; // Muy húmedo
                }
            `;
        } else if (tipoAnalisis === 'BSI') {
            evalscript = `
                //VERSION=3
                // Bare Soil Index
                function setup() { return { input: ["B02", "B04", "B08", "B11", "dataMask"], output: { bands: 4 } }; }
                function evaluatePixel(sample) {
                    if (sample.dataMask === 0) return [0, 0, 0, 0];
                    let bsi = ((sample.B11 + sample.B04) - (sample.B08 + sample.B02)) / ((sample.B11 + sample.B04) + (sample.B08 + sample.B02));
                    if (bsi < 0) return [0.2, 0.8, 0.2, 1]; // Vegetación
                    if (bsi < 0.1) return [0.8, 0.8, 0.5, 1]; 
                    if (bsi < 0.2) return [0.7, 0.5, 0.2, 1];
                    return [0.4, 0.2, 0, 1]; // Tierra muy desnuda
                }
            `;
        } else if (tipoAnalisis === 'TRUE_COLOR') {
            evalscript = `
                //VERSION=3
                // Fotografía Óptica Satelital
                function setup() { return { input: ["B02", "B03", "B04", "dataMask"], output: { bands: 4 } }; }
                function evaluatePixel(sample) {
                    if (sample.dataMask === 0) return [0, 0, 0, 0];
                    return [sample.B04 * 2.5, sample.B03 * 2.5, sample.B02 * 2.5, 1];
                }
            `;
        } else {
            // Predeterminado: NDVI
            evalscript = `
                //VERSION=3
                // Normalized Difference Vegetation Index
                function setup() { return { input: ["B04", "B08", "dataMask"], output: { bands: 4 } }; }
                function evaluatePixel(sample) {
                    if (sample.dataMask === 0) return [0, 0, 0, 0];
                    let ndvi = (sample.B08 - sample.B04) / (sample.B08 + sample.B04);
                    if (ndvi < -0.2) return [0, 0, 0, 1]; 
                    if (ndvi < 0) return [1, 1, 1, 1]; 
                    if (ndvi < 0.1) return [0.8, 0.8, 0.8, 1]; 
                    if (ndvi < 0.2) return [0.8, 0.6, 0.2, 1]; 
                    if (ndvi < 0.4) return [0.8, 0.8, 0.2, 1];
                    if (ndvi < 0.6) return [0.6, 0.8, 0.2, 1]; 
                    if (ndvi < 0.8) return [0.2, 0.8, 0.2, 1]; 
                    return [0.0, 0.6, 0.0, 1]; 
                }
            `;
        }

        const data = {
            input: {
                bounds: {
                    bbox: bbox,
                    properties: { crs: "http://www.opengis.net/def/crs/EPSG/0/4326" }
                },
                data: [
                    {
                        type: "sentinel-2-l2a",
                        dataFilter: {
                            timeRange: {
                                from: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString(),
                                to: new Date().toISOString()
                            },
                            maxCloudCoverage: 20
                        }
                    }
                ]
            },
            output: {
                width: 512,
                height: 512,
                responses: [{ identifier: "default", format: { type: "image/png" } }]
            },
            evalscript: evalscript
        };

        const config = {
            method: 'post',
            url: 'https://services.sentinel-hub.com/api/v1/process',
            headers: { 
                'Authorization': `Bearer ${token}`, 
                'Content-Type': 'application/json',
                'Accept': 'image/png'
            },
            responseType: 'arraybuffer',
            data: data
        };

        try {
            const response = await axios(config);
            return response.data;
        } catch (error) {
            console.error('Error al consultar Sentinel Hub:', error.response?.data ? Buffer.from(error.response.data).toString('utf-8') : error.message);
            throw new Error('Fallo al obtener imagen satelital');
        }
    }
}

module.exports = SentinelHubService;
