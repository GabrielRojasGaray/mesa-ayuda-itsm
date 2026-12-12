'use strict';

const path = require('node:path');

const serverDirectory = path.resolve(
  __dirname,
  '../server'
);

module.exports = async function* (events) {
  for await (const event of events) {
    if (event.type !== 'test:coverage') {
      continue;
    }

    const files = event.data.summary.files.filter(file => {
      const relative = path.relative(serverDirectory, file.path);

      return (
        relative !== '' &&
        relative !== '..' &&
        !relative.startsWith(`..${path.sep}`) &&
        !path.isAbsolute(relative)
      );
    });

    let totalLines = 0;
    let coveredLines = 0;

    for (const file of files) {
      totalLines += file.totalLineCount;
      coveredLines += file.coveredLineCount;
    }

    if (totalLines === 0) {
      throw new Error('No se encontraron líneas del backend para medir.');
    }

    const percentage = (
      coveredLines / totalLines * 100
    ).toFixed(2).replace('.', ',');

    yield [
      '',
      '========== COBERTURA DEL BACKEND ==========',
      'Alcance: archivos server/ incluidos en la ejecucion',
      'Archivos test/: excluidos',
      `Archivos considerados: ${files.length}`,
      `Lineas cubiertas: ${coveredLines}`,
      `Lineas totales: ${totalLines}`,
      `Cobertura de lineas: ${percentage}%`,
      '==========================================',
      '',
    ].join('\n');
  }
};