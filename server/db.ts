import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export interface RunResult {
  lastInsertRowid: number | bigint;
  changes: number | bigint;
}

export interface StatementLike {
  get(...params: unknown[]): Record<string, unknown> | undefined;
  all(...params: unknown[]): Array<Record<string, unknown>>;
  run(...params: unknown[]): RunResult;
}

export interface DbLike {
  exec(sql: string): void;
  prepare(sql: string): StatementLike;
  close(): void;
}

const isServerless = Boolean(process.env.NETLIFY || process.env.AWS_LAMBDA_FUNCTION_NAME);
const DATA_DIR = path.resolve(process.cwd(), 'server', 'data');
export const DB_PATH =
  process.env.KITS_DB_PATH ||
  (isServerless ? path.join(os.tmpdir(), 'kits_results.db') : path.join(DATA_DIR, 'kits_results.db'));

let dbInstance: DbLike | null = null;
let initPromise: Promise<DbLike> | null = null;

function createSqlJsAdapter(sqlDb: {
  run: (sql: string, params?: unknown[]) => void;
  exec: (sql: string) => Array<{ columns: string[]; values: unknown[][] }>;
  prepare: (sql: string) => {
    bind: (params?: unknown[]) => boolean;
    step: () => boolean;
    getAsObject: () => Record<string, unknown>;
    free: () => void;
  };
  getRowsModified: () => number;
  export: () => Uint8Array;
  close: () => void;
}): DbLike {
  let inTransaction = false;

  const persistToDisk = () => {
    try {
      fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
      fs.writeFileSync(DB_PATH, Buffer.from(sqlDb.export()));
    } catch {
      // Ignore ephemeral filesystem errors if directory is unavailable
    }
  };

  return {
    exec(sql: string) {
      const upper = sql.trim().toUpperCase();
      if (upper.startsWith('BEGIN')) {
        inTransaction = true;
      }
      sqlDb.run(sql);
      if (upper.startsWith('COMMIT')) {
        inTransaction = false;
        persistToDisk();
      } else if (upper.startsWith('ROLLBACK')) {
        inTransaction = false;
      }
    },
    prepare(sql: string): StatementLike {
      const bindArgs = (params: unknown[]) =>
        params.map((p) => (p === undefined ? null : p));

      return {
        get(...params: unknown[]) {
          const stmt = sqlDb.prepare(sql);
          try {
            if (params.length > 0) stmt.bind(bindArgs(params));
            if (!stmt.step()) return undefined;
            return stmt.getAsObject();
          } finally {
            stmt.free();
          }
        },
        all(...params: unknown[]) {
          const stmt = sqlDb.prepare(sql);
          const rows: Array<Record<string, unknown>> = [];
          try {
            if (params.length > 0) stmt.bind(bindArgs(params));
            while (stmt.step()) {
              rows.push(stmt.getAsObject());
            }
            return rows;
          } finally {
            stmt.free();
          }
        },
        run(...params: unknown[]) {
          const stmt = sqlDb.prepare(sql);
          try {
            if (params.length > 0) stmt.bind(bindArgs(params));
            stmt.step();
          } finally {
            stmt.free();
          }
          const changes = sqlDb.getRowsModified();
          const rowIdRes = sqlDb.exec('SELECT last_insert_rowid()');
          const lastInsertRowid = Number(rowIdRes[0]?.values?.[0]?.[0] ?? 0);
          if (!inTransaction) {
            persistToDisk();
          }
          return { lastInsertRowid, changes };
        },
      };
    },
    close() {
      persistToDisk();
      sqlDb.close();
    },
  };
}

