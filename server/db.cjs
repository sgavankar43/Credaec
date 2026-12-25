const fs = require('fs');
const path = require('path');
const { Pool, types } = require('pg');

// Keep PostgreSQL DATE values (OID 1082) as exact 'YYYY-MM-DD' strings to avoid local/UTC shift.
types.setTypeParser(1082, val => val);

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
                // Safe idempotent column migrations for existing databases
                await client.query(`
                    ALTER TABLE time_logs ADD COLUMN IF NOT EXISTS work_category TEXT NOT NULL DEFAULT 'BILLABLE';
                    ALTER TABLE time_logs ADD COLUMN IF NOT EXISTS is_billable BOOLEAN NOT NULL DEFAULT TRUE;
                    ALTER TABLE time_logs ADD COLUMN IF NOT EXISTS start_time TIMESTAMPTZ;
                    ALTER TABLE time_logs ADD COLUMN IF NOT EXISTS end_time TIMESTAMPTZ;
                    ALTER TABLE time_logs ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'APPROVED';
                    ALTER TABLE time_logs ADD COLUMN IF NOT EXISTS submitted_at TIMESTAMPTZ;
                    ALTER TABLE time_logs ADD COLUMN IF NOT EXISTS approved_by TEXT REFERENCES users(id) ON DELETE SET NULL;
                    ALTER TABLE time_logs ADD COLUMN IF NOT EXISTS approved_by_name TEXT;
                    ALTER TABLE time_logs ADD COLUMN IF NOT EXISTS approved_at TIMESTAMPTZ;
                    ALTER TABLE time_logs ADD COLUMN IF NOT EXISTS rejected_reason TEXT;
                    ALTER TABLE time_logs ADD COLUMN IF NOT EXISTS locked_at TIMESTAMPTZ;
                    ALTER TABLE time_logs ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();
                    ALTER TABLE time_logs ADD COLUMN IF NOT EXISTS verification_mode TEXT NOT NULL DEFAULT 'REQUIRES_APPROVAL';
                    ALTER TABLE time_logs ADD COLUMN IF NOT EXISTS task_category_id TEXT REFERENCES task_categories(id) ON DELETE SET NULL;
                    ALTER TABLE active_timers ADD COLUMN IF NOT EXISTS work_category TEXT NOT NULL DEFAULT 'BILLABLE';
                    ALTER TABLE active_timers ADD COLUMN IF NOT EXISTS is_billable BOOLEAN NOT NULL DEFAULT TRUE;
                    ALTER TABLE active_timers ADD COLUMN IF NOT EXISTS task_category_id TEXT REFERENCES task_categories(id) ON DELETE SET NULL;
                `);
                // Seed default task categories if the table is empty
                await client.query(`
                    INSERT INTO task_categories (id, name, work_category, is_billable, is_notes_required, status)
                    SELECT v.id, v.name, v.work_category, v.is_billable, v.is_notes_required, 'ACTIVE'
                    FROM (VALUES
                        ('cat_eng', 'Engineering Design', 'BILLABLE', TRUE, FALSE),
                        ('cat_draft', 'Drafting', 'BILLABLE', TRUE, FALSE),
                        ('cat_model', 'Modelling (RISA/ETABS)', 'BILLABLE', TRUE, FALSE),
                        ('cat_review', 'Review & Coordination', 'BILLABLE', TRUE, FALSE),
                        ('cat_calls', 'Client Calls', 'BILLABLE', TRUE, FALSE),
                        ('cat_meeting', 'Internal Meeting', 'NON_BILLABLE', FALSE, FALSE),
                        ('cat_training', 'Training', 'NON_BILLABLE', FALSE, FALSE),
                        ('cat_rework', 'Rework / Revisions', 'NON_BILLABLE', FALSE, TRUE),
                        ('cat_hr', 'HR & Admin', 'NON_BILLABLE', FALSE, FALSE)
                    ) AS v(id, name, work_category, is_billable, is_notes_required)
                    WHERE NOT EXISTS (SELECT 1 FROM task_categories)
                    ON CONFLICT (id) DO NOTHING;
                `);
                // Categorize existing pre-approval records and live timer records cleanly
                await client.query(`
                    UPDATE time_logs
                    SET source = 'TIMER',
                        verification_mode = 'AUTO_VERIFIED',
                        approved_by_name = COALESCE(approved_by_name, 'Auto-verified (Live)'),
                        approved_at = COALESCE(approved_at, created_at)
                    WHERE source = 'MANUAL'
                      AND status IN ('APPROVED', 'LOCKED')
                      AND submitted_at IS NULL
                      AND approved_by IS NULL;

                    UPDATE time_logs
                    SET verification_mode = 'AUTO_VERIFIED',
                        status = CASE WHEN status = 'LOCKED' THEN 'LOCKED' ELSE 'APPROVED' END,
                        approved_by_name = COALESCE(approved_by_name, 'Auto-verified (Live)'),
                        approved_at = COALESCE(approved_at, created_at)
                    WHERE source = 'TIMER';

                    UPDATE time_logs
                    SET verification_mode = 'REQUIRES_APPROVAL'
                    WHERE source = 'MANUAL';
                `);
                await client.query(`
                    ALTER TABLE time_logs ALTER COLUMN project_id DROP NOT NULL;
                    ALTER TABLE active_timers ALTER COLUMN project_id DROP NOT NULL;
                    DO $$
                    DECLARE
                        r RECORD;
                    BEGIN
                        FOR r IN
                            SELECT c.conname, t.relname
                            FROM pg_constraint c
                            JOIN pg_class t ON t.oid = c.conrelid
                            JOIN pg_namespace n ON n.oid = t.relnamespace
                            WHERE n.nspname = current_schema()
                              AND t.relname IN ('time_logs', 'active_timers')
                              AND c.contype = 'c'
                              AND pg_get_constraintdef(c.oid) ILIKE '%work_type%'
                              AND pg_get_constraintdef(c.oid) NOT ILIKE '%OTHER%'
                        LOOP
                            EXECUTE format('ALTER TABLE %I.%I DROP CONSTRAINT %I', current_schema(), r.relname, r.conname);
                        END LOOP;
                        IF NOT EXISTS (
                            SELECT 1 FROM pg_constraint c
                            JOIN pg_class t ON t.oid = c.conrelid
                            JOIN pg_namespace n ON n.oid = t.relnamespace
                            WHERE n.nspname = current_schema() AND t.relname = 'time_logs' AND c.conname = 'time_logs_work_type_check'
                        ) THEN
                            ALTER TABLE time_logs ADD CONSTRAINT time_logs_work_type_check CHECK (work_type IN ('BASELINE', 'CHANGE_REQUEST', 'OTHER'));
                        END IF;
                        IF NOT EXISTS (
                            SELECT 1 FROM pg_constraint c
                            JOIN pg_class t ON t.oid = c.conrelid
                            JOIN pg_namespace n ON n.oid = t.relnamespace
                            WHERE n.nspname = current_schema() AND t.relname = 'active_timers' AND c.conname = 'active_timers_work_type_check'
                        ) THEN
                            ALTER TABLE active_timers ADD CONSTRAINT active_timers_work_type_check CHECK (work_type IN ('BASELINE', 'CHANGE_REQUEST', 'OTHER'));
                        END IF;
                        IF NOT EXISTS (
                            SELECT 1 FROM pg_constraint c
                            JOIN pg_class t ON t.oid = c.conrelid
                            JOIN pg_namespace n ON n.oid = t.relnamespace
                            WHERE n.nspname = current_schema() AND t.relname = 'time_logs' AND c.conname = 'time_logs_verification_mode_check'
                        ) THEN
                            ALTER TABLE time_logs ADD CONSTRAINT time_logs_verification_mode_check CHECK (
                                (source = 'TIMER' AND verification_mode = 'AUTO_VERIFIED' AND status IN ('APPROVED', 'LOCKED'))
                                OR (source = 'MANUAL' AND verification_mode = 'REQUIRES_APPROVAL')
                            );
                        END IF;
                    END $$;
                    CREATE INDEX IF NOT EXISTS idx_time_logs_status_date ON time_logs (status, logged_date);
                    CREATE INDEX IF NOT EXISTS idx_time_logs_source_status ON time_logs (source, status, logged_date);
                    CREATE INDEX IF NOT EXISTS idx_time_logs_billable ON time_logs (is_billable, work_category);
                `);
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
