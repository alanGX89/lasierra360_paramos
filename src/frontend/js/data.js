// BASE DE DATOS DE PRODUCTOS CON DETALLES COMPLETOS
const PRODUCTOS = [
    {"nombre": "2,4 D Amina", "ingredienteActivo": "2,4 D Amina", "segmento": "Herbicida", "dosis": 0.8},
    {"nombre": "Acido Giberelico", "ingredienteActivo": "Regulador de crecimiento", "segmento": "Bioestimulante", "dosis": 0.1},
    {"nombre": "Agrogite", "ingredienteActivo": "Propagite", "segmento": "Insecticida", "dosis": 0.5},
    {"nombre": "Agrozina 50 sc", "ingredienteActivo": "Atracina", "segmento": "Herbicida", "dosis": 1.8},
    {"nombre": "Aminocat Pro", "ingredienteActivo": "Aminoacido+nitrogeno+magnesio+manganeso+Zinc", "segmento": "Abono", "dosis": 0.5},
    {"nombre": "Apache", "ingredienteActivo": "Tebuconazole + Carbendazim", "segmento": "Fungicida", "dosis": 0.8},
    {"nombre": "Azospirilum", "ingredienteActivo": "Bacteria", "segmento": "Coinoculacion", "dosis": 1.0},
    {"nombre": "balanzer", "ingredienteActivo": "Fertilizante", "segmento": "fertilizante", "dosis": 0.5},
    {"nombre": "Bellator Quattor", "ingredienteActivo": "Fipronil+Azoxysfrodin+Metalaxy+Fludioxonil", "segmento": "Fungicida e Insecticida", "dosis": 0.2},
    {"nombre": "Big Gran", "ingredienteActivo": "Potasio Carboxilato 800g/l", "segmento": "Fertilizante", "dosis": 0.5},
    {"nombre": "biolicitor cobre", "ingredienteActivo": "protector", "segmento": "multisitio", "dosis": 0.35},
    {"nombre": "Bionipetu subtilis", "ingredienteActivo": "Bacteria", "segmento": "Coinoculacion", "dosis": 1.2},
    {"nombre": "Biophos", "ingredienteActivo": "Pseudomonas Fluorescens", "segmento": "Inoculante", "dosis": 0.2},
    {"nombre": "Bradyrizobium", "ingredienteActivo": "Bradyrhizobium", "segmento": "Coninoculacion", "dosis": 2.0},
    {"nombre": "Citro", "ingredienteActivo": "Adjuvante", "segmento": "Adjuvante", "dosis": 0.1},
    {"nombre": "Clorimur 250wp", "ingredienteActivo": "Chlorimuron-ethyl", "segmento": "Herbicida", "dosis": 0.03},
    {"nombre": "Curyom", "ingredienteActivo": "Profenofos+Lufenuron", "segmento": "insecticida", "dosis": 0.4},
    {"nombre": "Delete", "ingredienteActivo": "Clofenapyr", "segmento": "Insecticida", "dosis": 0.6},
    {"nombre": "Desaloge", "ingredienteActivo": "Adjuvante", "segmento": "Adjuvante", "dosis": 0.1},
    {"nombre": "Difenmyl max", "ingredienteActivo": "Difeconazole", "segmento": "Fungicida", "dosis": 0.4},
    {"nombre": "Dual Gold", "ingredienteActivo": "S-Metolaclor", "segmento": "Herbicida", "dosis": 1.0},
    {"nombre": "Evolutio", "ingredienteActivo": "Fertilizante", "segmento": "Fertilizante", "dosis": 0.25},
    {"nombre": "Expart", "ingredienteActivo": "Insecticida", "segmento": "Insecticida", "dosis": 0.12},
    {"nombre": "Flumioxazol 48", "ingredienteActivo": "Flumiozaxim", "segmento": "Herbicida", "dosis": 0.12},
    {"nombre": "Fosfato Diamonico", "ingredienteActivo": "P+N", "segmento": "Abono", "dosis": 100},
    {"nombre": "Fox", "ingredienteActivo": "Clomazone", "segmento": "Herbicida", "dosis": 0.8},
    {"nombre": "Frankenttal", "ingredienteActivo": "Boro p", "segmento": "Fertilizante", "dosis": 0.3},
    {"nombre": "Fungimyl Duo", "ingredienteActivo": "Prothioconazole", "segmento": "Fungicida", "dosis": 0.4},
    {"nombre": "Grafito", "ingredienteActivo": "Lubricante", "segmento": "Tratamiento de semilla", "dosis": 0.05},
    {"nombre": "Grand Explorer", "ingredienteActivo": "Bioestimulante", "segmento": "Fertilizante", "dosis": 0.5},
    {"nombre": "Grand Solo", "ingredienteActivo": "Acido Fulvico", "segmento": "Fertilizante", "dosis": 0.25},
    {"nombre": "Grap evics", "ingredienteActivo": "Azufre", "segmento": "Fertilizante", "dosis": 0.3},
    {"nombre": "Grap Nod", "ingredienteActivo": "Bradyrhizobium japonicum + Bradyrhizobium Diazoefficiens", "segmento": "Inoculante", "dosis": 0.5},
    {"nombre": "Green Power", "ingredienteActivo": "Gibberelllc", "segmento": "Bioestimulante", "dosis": 0.001},
    {"nombre": "Haller", "ingredienteActivo": "Metsufuron", "segmento": "Herbicida", "dosis": 0.012},
    {"nombre": "karate Zeon", "ingredienteActivo": "Lambdacihalotrina", "segmento": "Insecticida", "dosis": 0.1},
    {"nombre": "kelik Potasio", "ingredienteActivo": "Potasio", "segmento": "Fertilizante", "dosis": 0.5},
    {"nombre": "Mauser", "ingredienteActivo": "Fomesafen", "segmento": "Herbicida", "dosis": 1.2},
    {"nombre": "Mileto", "ingredienteActivo": "Fungicida", "segmento": "Fungicida", "dosis": 0.3},
    {"nombre": "Nabo", "ingredienteActivo": "Semilla", "segmento": "Semilla", "dosis": 1.0},
    {"nombre": "NC mectin", "ingredienteActivo": "Emamectin Benzoate", "segmento": "Insecticida", "dosis": 0.15},
    {"nombre": "Neo D", "ingredienteActivo": "potasio", "segmento": "Fertlizante foliar", "dosis": 0.03},
    {"nombre": "Nova Spring", "ingredienteActivo": "levadura", "segmento": "levadura", "dosis": 0.1},
    {"nombre": "Oberon", "ingredienteActivo": "Spiirimesifen", "segmento": "Insecticida", "dosis": 0.7},
    {"nombre": "Only max", "ingredienteActivo": "Thiametoxam + bifetrin", "segmento": "Insecticida", "dosis": 0.3},
    {"nombre": "Optimus", "ingredienteActivo": "Diclosulam", "segmento": "Herbicida", "dosis": 0.06},
    {"nombre": "Orange", "ingredienteActivo": "Adjuvante", "segmento": "Adjuvante", "dosis": 0.1},
    {"nombre": "Pac Control", "ingredienteActivo": "Regulador", "segmento": "Regulador", "dosis": 0.05},
    {"nombre": "Patrol", "ingredienteActivo": "Picloram", "segmento": "Herbicida", "dosis": 0.5},
    {"nombre": "Poker", "ingredienteActivo": "I.A. Imazethapyr", "segmento": "Herbicida", "dosis": 0.8},
    {"nombre": "Poseidon", "ingredienteActivo": "Metomyl", "segmento": "Insecticida", "dosis": 0.3},
    {"nombre": "Prebio", "ingredienteActivo": "Flumiozaxim", "segmento": "Herbicida", "dosis": 0.12},
    {"nombre": "Protek", "ingredienteActivo": "Pyraclostrobin 25%+thiophanate-methyl+ Metalaxy%", "segmento": "Tratamiento", "dosis": 0.25},
    {"nombre": "Pseudomonas", "ingredienteActivo": "Bacteria", "segmento": "Coinoculacion", "dosis": 0.8},
    {"nombre": "Pyton", "ingredienteActivo": "Glufosinato", "segmento": "Herbicida", "dosis": 2.0},
    {"nombre": "Qualytus Plus", "ingredienteActivo": "Fungicida", "segmento": "Fungicida", "dosis": 0.3},
    {"nombre": "Redut", "ingredienteActivo": "vigormais", "segmento": "Adjuvante", "dosis": 0.03},
    {"nombre": "Refex", "ingredienteActivo": "Fomesafen", "segmento": "Herbicida", "dosis": 1.0},
    {"nombre": "Seed Zinc", "ingredienteActivo": "Zinc", "segmento": "Fertilizante", "dosis": 0.15},
    {"nombre": "Seletobol", "ingredienteActivo": "Clethodim", "segmento": "Herbicida", "dosis": 0.8},
    {"nombre": "Sellador", "ingredienteActivo": "Clomazone", "segmento": "Herbicida", "dosis": 0.8},
    {"nombre": "Semar", "ingredienteActivo": "Inapic", "segmento": "Herbicida", "dosis": 0.3},
    {"nombre": "Semilla BRS", "ingredienteActivo": "Semilla Soya", "segmento": "Semilla", "dosis": 50},
    {"nombre": "Semilla Estrella", "ingredienteActivo": "Semilla Soya", "segmento": "Semilla", "dosis": 50},
    {"nombre": "Semilla TMG", "ingredienteActivo": "Semilla Soya", "segmento": "Semilla", "dosis": 50},
    {"nombre": "Sinobu", "ingredienteActivo": "Butachlor", "segmento": "Herbicida", "dosis": 2.5},
    {"nombre": "Smartfoil", "ingredienteActivo": "Bioestimulante", "segmento": "Fertilizante", "dosis": 1.0},
    {"nombre": "Sorgo Cracka", "ingredienteActivo": "Semilla Sorgo", "segmento": "Semilla", "dosis": 8},
    {"nombre": "Spodox", "ingredienteActivo": "Metomyl", "segmento": "Insecticida", "dosis": 0.3},
    {"nombre": "Sprout Xtra", "ingredienteActivo": "Metalaxil + Fludioxonil + metil tiofanato", "segmento": "Fungicida", "dosis": 0.2},
    {"nombre": "Strong", "ingredienteActivo": "Paraquat", "segmento": "Herbicida", "dosis": 1.5},
    {"nombre": "Sumo", "ingredienteActivo": "Chlorantrannillprote", "segmento": "Insecticida", "dosis": 0.12},
    {"nombre": "Surex RS", "ingredienteActivo": "Fertilizante mineral", "segmento": "Fertilizante", "dosis": 0.2},
    {"nombre": "Tank", "ingredienteActivo": "Adjuvante", "segmento": "Adjuvante", "dosis": 0.1},
    {"nombre": "Tecnoquat Plus", "ingredienteActivo": "Paraquat + Diuron", "segmento": "Herbicida", "dosis": 2.0},
    {"nombre": "Tecnup Premium", "ingredienteActivo": "Glyphosate", "segmento": "Herbicida", "dosis": 2.0},
    {"nombre": "Todym Top", "ingredienteActivo": "Clethodim", "segmento": "Herbicida", "dosis": 0.8},
    {"nombre": "Trichodermia", "ingredienteActivo": "Bacteria", "segmento": "Coinoculacion", "dosis": 0.8},
    {"nombre": "Trichomix", "ingredienteActivo": "Trichoderma", "segmento": "Biocontrol", "dosis": 0.5},
    {"nombre": "Trigo Murisco", "ingredienteActivo": "Semilla", "segmento": "Semilla", "dosis": 80},
    {"nombre": "Urea", "ingredienteActivo": "Nitrogeno", "segmento": "Fertlizante", "dosis": 100},
    {"nombre": "Vertix", "ingredienteActivo": "Abametin", "segmento": "Insecticida", "dosis": 0.2},
    {"nombre": "Vigilant", "ingredienteActivo": "Bacilus", "segmento": "Fungicida Biologico", "dosis": 0.5},
    {"nombre": "Vitagrow", "ingredienteActivo": "Bioestimulante", "segmento": "Fertilizante", "dosis": 0.2},
    {"nombre": "West Celler up", "ingredienteActivo": "Fertilizante Foliall", "segmento": "Fertilizante", "dosis": 0.15},
    {"nombre": "West Fix soja liq", "ingredienteActivo": "Bradyrhizobium japonicum", "segmento": "Inoculante", "dosis": 0.5},
    {"nombre": "Wipe Out", "ingredienteActivo": "Glyfosate", "segmento": "Ammonim", "dosis": 1.5},
    {"nombre": "YESO", "ingredienteActivo": "P+B", "segmento": "Fertilizante", "dosis": 200},
    {"nombre": "Zekrom", "ingredienteActivo": "Profenofos", "segmento": "Herbicida", "dosis": 0.35},
    {"nombre": "Zeleno", "ingredienteActivo": "Nitrogeno + Carbon organico+ Acido", "segmento": "Fertilizante", "dosis": 0.2},
    {"nombre": "Zinatra DXN", "ingredienteActivo": "Atracina", "segmento": "Herbicida", "dosis": 1.5}
];

