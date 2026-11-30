const xlsx = require('xlsx');
const path = require('path');

try {
    const filePath = path.join(__dirname, '..', 'Inventario agroquimicos 2026 orig.xlsx');
    console.log('Ruta:', filePath);
    const workbook = xlsx.readFile(filePath);
    const sheetName = workbook.SheetNames[0];
    const sheet = workbook.Sheets[sheetName];

    // Probar varios rangos para encontrar la cabecera real
    console.log('--- Datos en range:0 ---');
    let data0 = xlsx.utils.sheet_to_json(sheet, { range: 0 });
    console.log(data0.slice(0, 3));

    console.log('\n--- Datos en range:1 ---');
    let data1 = xlsx.utils.sheet_to_json(sheet, { range: 1 });
    console.log(data1.slice(0, 3));

    console.log('\n--- Datos en range:2 ---');
    let data2 = xlsx.utils.sheet_to_json(sheet, { range: 2 });
    console.log(data2.slice(0, 3));

} catch (e) {
    console.error('Error:', e.message);
}