export async function initDb(): Promise<DbLike> {
  if (dbInstance) return dbInstance;
  if (initPromise) return initPromise;

  initPromise = (async () => {
    // Prefer native node:sqlite locally on Node 22.5+/24; use embedded sql-wasm-inline in serverless
    // or if node:sqlite is unavailable on the host runtime (e.g. Node 20 Lambda).
    if (!isServerless) {
      try {
        const sqliteMod = await import('node:sqlite');
        fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
        const nativeDb = new sqliteMod.DatabaseSync(DB_PATH) as unknown as DbLike;
        nativeDb.exec('PRAGMA journal_mode = WAL;');
        nativeDb.exec('PRAGMA foreign_keys = ON;');
        initializeSchema(nativeDb);
        dbInstance = nativeDb;
        return nativeDb;
      } catch {
        // Fall back to sql-wasm-inline
      }
    }

    const sqlJsMod = await import('sql.js/dist/sql-wasm-inline.js');
    const initSqlJs = (sqlJsMod.default || sqlJsMod) as () => Promise<{
      Database: new (data?: Uint8Array) => Parameters<typeof createSqlJsAdapter>[0];
    }>;
    const SQL = await initSqlJs();

    let existingBytes: Uint8Array | undefined;
    try {
      if (fs.existsSync(DB_PATH)) {
        existingBytes = new Uint8Array(fs.readFileSync(DB_PATH));
      }
    } catch {
      existingBytes = undefined;
    }

    const sqlDb = existingBytes ? new SQL.Database(existingBytes) : new SQL.Database();
    const adapter = createSqlJsAdapter(sqlDb);
    adapter.exec('PRAGMA foreign_keys = ON;');
    initializeSchema(adapter);
    dbInstance = adapter;
    return adapter;
  })();

  return initPromise;
}

export function getDb(): DbLike {
  if (!dbInstance) {
    throw new Error('Database not initialized. Call await initDb() first.');
  }
  return dbInstance;
}

export function closeDb(): void {
  if (dbInstance) {
    dbInstance.close();
    dbInstance = null;
    initPromise = null;
  }
}

export function initializeSchema(db: DbLike): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS students (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      roll_number TEXT NOT NULL UNIQUE,
      full_name TEXT NOT NULL,
      programme TEXT NOT NULL DEFAULT 'B.Tech CSE (AI & ML)',
      institution TEXT NOT NULL DEFAULT 'KITS Ramtek',
      university TEXT NOT NULL DEFAULT 'RTMNU',
      academic_level TEXT NOT NULL DEFAULT 'First Year',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS subjects (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      subject_code TEXT NOT NULL UNIQUE,
      subject_name TEXT NOT NULL,
      maximum_marks INTEGER NOT NULL CHECK (maximum_marks > 0),
      display_order INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS examinations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      examination_code TEXT NOT NULL UNIQUE,
      examination_name TEXT NOT NULL,
      academic_year TEXT NOT NULL DEFAULT '2026-27',
      semester TEXT NOT NULL DEFAULT 'Semester 1',
      display_order INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS marks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
      subject_id INTEGER NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
      examination_id INTEGER NOT NULL REFERENCES examinations(id) ON DELETE CASCADE,
      marks_obtained INTEGER NULL,
      status TEXT NOT NULL CHECK (status IN ('AVAILABLE', 'PENDING', 'ABSENT')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE (student_id, subject_id, examination_id),
      CHECK (
        (status = 'AVAILABLE' AND marks_obtained IS NOT NULL AND marks_obtained >= 0 AND marks_obtained <= 20)
        OR
        (status IN ('PENDING', 'ABSENT') AND marks_obtained IS NULL)
      )
    );

    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT NOT NULL UNIQUE,
      email TEXT NULL,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL CHECK (role IN ('student', 'admin')),
      must_change_password INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS profiles (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
      student_id INTEGER NULL REFERENCES students(id) ON DELETE SET NULL,
      role TEXT NOT NULL CHECK (role IN ('student', 'admin')),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS password_resets (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      token_hash TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      used_at TEXT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS import_batches (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      admin_id INTEGER NOT NULL REFERENCES users(id),
      examination_id INTEGER NOT NULL REFERENCES examinations(id),
      subject_id INTEGER NOT NULL REFERENCES subjects(id),
      filename TEXT NOT NULL,
      total_rows INTEGER NOT NULL,
      updated_count INTEGER NOT NULL,
      skipped_count INTEGER NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      admin_id INTEGER NOT NULL REFERENCES users(id),
      batch_id INTEGER NULL REFERENCES import_batches(id) ON DELETE SET NULL,
      student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
      examination_id INTEGER NOT NULL REFERENCES examinations(id) ON DELETE CASCADE,
      subject_id INTEGER NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
      previous_value TEXT NOT NULL,
      new_value TEXT NOT NULL,
      action_type TEXT NOT NULL DEFAULT 'MANUAL_UPDATE',
      note TEXT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_marks_student_exam ON marks(student_id, examination_id);
    CREATE INDEX IF NOT EXISTS idx_audit_logs_created ON audit_logs(created_at DESC);
  `);
}