// BASE DE DATOS DE LOTES CON HECTÁREAS
const LOTES_CON_HECTAREAS = {
    A: [
        {lote: "A1N", hectareas: 124.43}, {lote: "A1P", hectareas: 159.34},
        {lote: "A2N", hectareas: 32.97}, {lote: "A2P", hectareas: 39.80},
        {lote: "A2C", hectareas: 6.10}, {lote: "A3N", hectareas: 5.61},
        {lote: "A3P", hectareas: 14.84}, {lote: "A3C", hectareas: 8.50},
        {lote: "A4N", hectareas: 13.84}, {lote: "A4P", hectareas: 38.27},
        {lote: "A5N", hectareas: 11.09}, {lote: "A5P", hectareas: 35.37},
        {lote: "A6N", hectareas: 11.64}, {lote: "A6P", hectareas: 32.37},
        {lote: "A7N", hectareas: 14.18}, {lote: "A7P", hectareas: 30.39},
        {lote: "A8N", hectareas: 17.61}, {lote: "A8P", hectareas: 24.78},
        {lote: "A9N", hectareas: 20.21}, {lote: "A9P", hectareas: 18.10},
        {lote: "A10N", hectareas: 26.49}, {lote: "A10P", hectareas: 11.95},
        {lote: "A11N", hectareas: 35.38}, {lote: "A11P", hectareas: 8.54},
        {lote: "A12", hectareas: 40.58}, {lote: "A13", hectareas: 93.22},
        {lote: "A14", hectareas: 77.70}, {lote: "A15", hectareas: 46.97},
        {lote: "A16N", hectareas: 123.20}, {lote: "A16P", hectareas: 24.51},
        {lote: "A17", hectareas: 21.17}, {lote: "A18", hectareas: 23.99},
        {lote: "A19", hectareas: 3.09}
    ],
    B: [
        {lote: "B1", hectareas: 46.67}, {lote: "B2", hectareas: 40.81},
        {lote: "B3", hectareas: 22.19}, {lote: "B4", hectareas: 21.91},
        {lote: "B5", hectareas: 11.29}, {lote: "B6", hectareas: 15.48},
        {lote: "B7", hectareas: 14.77}, {lote: "B8", hectareas: 22.95},
        {lote: "B9", hectareas: 15.53}, {lote: "B10", hectareas: 11.80},
        {lote: "B11", hectareas: 12.21}, {lote: "B12", hectareas: 7.44},
        {lote: "B13N", hectareas: 20.29}, {lote: "B13P", hectareas: 20.92},
        {lote: "B14N", hectareas: 45.78}, {lote: "B14P", hectareas: 57.47},
        {lote: "B15", hectareas: 22.58}, {lote: "B16", hectareas: 19.38},
        {lote: "B17", hectareas: 53.08}, {lote: "B18", hectareas: 14.92},
        {lote: "B19", hectareas: 15.07}, {lote: "B20", hectareas: 82.12},
        {lote: "B21", hectareas: 17.21}, {lote: "B22", hectareas: 5.11},
        {lote: "B23", hectareas: 55.61}, {lote: "B24", hectareas: 5.50},
        {lote: "B25", hectareas: 3.34}, {lote: "B26", hectareas: 5.59}
    ],
    Z: [
        {lote: "Z1", hectareas: 22.32}, {lote: "Z2", hectareas: 21.66},
        {lote: "Z3", hectareas: 8.10}, {lote: "Z4", hectareas: 5.46},
        {lote: "Z5", hectareas: 4.13}, {lote: "Z6", hectareas: 44.29},
        {lote: "Z7", hectareas: 43.98}, {lote: "Z8", hectareas: 3.80},
        {lote: "Z9", hectareas: 32.12}, {lote: "Z10", hectareas: 12.15},
        {lote: "Z11", hectareas: 2.43}
    ],
    C: [
        {lote: "C1", hectareas: 11.60}, {lote: "C2", hectareas: 10.64},
        {lote: "C3", hectareas: 16.47}, {lote: "C4", hectareas: 18.11},
        {lote: "C5N", hectareas: 12.09}, {lote: "C5P", hectareas: 6.54},
        {lote: "C6N", hectareas: 10.00}, {lote: "C6P", hectareas: 6.52},
        {lote: "C7N", hectareas: 6.22}, {lote: "C7P", hectareas: 6.25},
        {lote: "C8N", hectareas: 10.34}, {lote: "C8P", hectareas: 5.63},
        {lote: "C9N", hectareas: 7.60}, {lote: "C9P", hectareas: 5.94},
        {lote: "C10", hectareas: 22.12}, {lote: "C11N", hectareas: 11.89},
        {lote: "C11P", hectareas: 6.78}, {lote: "C12N", hectareas: 9.97},
        {lote: "C12P", hectareas: 4.24}, {lote: "C13N", hectareas: 26.12},
        {lote: "C13P", hectareas: 9.39}, {lote: "C14N", hectareas: 3.75},
        {lote: "C14P", hectareas: 5.19}, {lote: "C15N", hectareas: 8.06},
        {lote: "C15P", hectareas: 5.24}, {lote: "C16", hectareas: 38.47},
        {lote: "C17", hectareas: 119.43}, {lote: "C18", hectareas: 37.62},
        {lote: "C19", hectareas: 34.32}, {lote: "C20", hectareas: 34.20},
        {lote: "C21", hectareas: 35.80}, {lote: "C22", hectareas: 38.90},
        {lote: "C23", hectareas: 42.73}, {lote: "C24", hectareas: 47.97},
        {lote: "C25", hectareas: 52.49}
    ]
};

