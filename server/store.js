import mysql from 'mysql2/promise';

const required = ['DB_HOST', 'DB_NAME', 'DB_USER', 'DB_PASSWORD'];
let pool;

function connectionPool() {
  if (pool) return pool;
  const missing = required.filter(key => !process.env[key]);
  if (missing.length) {
    throw new Error(`Missing database configuration: ${missing.join(', ')}`);
  }
  pool = mysql.createPool({
    host: process.env.DB_HOST,
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
    waitForConnections: true,
    connectionLimit: 5,
    queueLimit: 0,
    charset: 'utf8mb4',
    timezone: 'Z',
    connectTimeout: 10_000
  });
  return pool;
}

export async function initialize() {
  await connectionPool().query(`
    CREATE TABLE IF NOT EXISTS inquiries (
      id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
      type ENUM('contact', 'care_request', 'application') NOT NULL,
      name VARCHAR(100) NOT NULL,
      email VARCHAR(150) NULL,
      phone VARCHAR(25) NULL,
      payload JSON NOT NULL,
      status ENUM('new', 'in_progress', 'done') NOT NULL DEFAULT 'new',
      notes TEXT NOT NULL,
      ip VARCHAR(45) NULL,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (id),
      KEY idx_inquiries_type (type),
      KEY idx_inquiries_status (status),
      KEY idx_inquiries_created (created_at)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);
}

export async function add(row) {
  const [result] = await connectionPool().execute(
    `INSERT INTO inquiries (type, name, email, phone, payload, notes, ip)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [row.type, row.name, row.email || null, row.phone || null, JSON.stringify(row.payload), '', row.ip || null]
  );
  return Number(result.insertId);
}

export async function list({ type = '', status = '', q = '', limit = 500 } = {}) {
  const clauses = [];
  const values = [];
  if (type) {
    clauses.push('type = ?');
    values.push(type);
  }
  if (status) {
    clauses.push('status = ?');
    values.push(status);
  }
  if (q) {
    const like = `%${q}%`;
    clauses.push('(name LIKE ? OR email LIKE ? OR phone LIKE ? OR CAST(payload AS CHAR) LIKE ?)');
    values.push(like, like, like, like);
  }
  const cappedLimit = Math.max(1, Math.min(Number(limit) || 500, 100_000));
  const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
  const [rows] = await connectionPool().execute(
    `SELECT id, type, status, name, email, phone, payload, notes, created_at
     FROM inquiries ${where} ORDER BY created_at DESC LIMIT ${cappedLimit}`,
    values
  );
  return rows.map(row => ({
    ...row,
    id: Number(row.id),
    payload: typeof row.payload === 'string' ? JSON.parse(row.payload) : row.payload || {},
    created_at: new Date(row.created_at).toISOString()
  }));
}

export async function stats() {
  const [rows] = await connectionPool().query(
    'SELECT type, status, COUNT(*) AS count FROM inquiries GROUP BY type, status'
  );
  const result = { total: 0, new: 0, care_request: 0, contact: 0, application: 0 };
  for (const row of rows) {
    const count = Number(row.count);
    result.total += count;
    result[row.type] += count;
    if (row.status === 'new') result.new += count;
  }
  return result;
}

export async function update(id, { status, notes } = {}) {
  const fields = [];
  const values = [];
  if (status) {
    fields.push('status = ?');
    values.push(status);
  }
  if (typeof notes === 'string') {
    fields.push('notes = ?');
    values.push(notes.slice(0, 4000));
  }
  if (fields.length) {
    values.push(id);
    await connectionPool().execute(`UPDATE inquiries SET ${fields.join(', ')} WHERE id = ?`, values);
  }
}

export async function remove(id) {
  await connectionPool().execute('DELETE FROM inquiries WHERE id = ?', [id]);
}

export async function close() {
  if (pool) await pool.end();
}
