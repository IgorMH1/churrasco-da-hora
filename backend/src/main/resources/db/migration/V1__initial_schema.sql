-- V1__initial_schema.sql
-- Reconciled baseline schema extracted from production Supabase PostgreSQL (Wave 0).
-- Establishes the exact legacy tables and column types before Wave 1 multi-tenant & RBAC evolution.

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  phone_anatel TEXT NOT NULL,
  cpf_cnpj TEXT,
  password TEXT NOT NULL,
  role TEXT NOT NULL,
  specialty TEXT,
  company_name TEXT,
  daily_rate NUMERIC DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'ATIVO'::text,
  password_changed_at_iso TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS clients (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT,
  phone_anatel TEXT,
  cpf_cnpj TEXT,
  status TEXT NOT NULL DEFAULT 'ATIVO'::text,
  password_changed_at_iso TEXT
);

CREATE TABLE IF NOT EXISTS staff (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT,
  phone_anatel TEXT,
  staff_type TEXT NOT NULL DEFAULT 'EXTERNA_TERCEIRO'::text,
  specialty TEXT,
  company_name TEXT,
  daily_rate NUMERIC NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'ATIVO'::text,
  password_changed_at_iso TEXT
);

CREATE TABLE IF NOT EXISTS events (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  event_type TEXT NOT NULL,
  honoree_name TEXT NOT NULL,
  client_name TEXT NOT NULL,
  client_email TEXT,
  responsible_admin TEXT NOT NULL,
  event_date TEXT NOT NULL,
  start_time TEXT NOT NULL,
  end_time TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'PENDENTE'::text,
  google_calendar_event_id TEXT,
  support_team JSONB NOT NULL DEFAULT '[]'::jsonb,
  confirmed_staff JSONB NOT NULL DEFAULT '[]'::jsonb,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS backup_logs (
  id TEXT PRIMARY KEY,
  scope TEXT NOT NULL,
  format TEXT NOT NULL,
  exported_at_gmt3 TEXT NOT NULL,
  exported_by TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Non-unique lookup indexes safe for legacy datasets
CREATE INDEX IF NOT EXISTS idx_users_email ON users (email);
CREATE INDEX IF NOT EXISTS idx_users_role_status ON users (role, status);
CREATE INDEX IF NOT EXISTS idx_clients_email ON clients (email);
CREATE INDEX IF NOT EXISTS idx_staff_status ON staff (status);
CREATE INDEX IF NOT EXISTS idx_events_date_status ON events (event_date, status);
CREATE INDEX IF NOT EXISTS idx_backup_logs_created_at ON backup_logs (created_at DESC);