// LISTA DE SUPERVISORES
const SUPERVISORES = [
    "FACUNDO",
    "OTRO SUPERVISOR",
    "ALAN",
    "GERENTE"
];

// OPERADORES/TÉCNICOS
const OPERADORES = [
    "ANDERSON",
    "JULIO",
    "CARLOS",
    "PEDRO"
];

// CAMPAÑAS DISPONIBLES
const CAMPANIAS = ["VERANO 2026", "INVIERNO 2026"];

// TURNOS RECOMENDADOS
const TURNOS = [
    "DÍA",
    "TARDE",
    "NOCHE",
    "HORARIO ESPECÍFICO"
];

// MAQUINAS DISPONIBLES
const MAQUINAS = [
    "JOHN DEERE 4730",
    "CASE PATRIOT 250",
    "JACTO UNIPORT",
    "METALFOR 3200",
    "PUMA PULVERIZADOR"
];

// ==================== DATOS DE CULTIVOS Y VARIEDADES ====================
const CULTIVOS_DATA = [
    {
        cultivo: "SOYA",
        materiales: [
            {nombre: "SW-4864", tipo_material: "VARIEDAD", ciclo_dias: 120, rendimiento: "2.0 - 3.0 t/ha"},
            {nombre: "SW-4859", tipo_material: "VARIEDAD", ciclo_dias: 110, rendimiento: "2.0 - 3.5 t/ha"},
            {nombre: "ARAGUAYA", tipo_material: "VARIEDAD", ciclo_dias: 110, rendimiento: "2.0 - 3.2 t/ha"},
            {nombre: "NEGRITA", tipo_material: "VARIEDAD", ciclo_dias: 120, rendimiento: "2.2 - 3.4 t/ha"},
            {nombre: "ATREVIDA", tipo_material: "VARIEDAD", ciclo_dias: 115, rendimiento: "2.0 - 3.0 t/ha"},
            {nombre: "ESTRELLA", tipo_material: "VARIEDAD", ciclo_dias: 115, rendimiento: "2.3 - 3.5 t/ha"},
            {nombre: "BRS", tipo_material: "VARIEDAD", ciclo_dias: 95, rendimiento: "1.8 - 2.5 t/ha"},
            {nombre: "TMG", tipo_material: "VARIEDAD", ciclo_dias: 95, rendimiento: "1.8 - 2.8 t/ha"},
            {nombre: "SALINA", tipo_material: "VARIEDAD", ciclo_dias: 125, rendimiento: "2.5 - 3.2 t/ha"}
        ]
    },
    {
        cultivo: "ARROZ",
        materiales: [
            {nombre: "IR-64", tipo_material: "VARIEDAD", ciclo_dias: 120, rendimiento: "6 - 8 t/ha"},
            {nombre: "INIA-509", tipo_material: "VARIEDAD", ciclo_dias: 135, rendimiento: "6 - 9 t/ha"},
            {nombre: "SAAVEDRA-27", tipo_material: "VARIEDAD", ciclo_dias: 125, rendimiento: "6 - 8 t/ha"},
            {nombre: "PAC-801", tipo_material: "VARIEDAD", ciclo_dias: 115, rendimiento: "5 - 7 t/ha"}
        ]
    },
    {
        cultivo: "SORGO",
        materiales: [
            {nombre: "CRACKA", tipo_material: "HIBRIDO", ciclo_dias: 130, rendimiento: "4 - 7 t/ha"},
            {nombre: "NK-300", tipo_material: "HIBRIDO", ciclo_dias: 120, rendimiento: "5 - 9 t/ha"},
            {nombre: "DURRA", tipo_material: "VARIEDAD", ciclo_dias: 120, rendimiento: "4 - 6 t/ha"},
            {nombre: "FETERITA", tipo_material: "VARIEDAD", ciclo_dias: 100, rendimiento: "4 - 7 t/ha"}
        ]
    }
];

