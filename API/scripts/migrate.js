'use strict';

const fs = require('node:fs/promises');
const path = require('node:path');
const { createHash } = require('node:crypto');
const mysql = require('mysql2/promise');

const migrationDirectory = '/migrations';
const migrationLock = 'mesa_ayuda_schema_migrations';
const initialVersion = 16;

// Generar la firma de integridad del contenido.
function getChecksum(content) {

    return createHash('sha256')
        .update(content)
        .digest('hex');
}

// Obtener los scripts ordenados por versión.
async function getMigrations() {

    const files = await fs.readdir(migrationDirectory);

    const names = files
        .filter(name => name.toLowerCase().endsWith('.sql'))
        .sort();

    if (names.length === 0) {
        throw new Error('No se encontraron migraciones SQL.');
    }

    const migrations = [];

    for (const name of names) {

        const match = /^(\d{3})_[a-z0-9_]+\.sql$/.exec(name);

        if (!match) {
            throw new Error(`Nombre de migración inválido: ${name}`);
        }

        const version = Number(match[1]);

        if (version !== migrations.length + 1) {
            throw new Error(`Secuencia de migraciones inválida: ${name}`);
        }

        const filePath = path.join(migrationDirectory, name);

        const content = (await fs.readFile(filePath, 'utf8'))
            .replace(/^\uFEFF/, '')
            .replace(/\r\n?/g, '\n');

        if (!content.trim()) {
            throw new Error(`Migración vacía: ${name}`);
        }

        migrations.push({
            version,
            name,
            content,
            checksum: getChecksum(content),
        });
    }

    if (migrations.length < initialVersion) {
        throw new Error('Faltan migraciones iniciales del proyecto.');
    }

    return migrations;
}

// Obtener las tablas existentes en la base de datos.
async function getTables(connection) {

    const [rows] = await connection.execute(
        `SELECT TABLE_NAME AS name
         FROM information_schema.TABLES
         WHERE TABLE_SCHEMA = DATABASE()
           AND TABLE_TYPE = 'BASE TABLE'
         ORDER BY TABLE_NAME`
    );

    return rows.map(row => row.name);
}

// Obtener la firma de la estructura actual.
async function getSchemaChecksum(connection) {

    const tables = (await getTables(connection))
        .filter(name => name !== 'schema_migrations');

    const definitions = [];

    for (const table of tables) {

        const [rows] = await connection.query(
            'SHOW CREATE TABLE ??',
            [table]
        );

        // Normalizar diferencias de representación de la estructura.
        const definition = rows[0]['Create Table']
            .replace(/\sAUTO_INCREMENT=\d+/g, '')
            .replace(/\r\n?/g, '\n')
            .split('\n')
            .map(line => {

                if (
                    !/^\s*CONSTRAINT `chk_ticket_(attachment_type|status_change_actor|closure_type|confirmation_due)` CHECK /.test(line)
                ) {
                    return line;
                }

                return line.replace(
                    /_latin1'((?:image\/jpeg|image\/png|image\/webp|application\/pdf|Cierre automatico|Cerrado|Resuelto))'/g,
                    "_utf8mb4'$1'"
                );
            })
            .join('\n');

        definitions.push(definition);
    }

    return getChecksum(JSON.stringify(definitions));
}

// Crear el registro de migraciones.
async function createMigrationTable(connection) {

    await connection.execute(
        `CREATE TABLE IF NOT EXISTS schema_migrations (
            version INT UNSIGNED NOT NULL,
            filename VARCHAR(255) NOT NULL,
            checksum CHAR(64) NOT NULL,
            status ENUM(
                'Pendiente',
                'Aplicada',
                'Inicial'
            ) NOT NULL,
            created_at DATETIME(3) NOT NULL
                DEFAULT CURRENT_TIMESTAMP(3),
            applied_at DATETIME(3) NULL,
            PRIMARY KEY (version),
            UNIQUE KEY uq_migration_filename (filename)
        ) ENGINE=InnoDB`
    );
}

