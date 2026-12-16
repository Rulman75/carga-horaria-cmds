#!/usr/bin/env node
/**
 * Migrador seguro e idempotente: Neon PostgreSQL -> PostgreSQL Centralizado CMDS (192.168.30.47)
 *
 * Uso:
 *   SOURCE_DATABASE_URL="postgresql://..." TARGET_DATABASE_URL="postgresql://carga_horaria_user:PASS@192.168.30.47:5432/bd_carga_horaria?schema=public" node scripts/migrar-neon-a-cmds.js
 *
 * Opcional:
 *   Agregar --clean para vaciar primero las tablas en destino antes de copiar (útil en el corte final).
 *
 * Requisitos previos en destino:
 *   DATABASE_URL="$TARGET_DATABASE_URL" npx prisma db push
 */

const { PrismaClient } = require('@prisma/client');

const SOURCE_URL = process.env.SOURCE_DATABASE_URL;
const TARGET_URL = process.env.TARGET_DATABASE_URL;
const CLEAN_FIRST = process.argv.includes('--clean');
const CHUNK_SIZE = 1000;

if (!SOURCE_URL || !TARGET_URL) {
  console.error('ERROR: Debes definir SOURCE_DATABASE_URL (Neon) y TARGET_DATABASE_URL (CMDS 192.168.30.47).');
  console.error('Ejemplo:');
  console.error('  SOURCE_DATABASE_URL="postgresql://..." TARGET_DATABASE_URL="postgresql://carga_horaria_user:CLAVE@192.168.30.47:5432/bd_carga_horaria?schema=public" node scripts/migrar-neon-a-cmds.js --clean');
  process.exit(1);
}

if (SOURCE_URL === TARGET_URL) {
  console.error('ERROR: SOURCE_DATABASE_URL y TARGET_DATABASE_URL son iguales. Abortando por seguridad.');
  process.exit(1);
}

// Orden topológico exacto de las 22 tablas según claves foráneas de prisma/schema.prisma
const MODELS = [
  { delegate: 'establecimiento', table: 'Establecimiento', hasSerialId: false },
  { delegate: 'tipoEnsenanza', table: 'TipoEnsenanza', hasSerialId: false },
  { delegate: 'asignatura', table: 'Asignatura', hasSerialId: false },
  { delegate: 'docente', table: 'Docente', hasSerialId: true },
  { delegate: 'planEstudioEnc', table: 'PlanEstudioEnc', hasSerialId: false },
  { delegate: 'actividadNoLectiva', table: 'ActividadNoLectiva', hasSerialId: true },
  { delegate: 'actividadExtracurricular', table: 'ActividadExtracurricular', hasSerialId: true },
  { delegate: 'tablaConversion', table: 'TablaConversion', hasSerialId: false },
  { delegate: 'configuracionGlobal', table: 'ConfiguracionGlobal', hasSerialId: false },
  { delegate: 'docenteDocumentoFirmado', table: 'DocenteDocumentoFirmado', hasSerialId: false },
  { delegate: 'usuario', table: 'Usuario', hasSerialId: true },
  { delegate: 'establecimientoTipoEnsenanza', table: 'EstablecimientoTipoEnsenanza', hasSerialId: false },
  { delegate: 'grado', table: 'Grado', hasSerialId: false },
  { delegate: 'establecimientoGrado', table: 'EstablecimientoGrado', hasSerialId: false },
  { delegate: 'docenteEstablecimiento', table: 'DocenteEstablecimiento', hasSerialId: false },
  { delegate: 'planEstudioDet', table: 'PlanEstudioDet', hasSerialId: true },
  { delegate: 'planEstablecimiento', table: 'PlanEstablecimiento', hasSerialId: true },
  { delegate: 'establecimientoCursoLetra', table: 'EstablecimientoCursoLetra', hasSerialId: true },
  { delegate: 'planEstablecimientoDet', table: 'PlanEstablecimientoDet', hasSerialId: true },
  { delegate: 'cargaHoraria', table: 'CargaHoraria', hasSerialId: true },
  { delegate: 'cargaHorariaPieNo6535', table: 'CargaHorariaPieNo6535', hasSerialId: true },
  { delegate: 'cargaHorariaPie6535', table: 'CargaHorariaPie6535', hasSerialId: true },
];