// ==================== DATOS EXTENDIDOS DE LOTES CON SIEMBRA ====================
// Estructura completa: lote -> {cultivo, variedad, fecha_siembra, sup_sembrada, area_sin_sembrar}
// CULTIVO: Se determina por la variedad (SOYA para todas las variedades actuales)
const LOTES_SIEMBRA_DATA = {
    // ====================== BLOQUE A ======================
    "A1N": {cultivo: "SOYA", variedad: "BRS", fecha_siembra: "2025-12-05", sup_sembrada: 44.6, area_sin_sembrar: 51.85},
    "A1P": {cultivo: "SOYA", variedad: "BRS", fecha_siembra: "2025-12-05", sup_sembrada: 120.0, area_sin_sembrar: 39.34},
    "A2N": {cultivo: "SOYA", variedad: "BRS", fecha_siembra: "2025-12-06", sup_sembrada: 29.65, area_sin_sembrar: 3.32},
    "A2P": {cultivo: "SOYA", variedad: "BRS", fecha_siembra: "2025-12-06", sup_sembrada: 35.0, area_sin_sembrar: 4.80},
    "A2C": {cultivo: null, variedad: null, fecha_siembra: null, sup_sembrada: null, area_sin_sembrar: null},
    "A3N": {cultivo: "SOYA", variedad: "ESTRELLA", fecha_siembra: "2025-12-10", sup_sembrada: 5.0, area_sin_sembrar: 0.61},
    "A3P": {cultivo: null, variedad: null, fecha_siembra: null, sup_sembrada: null, area_sin_sembrar: null},
    "A3C": {cultivo: null, variedad: null, fecha_siembra: null, sup_sembrada: null, area_sin_sembrar: null},
    "A4N": {cultivo: "SOYA", variedad: "ESTRELLA", fecha_siembra: "2025-12-12", sup_sembrada: 12.0, area_sin_sembrar: 1.84},
    "A4P": {cultivo: "SOYA", variedad: "ESTRELLA", fecha_siembra: "2025-12-12", sup_sembrada: 35.0, area_sin_sembrar: 3.27},
    "A5N": {cultivo: "SOYA", variedad: "TMG", fecha_siembra: "2025-12-15", sup_sembrada: 10.0, area_sin_sembrar: 1.09},
    "A5P": {cultivo: "SOYA", variedad: "TMG", fecha_siembra: "2025-12-15", sup_sembrada: 32.0, area_sin_sembrar: 3.37},
    "A6N": {cultivo: "SOYA", variedad: "TMG", fecha_siembra: "2025-12-16", sup_sembrada: 10.5, area_sin_sembrar: 1.14},
    "A6P": {cultivo: "SOYA", variedad: "TMG", fecha_siembra: "2025-12-16", sup_sembrada: 30.0, area_sin_sembrar: 2.37},
    "A7N": {cultivo: "SOYA", variedad: "NEGRITA", fecha_siembra: "2025-12-18", sup_sembrada: 12.5, area_sin_sembrar: 1.68},
    "A7P": {cultivo: "SOYA", variedad: "NEGRITA", fecha_siembra: "2025-12-18", sup_sembrada: 28.0, area_sin_sembrar: 2.39},
    "A8N": {cultivo: "SOYA", variedad: "NEGRITA", fecha_siembra: "2025-12-19", sup_sembrada: 15.0, area_sin_sembrar: 2.61},
    "A8P": {cultivo: "SOYA", variedad: "NEGRITA", fecha_siembra: "2025-12-19", sup_sembrada: 22.0, area_sin_sembrar: 2.78},
    "A9N": {cultivo: "SOYA", variedad: "ATREVIDA", fecha_siembra: "2025-12-20", sup_sembrada: 18.0, area_sin_sembrar: 2.21},
    "A9P": {cultivo: "SOYA", variedad: "ATREVIDA", fecha_siembra: "2025-12-20", sup_sembrada: 16.0, area_sin_sembrar: 2.10},
    "A10N": {cultivo: "SOYA", variedad: "ATREVIDA", fecha_siembra: "2025-12-21", sup_sembrada: 24.0, area_sin_sembrar: 2.49},
    "A10P": {cultivo: null, variedad: null, fecha_siembra: null, sup_sembrada: null, area_sin_sembrar: null},
    "A11N": {cultivo: "SOYA", variedad: "SW-4864", fecha_siembra: "2025-12-22", sup_sembrada: 32.0, area_sin_sembrar: 3.38},
    "A11P": {cultivo: null, variedad: null, fecha_siembra: null, sup_sembrada: null, area_sin_sembrar: null},
    "A12": {cultivo: "SOYA", variedad: "SW-4864", fecha_siembra: "2025-12-23", sup_sembrada: 38.0, area_sin_sembrar: 2.58},
    "A13": {cultivo: "SOYA", variedad: "NEGRITA", fecha_siembra: "2025-12-20", sup_sembrada: 85.0, area_sin_sembrar: 8.22},
    "A14": {cultivo: "SOYA", variedad: "NEGRITA", fecha_siembra: "2025-12-20", sup_sembrada: 70.0, area_sin_sembrar: 7.70},
    "A15": {cultivo: "SOYA", variedad: "SW-4859", fecha_siembra: "2025-12-24", sup_sembrada: 42.0, area_sin_sembrar: 4.97},
    "A16N": {cultivo: "SOYA", variedad: "ATREVIDA", fecha_siembra: "2025-12-22", sup_sembrada: 110.0, area_sin_sembrar: 13.20},
    "A16P": {cultivo: "SOYA", variedad: "ATREVIDA", fecha_siembra: "2025-12-22", sup_sembrada: 22.0, area_sin_sembrar: 2.51},
    "A17": {cultivo: "SOYA", variedad: "SALINA", fecha_siembra: "2025-12-26", sup_sembrada: 19.0, area_sin_sembrar: 2.17},
    "A18": {cultivo: "SOYA", variedad: "SALINA", fecha_siembra: "2025-12-26", sup_sembrada: 21.0, area_sin_sembrar: 2.99},
    "A19": {cultivo: null, variedad: null, fecha_siembra: null, sup_sembrada: null, area_sin_sembrar: null},

    // ====================== BLOQUE B ======================
    "B1": {cultivo: "SOYA", variedad: "ATREVIDA", fecha_siembra: "2026-01-02", sup_sembrada: 40.0, area_sin_sembrar: 6.67},
    "B2": {cultivo: "SOYA", variedad: "ATREVIDA", fecha_siembra: "2026-01-02", sup_sembrada: 38.0, area_sin_sembrar: 2.81},
    "B3": {cultivo: "SOYA", variedad: "ATREVIDA", fecha_siembra: "2026-01-03", sup_sembrada: 20.0, area_sin_sembrar: 2.19},
    "B4": {cultivo: "SOYA", variedad: "ATREVIDA", fecha_siembra: "2026-01-03", sup_sembrada: 19.5, area_sin_sembrar: 2.41},
    "B5": {cultivo: "SOYA", variedad: "ESTRELLA", fecha_siembra: "2026-01-04", sup_sembrada: 10.0, area_sin_sembrar: 1.29},
    "B6": {cultivo: "SOYA", variedad: "ESTRELLA", fecha_siembra: "2026-01-04", sup_sembrada: 14.0, area_sin_sembrar: 1.48},
    "B7": {cultivo: "SOYA", variedad: "ESTRELLA", fecha_siembra: "2026-01-05", sup_sembrada: 13.0, area_sin_sembrar: 1.77},
    "B8": {cultivo: "SOYA", variedad: "ESTRELLA", fecha_siembra: "2026-01-05", sup_sembrada: 20.5, area_sin_sembrar: 2.45},
    "B9": {cultivo: "SOYA", variedad: "TMG", fecha_siembra: "2026-01-06", sup_sembrada: 14.0, area_sin_sembrar: 1.53},
    "B10": {cultivo: "SOYA", variedad: "TMG", fecha_siembra: "2026-01-06", sup_sembrada: 10.5, area_sin_sembrar: 1.30},
    "B11": {cultivo: "SOYA", variedad: "ATREVIDA", fecha_siembra: "2026-01-06", sup_sembrada: 4.65, area_sin_sembrar: 7.56},
    "B12": {cultivo: "SOYA", variedad: "ATREVIDA", fecha_siembra: "2026-01-06", sup_sembrada: 2.01, area_sin_sembrar: 0.34},
    "B13N": {cultivo: "SOYA", variedad: "SW-4864", fecha_siembra: "2026-01-08", sup_sembrada: 18.0, area_sin_sembrar: 2.29},
    "B13P": {cultivo: "SOYA", variedad: "SW-4864", fecha_siembra: "2026-01-08", sup_sembrada: 19.0, area_sin_sembrar: 1.92},
    "B14N": {cultivo: "SOYA", variedad: "SW-4859", fecha_siembra: "2026-01-10", sup_sembrada: 42.0, area_sin_sembrar: 3.78},
    "B14P": {cultivo: "SOYA", variedad: "SW-4859", fecha_siembra: "2026-01-10", sup_sembrada: 52.0, area_sin_sembrar: 5.47},
    "B15": {cultivo: "SOYA", variedad: "ARAGUAYA", fecha_siembra: "2026-01-11", sup_sembrada: 20.0, area_sin_sembrar: 2.58},
    "B16": {cultivo: "SOYA", variedad: "ARAGUAYA", fecha_siembra: "2026-01-11", sup_sembrada: 17.0, area_sin_sembrar: 2.38},
    "B17": {cultivo: "SOYA", variedad: "NEGRITA", fecha_siembra: "2026-01-12", sup_sembrada: 48.0, area_sin_sembrar: 5.08},
    "B18": {cultivo: "SOYA", variedad: "NEGRITA", fecha_siembra: "2026-01-12", sup_sembrada: 13.0, area_sin_sembrar: 1.92},
    "B19": {cultivo: "SOYA", variedad: "BRS", fecha_siembra: "2026-01-13", sup_sembrada: 13.5, area_sin_sembrar: 1.57},
    "B20": {cultivo: "SOYA", variedad: "SALINA", fecha_siembra: "2026-01-12", sup_sembrada: 75.0, area_sin_sembrar: 7.12},
    "B21": {cultivo: "SOYA", variedad: "BRS", fecha_siembra: "2026-01-13", sup_sembrada: 15.0, area_sin_sembrar: 2.21},
    "B22": {cultivo: null, variedad: null, fecha_siembra: null, sup_sembrada: null, area_sin_sembrar: null},
    "B23": {cultivo: "SOYA", variedad: "SALINA", fecha_siembra: "2026-01-14", sup_sembrada: 50.0, area_sin_sembrar: 5.61},
    "B24": {cultivo: null, variedad: null, fecha_siembra: null, sup_sembrada: null, area_sin_sembrar: null},
    "B25": {cultivo: null, variedad: null, fecha_siembra: null, sup_sembrada: null, area_sin_sembrar: null},
    "B26": {cultivo: null, variedad: null, fecha_siembra: null, sup_sembrada: null, area_sin_sembrar: null},

    // ====================== BLOQUE Z ======================
    "Z1": {cultivo: "SOYA", variedad: "ARAGUAYA", fecha_siembra: "2025-12-28", sup_sembrada: 20.0, area_sin_sembrar: 2.32},
    "Z2": {cultivo: "SOYA", variedad: "ARAGUAYA", fecha_siembra: "2025-12-28", sup_sembrada: 19.0, area_sin_sembrar: 2.66},
    "Z3": {cultivo: "SOYA", variedad: "TMG", fecha_siembra: "2025-12-29", sup_sembrada: 7.0, area_sin_sembrar: 1.10},
    "Z4": {cultivo: "SOYA", variedad: "TMG", fecha_siembra: "2025-12-29", sup_sembrada: 4.5, area_sin_sembrar: 0.96},
    "Z5": {cultivo: null, variedad: null, fecha_siembra: null, sup_sembrada: null, area_sin_sembrar: null},
    "Z6": {cultivo: "SOYA", variedad: "BRS", fecha_siembra: "2025-12-30", sup_sembrada: 40.0, area_sin_sembrar: 4.29},
    "Z7": {cultivo: "SOYA", variedad: "BRS", fecha_siembra: "2025-12-30", sup_sembrada: 40.0, area_sin_sembrar: 3.98},
    "Z8": {cultivo: null, variedad: null, fecha_siembra: null, sup_sembrada: null, area_sin_sembrar: null},
    "Z9": {cultivo: "SOYA", variedad: "ESTRELLA", fecha_siembra: "2025-12-31", sup_sembrada: 29.0, area_sin_sembrar: 3.12},
    "Z10": {cultivo: "SOYA", variedad: "ESTRELLA", fecha_siembra: "2025-12-31", sup_sembrada: 10.5, area_sin_sembrar: 1.65},
    "Z11": {cultivo: null, variedad: null, fecha_siembra: null, sup_sembrada: null, area_sin_sembrar: null},

    // ====================== BLOQUE C ======================
    "C1": {cultivo: "SOYA", variedad: "TMG", fecha_siembra: "2026-01-05", sup_sembrada: 10.0, area_sin_sembrar: 1.60},
    "C2": {cultivo: "SOYA", variedad: "TMG", fecha_siembra: "2026-01-05", sup_sembrada: 9.0, area_sin_sembrar: 1.64},
    "C3": {cultivo: "SOYA", variedad: "TMG", fecha_siembra: "2026-01-06", sup_sembrada: 14.5, area_sin_sembrar: 1.97},
    "C4": {cultivo: "SOYA", variedad: "TMG", fecha_siembra: "2026-01-06", sup_sembrada: 16.0, area_sin_sembrar: 2.11},
    "C5N": {cultivo: "SOYA", variedad: "ATREVIDA", fecha_siembra: "2026-01-07", sup_sembrada: 11.0, area_sin_sembrar: 1.09},
    "C5P": {cultivo: "SOYA", variedad: "ATREVIDA", fecha_siembra: "2026-01-07", sup_sembrada: 5.5, area_sin_sembrar: 1.04},
    "C6N": {cultivo: "SOYA", variedad: "ATREVIDA", fecha_siembra: "2026-01-07", sup_sembrada: 9.0, area_sin_sembrar: 1.00},
    "C6P": {cultivo: "SOYA", variedad: "ATREVIDA", fecha_siembra: "2026-01-07", sup_sembrada: 5.5, area_sin_sembrar: 1.02},
    "C7N": {cultivo: "SOYA", variedad: "ESTRELLA", fecha_siembra: "2026-01-08", sup_sembrada: 5.5, area_sin_sembrar: 0.72},
    "C7P": {cultivo: "SOYA", variedad: "ESTRELLA", fecha_siembra: "2026-01-08", sup_sembrada: 5.5, area_sin_sembrar: 0.75},
    "C8N": {cultivo: "SOYA", variedad: "ESTRELLA", fecha_siembra: "2026-01-08", sup_sembrada: 9.0, area_sin_sembrar: 1.34},
    "C8P": {cultivo: "SOYA", variedad: "ESTRELLA", fecha_siembra: "2026-01-08", sup_sembrada: 5.0, area_sin_sembrar: 0.63},
    "C9N": {cultivo: "SOYA", variedad: "BRS", fecha_siembra: "2026-01-09", sup_sembrada: 6.5, area_sin_sembrar: 1.10},
    "C9P": {cultivo: "SOYA", variedad: "BRS", fecha_siembra: "2026-01-09", sup_sembrada: 5.0, area_sin_sembrar: 0.94},
    "C10": {cultivo: "SOYA", variedad: "BRS", fecha_siembra: "2026-01-09", sup_sembrada: 20.0, area_sin_sembrar: 2.12},
    "C11N": {cultivo: "SOYA", variedad: "SW-4864", fecha_siembra: "2026-01-10", sup_sembrada: 10.5, area_sin_sembrar: 1.39},
    "C11P": {cultivo: "SOYA", variedad: "SW-4864", fecha_siembra: "2026-01-10", sup_sembrada: 6.0, area_sin_sembrar: 0.78},
    "C12N": {cultivo: "SOYA", variedad: "SW-4864", fecha_siembra: "2026-01-10", sup_sembrada: 8.5, area_sin_sembrar: 1.47},
    "C12P": {cultivo: "SOYA", variedad: "SW-4864", fecha_siembra: "2026-01-10", sup_sembrada: 3.5, area_sin_sembrar: 0.74},
    "C13N": {cultivo: "SOYA", variedad: "SW-4859", fecha_siembra: "2026-01-11", sup_sembrada: 24.0, area_sin_sembrar: 2.12},
    "C13P": {cultivo: "SOYA", variedad: "SW-4859", fecha_siembra: "2026-01-11", sup_sembrada: 8.0, area_sin_sembrar: 1.39},
    "C14N": {cultivo: "SOYA", variedad: "ARAGUAYA", fecha_siembra: "2026-01-12", sup_sembrada: 3.0, area_sin_sembrar: 0.75},
    "C14P": {cultivo: "SOYA", variedad: "ARAGUAYA", fecha_siembra: "2026-01-12", sup_sembrada: 4.5, area_sin_sembrar: 0.69},
    "C15N": {cultivo: "SOYA", variedad: "ARAGUAYA", fecha_siembra: "2026-01-12", sup_sembrada: 7.0, area_sin_sembrar: 1.06},
    "C15P": {cultivo: "SOYA", variedad: "ARAGUAYA", fecha_siembra: "2026-01-12", sup_sembrada: 4.5, area_sin_sembrar: 0.74},
    "C16": {cultivo: "SOYA", variedad: "ESTRELLA", fecha_siembra: "2026-01-08", sup_sembrada: 35.0, area_sin_sembrar: 3.47},
    "C17": {cultivo: "SOYA", variedad: "ESTRELLA", fecha_siembra: "2026-01-08", sup_sembrada: 110.0, area_sin_sembrar: 9.43},
    "C18": {cultivo: "SOYA", variedad: "NEGRITA", fecha_siembra: "2026-01-10", sup_sembrada: 32.0, area_sin_sembrar: 5.62},
    "C19": {cultivo: "SOYA", variedad: "NEGRITA", fecha_siembra: "2026-01-10", sup_sembrada: 30.0, area_sin_sembrar: 4.32},
    "C20": {cultivo: "SOYA", variedad: "NEGRITA", fecha_siembra: "2026-01-11", sup_sembrada: 31.0, area_sin_sembrar: 3.20},
    "C21": {cultivo: "SOYA", variedad: "SALINA", fecha_siembra: "2026-01-12", sup_sembrada: 32.0, area_sin_sembrar: 3.80},
    "C22": {cultivo: "SOYA", variedad: "SALINA", fecha_siembra: "2026-01-12", sup_sembrada: 35.0, area_sin_sembrar: 3.90},
    "C23": {cultivo: "SOYA", variedad: "SALINA", fecha_siembra: "2026-01-13", sup_sembrada: 39.0, area_sin_sembrar: 3.73},
    "C24": {cultivo: "SOYA", variedad: "SALINA", fecha_siembra: "2026-01-13", sup_sembrada: 44.0, area_sin_sembrar: 3.97},
    "C25": {cultivo: "SOYA", variedad: "SALINA", fecha_siembra: "2026-01-14", sup_sembrada: 48.0, area_sin_sembrar: 4.49}
};

