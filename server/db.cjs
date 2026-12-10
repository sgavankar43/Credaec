const fs = require('fs');
const path = require('path');
const { Pool } = require('pg');

require('dotenv').config({ path: path.join(__dirname, '..', '.env'), quiet: true });

const CONNECTION_STRING = process.env.QA_DATABASE_URL || process.env.DATABASE_URL;
if (!CONNECTION_STRING) {
    throw new Error('DATABASE_URL is required to connect to PostgreSQL');
}

const SCHEMA_NAME = process.env.PG_SCHEMA ? process.env.PG_SCHEMA.replace(/[^a-zA-Z0-9_]/g, '') : '';
const SCHEMA_SQL_PATH = path.join(__dirname, 'schema.sql');

const pool = new Pool({
    connectionString: CONNECTION_STRING,
    ...(SCHEMA_NAME ? { options: `-c search_path=${SCHEMA_NAME}` } : {}),
});

let initialized = false;
let initPromise = null;

async function query(text, params) {
    return pool.query(text, params);
}

async function withTransaction(fn) {
    const client = await pool.connect();
    try {
        if (SCHEMA_NAME) {
            await client.query(`SET search_path TO "${SCHEMA_NAME.replace(/[^a-zA-Z0-9_]/g, '')}"`);
        }
        await client.query('BEGIN');
        const result = await fn(client);
        await client.query('COMMIT');
        return result;
    } catch (err) {
        await client.query('ROLLBACK').catch(() => {});
        throw err;
    } finally {
        client.release();
    }
}

async function init() {
    if (initialized) return;
    if (!initPromise) {
        initPromise = (async () => {
            if (SCHEMA_NAME) {
                const safeSchema = SCHEMA_NAME.replace(/[^a-zA-Z0-9_]/g, '');
                await pool.query(`CREATE SCHEMA IF NOT EXISTS "${safeSchema}"`);
            }
            const schemaSql = fs.readFileSync(SCHEMA_SQL_PATH, 'utf-8');
            const client = await pool.connect();
            try {
                if (SCHEMA_NAME) {
                    const safeSchema = SCHEMA_NAME.replace(/[^a-zA-Z0-9_]/g, '');
                    await client.query(`SET search_path TO "${safeSchema}"`);
                }
                await client.query(schemaSql);
            } finally {
                client.release();
            }
            initialized = true;
        })();
    }
    return initPromise;
}

async function close() {
    await pool.end();
}

module.exports = {
    pool,
    query,
    withTransaction,
    init,
    close,
};
