-- Project Management System (PMS) Normalized PostgreSQL Schema

CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    employee_code TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL CHECK (role IN ('ADMIN', 'EMPLOYEE')),
    department TEXT,
    designation TEXT,
    avatar_initials TEXT,
    status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'INACTIVE')),
    email_prefs_task_assign BOOLEAN NOT NULL DEFAULT TRUE,
    email_prefs_task_update BOOLEAN NOT NULL DEFAULT TRUE,
    email_prefs_approval BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS notifications (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    message TEXT NOT NULL,
    type TEXT,
    is_read BOOLEAN NOT NULL DEFAULT FALSE,
    email_sent BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_notifications_user_created ON notifications (user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS password_reset_tokens (
    token TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires_at TIMESTAMPTZ NOT NULL,
    used BOOLEAN NOT NULL DEFAULT FALSE
);

CREATE TABLE IF NOT EXISTS refresh_tokens (
    token TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires_at TIMESTAMPTZ NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_refresh_tokens_user_id ON refresh_tokens (user_id);

-- 1. Master Client Directory
CREATE TABLE IF NOT EXISTS clients (
    id TEXT PRIMARY KEY,
    client_name TEXT NOT NULL,
    company_name TEXT,
    country TEXT NOT NULL DEFAULT 'United States',
    default_currency TEXT NOT NULL DEFAULT 'USD',
    email TEXT,
    phone TEXT,
    status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'INACTIVE')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_clients_name ON clients (client_name);

-- 2. Projects (Tied to a Client, with manual setup cost & locked FX rate)
CREATE TABLE IF NOT EXISTS projects (
    id TEXT PRIMARY KEY,
    project_code TEXT NOT NULL UNIQUE,
    title TEXT NOT NULL,
    client_id TEXT NOT NULL REFERENCES clients(id) ON DELETE RESTRICT,
    currency_code TEXT NOT NULL DEFAULT 'USD',
    estimated_hours NUMERIC(10, 2) NOT NULL DEFAULT 0 CHECK (estimated_hours >= 0),
    hourly_client_rate NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (hourly_client_rate >= 0),
    manual_project_cost NUMERIC(14, 2) NOT NULL DEFAULT 0 CHECK (manual_project_cost >= 0),
    manual_exchange_rate NUMERIC(12, 4) NOT NULL DEFAULT 1 CHECK (manual_exchange_rate > 0),
    base_revenue_locked NUMERIC(14, 2) NOT NULL DEFAULT 0 CHECK (base_revenue_locked >= 0 AND base_revenue_locked = ROUND(manual_project_cost * manual_exchange_rate, 2)),
    status TEXT NOT NULL DEFAULT 'PLANNING' CHECK (status IN ('PLANNING', 'ACTIVE', 'ON_HOLD', 'COMPLETED', 'CANCELLED')),
    start_date DATE NOT NULL,
    end_date DATE,
    CHECK (end_date IS NULL OR end_date >= start_date),
    description TEXT,
    created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_projects_client_id ON projects (client_id);
CREATE INDEX IF NOT EXISTS idx_projects_status_start ON projects (status, start_date);

-- 3. Core Team Assignments (Project-specific fixed pay)
CREATE TABLE IF NOT EXISTS project_assignments (
    id TEXT PRIMARY KEY,
    project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    employee_id TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    assigned_role TEXT NOT NULL,
    allocated_hours NUMERIC(10, 2) NOT NULL DEFAULT 0 CHECK (allocated_hours >= 0),
    fixed_pay_amount NUMERIC(14, 2) NOT NULL DEFAULT 0 CHECK (fixed_pay_amount >= 0),
    payout_status TEXT NOT NULL DEFAULT 'PENDING' CHECK (payout_status IN ('PENDING', 'APPROVED', 'PAID')),
    assigned_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (project_id, employee_id)
);
CREATE INDEX IF NOT EXISTS idx_project_assignments_employee ON project_assignments (employee_id);

-- 4. Last-Minute Client Changes
CREATE TABLE IF NOT EXISTS change_requests (
    id TEXT PRIMARY KEY,
    project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    description TEXT,
    is_billable BOOLEAN NOT NULL DEFAULT TRUE,
    client_extra_fee NUMERIC(14, 2) NOT NULL DEFAULT 0 CHECK (client_extra_fee >= 0),
    extra_revenue_base NUMERIC(14, 2) NOT NULL DEFAULT 0 CHECK (extra_revenue_base >= 0),
    CHECK (is_billable = TRUE OR (client_extra_fee = 0 AND extra_revenue_base = 0)),
    status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('PLANNING', 'ACTIVE', 'ON_HOLD', 'COMPLETED', 'CANCELLED')),
    requested_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    completed_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_change_requests_project ON change_requests (project_id);

-- 5. Selective Staffing & Differential Pay for Last-Minute Changes
CREATE TABLE IF NOT EXISTS change_request_assignments (
    id TEXT PRIMARY KEY,
    change_request_id TEXT NOT NULL REFERENCES change_requests(id) ON DELETE CASCADE,
    employee_id TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    pay_model TEXT NOT NULL DEFAULT 'FLAT' CHECK (pay_model IN ('FLAT', 'HOURLY')),
    hours_worked NUMERIC(10, 2) NOT NULL DEFAULT 0 CHECK (hours_worked >= 0),
    rate_or_flat_fee NUMERIC(14, 2) NOT NULL DEFAULT 0 CHECK (rate_or_flat_fee >= 0),
    extra_pay_amount NUMERIC(14, 2) NOT NULL DEFAULT 0 CHECK (extra_pay_amount >= 0),
    CHECK (extra_pay_amount = CASE WHEN pay_model = 'HOURLY' THEN ROUND(hours_worked * rate_or_flat_fee, 2) ELSE ROUND(rate_or_flat_fee, 2) END),
    payout_status TEXT NOT NULL DEFAULT 'PENDING' CHECK (payout_status IN ('PENDING', 'APPROVED', 'PAID')),
    assigned_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (change_request_id, employee_id)
);
CREATE INDEX IF NOT EXISTS idx_cr_assignments_employee ON change_request_assignments (employee_id);

-- 5b. Task Categories (Master list of work types selectable in timer & manual entry)
CREATE TABLE IF NOT EXISTS task_categories (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL UNIQUE,
    work_category TEXT NOT NULL DEFAULT 'BILLABLE' CHECK (work_category IN ('BILLABLE', 'NON_BILLABLE')),
    is_billable BOOLEAN NOT NULL DEFAULT TRUE,
    CHECK ((work_category = 'BILLABLE' AND is_billable = TRUE) OR (work_category = 'NON_BILLABLE' AND is_billable = FALSE)),
    is_notes_required BOOLEAN NOT NULL DEFAULT FALSE,
    default_rate NUMERIC(12, 2) CHECK (default_rate IS NULL OR default_rate >= 0),
    status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'INACTIVE')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 6. Time Logs (Separates BASELINE / CHANGE_REQUEST / OTHER work, and BILLABLE / NON_BILLABLE; project_id NULL = Other)
CREATE TABLE IF NOT EXISTS time_logs (
    id TEXT PRIMARY KEY,
    project_id TEXT REFERENCES projects(id) ON DELETE CASCADE,
    employee_id TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    change_request_id TEXT REFERENCES change_requests(id) ON DELETE SET NULL,
    task_category_id TEXT REFERENCES task_categories(id) ON DELETE SET NULL,
    work_type TEXT NOT NULL DEFAULT 'BASELINE' CHECK (work_type IN ('BASELINE', 'CHANGE_REQUEST', 'OTHER')),
    work_category TEXT NOT NULL DEFAULT 'BILLABLE' CHECK (work_category IN ('BILLABLE', 'NON_BILLABLE')),
    is_billable BOOLEAN NOT NULL DEFAULT TRUE,
    CHECK ((work_category = 'BILLABLE' AND is_billable = TRUE) OR (work_category = 'NON_BILLABLE' AND is_billable = FALSE)),
    hours_logged NUMERIC(8, 2) NOT NULL,
    duration_ms BIGINT NOT NULL DEFAULT 0,
    logged_date DATE NOT NULL,
    start_time TIMESTAMPTZ,
    end_time TIMESTAMPTZ,
    notes TEXT,
    source TEXT NOT NULL DEFAULT 'MANUAL' CHECK (source IN ('MANUAL', 'TIMER')),
    verification_mode TEXT NOT NULL DEFAULT 'REQUIRES_APPROVAL' CHECK (verification_mode IN ('AUTO_VERIFIED', 'REQUIRES_APPROVAL')),
    status TEXT NOT NULL DEFAULT 'APPROVED' CHECK (status IN ('DRAFT', 'SUBMITTED', 'APPROVED', 'REJECTED', 'LOCKED')),
    CHECK (
        (source = 'TIMER' AND verification_mode = 'AUTO_VERIFIED' AND status IN ('APPROVED', 'LOCKED'))
        OR (source = 'MANUAL' AND verification_mode = 'REQUIRES_APPROVAL')
    ),
    submitted_at TIMESTAMPTZ,
    approved_by TEXT REFERENCES users(id) ON DELETE SET NULL,
    approved_by_name TEXT,
    approved_at TIMESTAMPTZ,
    rejected_reason TEXT,
    locked_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_time_logs_project_employee ON time_logs (project_id, employee_id);
CREATE INDEX IF NOT EXISTS idx_time_logs_logged_date ON time_logs (logged_date);

-- 7. Active Live Timers (Single open timer per employee; project_id NULL = Other)
CREATE TABLE IF NOT EXISTS active_timers (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
    project_id TEXT REFERENCES projects(id) ON DELETE CASCADE,
    change_request_id TEXT REFERENCES change_requests(id) ON DELETE SET NULL,
    task_category_id TEXT REFERENCES task_categories(id) ON DELETE SET NULL,
    work_type TEXT NOT NULL DEFAULT 'BASELINE' CHECK (work_type IN ('BASELINE', 'CHANGE_REQUEST', 'OTHER')),
    work_category TEXT NOT NULL DEFAULT 'BILLABLE' CHECK (work_category IN ('BILLABLE', 'NON_BILLABLE')),
    is_billable BOOLEAN NOT NULL DEFAULT TRUE,
    status TEXT NOT NULL CHECK (status IN ('RUNNING', 'PAUSED')),
    first_started_at TIMESTAMPTZ,
    start_time TIMESTAMPTZ,
    accumulated_ms BIGINT NOT NULL DEFAULT 0,
    logged_date DATE NOT NULL,
    notes TEXT
);

-- 8. Immutable Payout Ledger (Source of truth for 6-month audits)
CREATE TABLE IF NOT EXISTS payout_ledger (
    id TEXT PRIMARY KEY,
    employee_id TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE RESTRICT,
    change_request_id TEXT REFERENCES change_requests(id) ON DELETE SET NULL,
    assignment_id TEXT,
    cr_assignment_id TEXT,
    payout_type TEXT NOT NULL CHECK (payout_type IN ('PROJECT_BASE_PAY', 'LAST_MINUTE_CHANGE_PAY')),
    amount_base NUMERIC(14, 2) NOT NULL CHECK (amount_base >= 0),
    status TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'APPROVED', 'PAID')),
    approved_at TIMESTAMPTZ,
    paid_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_payout_ledger_employee_paid ON payout_ledger (employee_id, paid_at);
CREATE INDEX IF NOT EXISTS idx_payout_ledger_project ON payout_ledger (project_id);
CREATE UNIQUE INDEX IF NOT EXISTS idx_payout_ledger_base_assignment ON payout_ledger (assignment_id) WHERE payout_type = 'PROJECT_BASE_PAY' AND assignment_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS idx_payout_ledger_cr_assignment ON payout_ledger (cr_assignment_id) WHERE payout_type = 'LAST_MINUTE_CHANGE_PAY' AND cr_assignment_id IS NOT NULL;

-- 9. Audit Logs & App Settings
CREATE TABLE IF NOT EXISTS audit_logs (
    id TEXT PRIMARY KEY,
    timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    module TEXT NOT NULL,
    action TEXT NOT NULL,
    severity TEXT NOT NULL DEFAULT 'INFO',
    performed_by JSONB NOT NULL DEFAULT '{}'::jsonb,
    target JSONB NOT NULL DEFAULT '{}'::jsonb,
    summary TEXT,
    details TEXT,
    metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
    changes JSONB
);
CREATE INDEX IF NOT EXISTS idx_audit_logs_timestamp ON audit_logs (timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_module ON audit_logs (module, timestamp DESC);

CREATE TABLE IF NOT EXISTS settings (
    key TEXT PRIMARY KEY,
    value JSONB NOT NULL DEFAULT '{}'::jsonb,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 10. Company Calendar Events (Admin-managed, visible to both Admin and Employee)
CREATE TABLE IF NOT EXISTS calendar_events (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    description TEXT,
    event_date DATE NOT NULL,
    start_time TIME,
    end_time TIME,
    is_all_day BOOLEAN NOT NULL DEFAULT FALSE,
    event_type TEXT NOT NULL DEFAULT 'MEETING' CHECK (event_type IN ('MEETING', 'DEADLINE', 'MILESTONE', 'HOLIDAY', 'COMPANY', 'OTHER')),
    location TEXT,
    project_id TEXT REFERENCES projects(id) ON DELETE SET NULL,
    created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CHECK (is_all_day = TRUE OR end_time IS NULL OR (start_time IS NOT NULL AND end_time > start_time))
);
CREATE INDEX IF NOT EXISTS idx_calendar_events_date ON calendar_events (event_date ASC, start_time ASC NULLS FIRST);