// Funcion para obtener datos de siembra de un lote
function obtenerDatosSiembraLote(nombreLote) {
    return LOTES_SIEMBRA_DATA[nombreLote] || {
        cultivo: null,
        variedad: null,
        fecha_siembra: null,
        sup_sembrada: null,
        area_sin_sembrar: null
    };
}

// Funcion para calcular dias desde siembra
function calcularDiasDesdeSiembra(fechaSiembra) {
    if (!fechaSiembra) return null;
    const hoy = new Date();
    hoy.setHours(0, 0, 0, 0);
    const siembra = new Date(fechaSiembra + 'T00:00:00');
    const diffTime = hoy - siembra;
    const diffDays = Math.floor(diffTime / (1000 * 60 * 60 * 24));
    return diffDays;
}

// Funcion para obtener variedades por cultivo
function obtenerVariedadesPorCultivo(nombreCultivo) {
    const cultivo = CULTIVOS_DATA.find(c => c.cultivo === nombreCultivo);
    return cultivo ? cultivo.materiales : [];
}

// Funcion para obtener ciclo de una variedad (busca en todos los cultivos)
function obtenerCicloVariedad(nombreCultivo, nombreVariedad) {
    const variedades = obtenerVariedadesPorCultivo(nombreCultivo);
    const variedad = variedades.find(v => v.nombre === nombreVariedad);
    return variedad ? variedad.ciclo_dias : null;
}