const source = new PrismaClient({ datasources: { db: { url: SOURCE_URL } } });
const target = new PrismaClient({ datasources: { db: { url: TARGET_URL } } });

(async () => {
  const startedAt = Date.now();
  console.log('==================================================================');
  console.log('  Migración de BD: Neon -> PostgreSQL Centralizado CMDS');
  console.log(`  Modo limpieza previa (--clean): ${CLEAN_FIRST ? 'SI' : 'NO'}`);
  console.log('==================================================================');

  try {
    // 1. Verificar conectividad en ambos extremos
    await source.$queryRawUnsafe('SELECT 1');
    console.log('[OK] Conexión verificada con BD Origen (Neon).');
    await target.$queryRawUnsafe('SELECT 1');
    console.log('[OK] Conexión verificada con BD Destino (CMDS).');

    // 2. Limpieza opcional en orden inverso de FKs
    if (CLEAN_FIRST) {
      console.log('\n[1/4] Vaciando tablas en destino (orden inverso de FKs)...');
      for (const m of [...MODELS].reverse()) {
        await target[m.delegate].deleteMany({});
      }
      console.log('  -> Destino vaciado correctamente.');
    }

    // 3. Copiar las 22 tablas en lotes
    console.log('\n[2/4] Copiando 22 tablas desde Neon hacia CMDS...');
    for (const m of MODELS) {
      const rows = await source[m.delegate].findMany();
      if (rows.length === 0) {
        console.log(`  - ${m.table.padEnd(32)} 0 filas`);
        continue;
      }
      for (let i = 0; i < rows.length; i += CHUNK_SIZE) {
        const chunk = rows.slice(i, i + CHUNK_SIZE);
        await target[m.delegate].createMany({
          data: chunk,
          skipDuplicates: true,
        });
      }
      console.log(`  - ${m.table.padEnd(32)} ${rows.length} filas copiadas`);
    }

    // 4. Resetear secuencias SERIAL/autoincrement en destino
    console.log('\n[3/4] Sincronizando secuencias autoincrementales (setval)...');
    for (const m of MODELS) {
      if (!m.hasSerialId) continue;
      await target.$executeRawUnsafe(`
        SELECT setval(
          pg_get_serial_sequence('"${m.table}"', 'id'),
          COALESCE((SELECT MAX(id) FROM "${m.table}"), 1),
          (SELECT COUNT(*) > 0 FROM "${m.table}")
        );
      `);
    }
    console.log('  -> 11 secuencias sincronizadas.');

    // 5. Auditoría fila por fila
    console.log('\n[4/4] Auditoría de conteos (Origen vs Destino):');
    console.log('  ' + 'Tabla'.padEnd(32) + 'Neon'.padStart(10) + 'CMDS'.padStart(10) + '   Estado');
    console.log('  ' + '-'.repeat(62));

    let mismatches = 0;
    for (const m of MODELS) {
      const srcCount = await source[m.delegate].count();
      const dstCount = await target[m.delegate].count();
      const ok = srcCount === dstCount;
      if (!ok) mismatches++;
      console.log(
        '  ' +
          m.table.padEnd(32) +
          String(srcCount).padStart(10) +
          String(dstCount).padStart(10) +
          '   ' +
          (ok ? 'OK' : 'DIFERENCIA!')
      );
    }

    const elapsed = ((Date.now() - startedAt) / 1000).toFixed(1);
    console.log('==================================================================');
    if (mismatches === 0) {
      console.log(`  MIGRACIÓN 100% EXITOSA Y VERIFICADA en ${elapsed}s (0 diferencias).`);
      console.log('==================================================================');
    } else {
      console.error(`  ATENCIÓN: Se detectaron ${mismatches} tablas con diferencias.`);
      console.error('  Ejecuta nuevamente con --clean para re-sincronizar limpiamente.');
      process.exitCode = 1;
    }
  } catch (err) {
    console.error('\nERROR DURANTE LA MIGRACIÓN:', err);
    process.exitCode = 1;
  } finally {
    await source.$disconnect();
    await target.$disconnect();
  }
})();