// Registrar una instalación existente previamente validada.
async function baseline(connection, migrations, expectedChecksum) {

    if (!/^[a-f0-9]{64}$/.test(expectedChecksum ?? '')) {
        throw new Error('Falta la firma de la estructura de referencia.');
    }

    const tables = await getTables(connection);

    if (tables.includes('schema_migrations')) {
        throw new Error('La base ya dispone de un historial de migraciones.');
    }

    const checksum = await getSchemaChecksum(connection);

    if (checksum !== expectedChecksum) {
        throw new Error(
            'La estructura actual difiere de la instalación de referencia.'
        );
    }

    await createMigrationTable(connection);

    await connection.beginTransaction();

    try {

        for (const migration of migrations.slice(0, initialVersion)) {

            await connection.execute(
                `INSERT INTO schema_migrations (
                    version,
                    filename,
                    checksum,
                    status,
                    applied_at
                ) VALUES (?, ?, ?, 'Inicial', UTC_TIMESTAMP(3))`,
                [
                    migration.version,
                    migration.name,
                    migration.checksum,
                ]
            );
        }

        await connection.commit();

        console.log('Instalación existente registrada correctamente.');

    } catch (error) {

        await connection.rollback();

        throw error;
    }
}

// Validar la integridad de las migraciones registradas.
async function validateHistory(connection, migrations) {

    const [rows] = await connection.execute(
        `SELECT
            version,
            filename,
            checksum,
            status
         FROM schema_migrations
         ORDER BY version`
    );

    for (const [index, row] of rows.entries()) {

        const migration = migrations[index];

        if (
            !migration ||
            row.version !== migration.version ||
            row.filename !== migration.name ||
            row.checksum !== migration.checksum
        ) {
            throw new Error(
                `Historial de migraciones inconsistente: ${row.filename}`
            );
        }

        if (row.status === 'Pendiente') {
            throw new Error(
                `Existe una migración incompleta: ${row.filename}`
            );
        }
    }

    return rows.length;
}

// Ejecutar una migración pendiente.
async function applyMigration(connection, migration) {

    console.log(`Ejecutando ${migration.name}`);

    await connection.execute(
        `INSERT INTO schema_migrations (
            version,
            filename,
            checksum,
            status
        ) VALUES (?, ?, ?, 'Pendiente')`,
        [
            migration.version,
            migration.name,
            migration.checksum,
        ]
    );

    await connection.query(migration.content);

    await connection.execute(
        `UPDATE schema_migrations
         SET status = 'Aplicada',
             applied_at = UTC_TIMESTAMP(3)
         WHERE version = ?`,
        [migration.version]
    );

    console.log(`Aplicada ${migration.name}`);
}

// Inicializar o actualizar la estructura de la base de datos.
async function migrate(connection, migrations) {

    const tables = await getTables(connection);

    if (
        tables.length > 0 &&
        !tables.includes('schema_migrations')
    ) {
        throw new Error(
            'Base existente sin historial. Se requiere validación inicial.'
        );
    }

    await createMigrationTable(connection);

    const applied = await validateHistory(
        connection,
        migrations
    );

    if (
        applied === 0 &&
        tables.some(name => name !== 'schema_migrations')
    ) {
        throw new Error(
            'Existen tablas sin migraciones registradas.'
        );
    }

    console.log(`Migraciones registradas: ${applied}`);
    console.log(`Migraciones pendientes: ${migrations.length - applied}`);

    for (const migration of migrations.slice(applied)) {

        await applyMigration(connection, migration);
    }

    console.log('Base de datos actualizada correctamente.');
}

// Ejecutar el proceso de migración.
async function main() {

    if (process.env.DB_NAME !== 'mesa_ayuda') {
        throw new Error('Nombre de base de datos inválido.');
    }

    const mode = process.argv[2] ?? 'migrate';

    if (!['migrate', 'inspect', 'baseline'].includes(mode)) {
        throw new Error('Modo de ejecución inválido.');
    }

    const migrations = await getMigrations();

    const connection = await mysql.createConnection({
        host: process.env.DB_HOST,
        port: Number(process.env.DB_PORT ?? 3306),
        database: process.env.DB_NAME,
        user: process.env.DB_USER,
        password: process.env.DB_PASSWORD,
        charset: 'utf8mb4',
        multipleStatements: true,
    });

    try {

        const [rows] = await connection.execute(
            'SELECT GET_LOCK(?, 30) AS acquired',
            [migrationLock]
        );

        if (rows[0].acquired !== 1) {
            throw new Error(
                'No se pudo obtener el bloqueo de migraciones.'
            );
        }

        if (mode === 'inspect') {

            const checksum = await getSchemaChecksum(connection);

            console.log(`Firma de estructura: ${checksum}`);

            return;
        }

        if (mode === 'baseline') {

            await baseline(
                connection,
                migrations,
                process.argv[3]
            );

            return;
        }

        await migrate(connection, migrations);

    } finally {

        await connection.end();
    }
}

main().catch(error => {

    console.error('Error de migración:', error.message);

    process.exitCode = 1;
});