// Funcion para buscar ciclo de variedad sin necesitar el cultivo
function obtenerCicloVariedadGlobal(nombreVariedad) {
    for (const cultivo of CULTIVOS_DATA) {
        const variedad = cultivo.materiales.find(v => v.nombre === nombreVariedad);
        if (variedad) {
            return variedad.ciclo_dias;
        }
    }
    return null;
}

// Funcion para calcular fecha estimada de cosecha
// fechaCosecha = fechaSiembra + cicloDias
function calcularFechaCosecha(fechaSiembra, cicloDias) {
    if (!fechaSiembra || !cicloDias) return null;
    const siembra = new Date(fechaSiembra + 'T00:00:00');
    siembra.setDate(siembra.getDate() + cicloDias);
    return siembra.toISOString().split('T')[0];
}

// Funcion para calcular dias restantes para cosecha (contador regresivo)
// Retorna: numero positivo = dias que faltan, negativo = dias pasados de cosecha
function calcularDiasParaCosecha(fechaCosecha) {
    if (!fechaCosecha) return null;
    const hoy = new Date();
    hoy.setHours(0, 0, 0, 0);
    const cosecha = new Date(fechaCosecha + 'T00:00:00');
    const diffTime = cosecha - hoy;
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
    return diffDays;
}

// Funcion para obtener informacion completa de un lote con calculos de cosecha
function obtenerInfoCompletaLote(nombreLote) {
    const datos = obtenerDatosSiembraLote(nombreLote);

    if (!datos.variedad || !datos.fecha_siembra) {
        return {
            ...datos,
            lote: nombreLote,
            ciclo_dias: null,
            fecha_cosecha: null,
            dias_para_cosecha: null,
            dias_desde_siembra: null
        };
    }

    const cicloDias = obtenerCicloVariedadGlobal(datos.variedad);
    const fechaCosecha = calcularFechaCosecha(datos.fecha_siembra, cicloDias);
    const diasParaCosecha = calcularDiasParaCosecha(fechaCosecha);
    const diasDesdeSiembra = calcularDiasDesdeSiembra(datos.fecha_siembra);

    return {
        ...datos,
        lote: nombreLote,
        ciclo_dias: cicloDias,
        fecha_cosecha: fechaCosecha,
        dias_para_cosecha: diasParaCosecha,
        dias_desde_siembra: diasDesdeSiembra
    };
}

// Formatear fecha a formato legible DD/MM/YYYY
function formatearFecha(fechaISO) {
    if (!fechaISO) return 'N/A';
    const partes = fechaISO.split('-');
    return `${partes[2]}/${partes[1]}/${partes[0]}`;
}