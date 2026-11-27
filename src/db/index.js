const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { createClient } = require('@supabase/supabase-js');
const { Pool } = require('pg');
const {
  DATABASE_URL,
  DATABASE_SSL,
  SUPABASE_URL,
  SUPABASE_SERVICE_ROLE_KEY,
  dbProvider,
} = require('../config');

let supabase = null;
let pgPool = null;
let pgSchemaPromise = null;
let sqliteDb = null;

if (dbProvider === 'postgres') {
  pgPool = new Pool({
    connectionString: DATABASE_URL,
    ssl: DATABASE_SSL ? { rejectUnauthorized: false } : false,
  });
} else if (dbProvider === 'supabase') {
  supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
    auth: { persistSession: false },
  });
} else {
  const { DatabaseSync } = require('node:sqlite');
  const dataDir = path.join(process.cwd(), 'data');
  fs.mkdirSync(dataDir, { recursive: true });
  const dbPath = process.env.SQLITE_PATH || path.join(dataDir, 'local.db');
  sqliteDb = new DatabaseSync(dbPath);

  sqliteDb.exec(`
    PRAGMA foreign_keys = ON;
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      phone TEXT DEFAULT '',
      roll_no TEXT DEFAULT '',
      password_hash TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS items (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      type TEXT NOT NULL CHECK (type IN ('lost', 'found')),
      category TEXT NOT NULL DEFAULT 'Other',
      description TEXT NOT NULL,
      location TEXT NOT NULL,
      item_date TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'recovered', 'closed')),
      contact_info TEXT DEFAULT '',
      image_url TEXT DEFAULT '',
      image_path TEXT DEFAULT '',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
  `);
}

async function ensurePostgresSchema() {
  if (!pgSchemaPromise) {
    pgSchemaPromise = pgPool
      .query(`
        CREATE TABLE IF NOT EXISTS users (
          id TEXT PRIMARY KEY,
          name TEXT NOT NULL,
          email TEXT NOT NULL UNIQUE,
          phone TEXT DEFAULT '',
          roll_no TEXT DEFAULT '',
          password_hash TEXT NOT NULL,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
        CREATE TABLE IF NOT EXISTS items (
          id TEXT PRIMARY KEY,
          user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          title TEXT NOT NULL,
          type TEXT NOT NULL CHECK (type IN ('lost', 'found')),
          category TEXT NOT NULL DEFAULT 'Other',
          description TEXT NOT NULL,
          location TEXT NOT NULL,
          item_date TEXT NOT NULL,
          status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'recovered', 'closed')),
          contact_info TEXT DEFAULT '',
          image_url TEXT DEFAULT '',
          image_path TEXT DEFAULT '',
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
        CREATE INDEX IF NOT EXISTS idx_items_type ON items(type);
        CREATE INDEX IF NOT EXISTS idx_items_status ON items(status);
        CREATE INDEX IF NOT EXISTS idx_items_category ON items(category);
        CREATE INDEX IF NOT EXISTS idx_items_created_at ON items(created_at DESC);
      `)
      .catch((err) => {
        pgSchemaPromise = null;
        throw err;
      });
  }
  return pgSchemaPromise;
}

function getSupabaseClient() {
  return supabase;
}

async function createUser({ name, email, phone = '', rollNo = '', passwordHash }) {
  const normalizedEmail = email.trim().toLowerCase();

  if (dbProvider === 'postgres') {
    await ensurePostgresSchema();
    const id = crypto.randomUUID();
    const { rows } = await pgPool.query(
      `INSERT INTO users (id, name, email, phone, roll_no, password_hash)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING id, name, email, phone, roll_no, created_at`,
      [id, name.trim(), normalizedEmail, phone.trim(), rollNo.trim(), passwordHash]
    );
    return rows[0];
  }

  if (dbProvider === 'supabase') {
    const { data, error } = await supabase
      .from('users')
      .insert({
        name: name.trim(),
        email: normalizedEmail,
        phone: phone.trim(),
        roll_no: rollNo.trim(),
        password_hash: passwordHash,
      })
      .select('id, name, email, phone, roll_no, created_at')
      .single();

    if (error) throw error;
    return data;
  }

  const id = crypto.randomUUID();
  const createdAt = new Date().toISOString();
  sqliteDb
    .prepare(
      `INSERT INTO users (id, name, email, phone, roll_no, password_hash, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    )
    .run(id, name.trim(), normalizedEmail, phone.trim(), rollNo.trim(), passwordHash, createdAt);

  return {
    id,
    name: name.trim(),
    email: normalizedEmail,
    phone: phone.trim(),
    roll_no: rollNo.trim(),
    created_at: createdAt,
  };
}

async function findUserByEmail(email) {
  const normalizedEmail = email.trim().toLowerCase();

  if (dbProvider === 'postgres') {
    await ensurePostgresSchema();
    const { rows } = await pgPool.query('SELECT * FROM users WHERE email = $1', [normalizedEmail]);
    return rows[0] || null;
  }

  if (dbProvider === 'supabase') {
    const { data, error } = await supabase
      .from('users')
      .select('*')
      .eq('email', normalizedEmail)
      .maybeSingle();

    if (error) throw error;
    return data;
  }

  return sqliteDb.prepare('SELECT * FROM users WHERE email = ?').get(normalizedEmail) || null;
}

async function findUserById(id) {
  if (dbProvider === 'postgres') {
    await ensurePostgresSchema();
    const { rows } = await pgPool.query(
      'SELECT id, name, email, phone, roll_no, created_at FROM users WHERE id = $1',
      [id]
    );
    return rows[0] || null;
  }

  if (dbProvider === 'supabase') {
    const { data, error } = await supabase
      .from('users')
      .select('id, name, email, phone, roll_no, created_at')
      .eq('id', id)
      .maybeSingle();

    if (error) throw error;
    return data;
  }

  return (
    sqliteDb
      .prepare('SELECT id, name, email, phone, roll_no, created_at FROM users WHERE id = ?')
      .get(id) || null
  );
}

async function createItem({
  userId,
  title,
  type,
  category,
  description,
  location,
  itemDate,
  contactInfo = '',
  imageUrl = '',
  imagePath = '',
}) {
  if (dbProvider === 'postgres') {
    await ensurePostgresSchema();
    const id = crypto.randomUUID();
    await pgPool.query(
      `INSERT INTO items (
        id, user_id, title, type, category, description, location,
        item_date, status, contact_info, image_url, image_path
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'open', $9, $10, $11)`,
      [
        id,
        userId,
        title.trim(),
        type,
        category.trim() || 'Other',
        description.trim(),
        location.trim(),
        itemDate,
        contactInfo.trim(),
        imageUrl,
        imagePath,
      ]
    );
    return getItemById(id);
  }

  if (dbProvider === 'supabase') {
    const { data, error } = await supabase
      .from('items')
      .insert({
        user_id: userId,
        title: title.trim(),
        type,
        category: category.trim() || 'Other',
        description: description.trim(),
        location: location.trim(),
        item_date: itemDate,
        status: 'open',
        contact_info: contactInfo.trim(),
        image_url: imageUrl,
        image_path: imagePath,
      })
      .select('*, users(name, email, phone, roll_no)')
      .single();

    if (error) throw error;
    return formatSupabaseItem(data);
  }

  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  sqliteDb
    .prepare(
      `INSERT INTO items (
        id, user_id, title, type, category, description, location,
        item_date, status, contact_info, image_url, image_path, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'open', ?, ?, ?, ?, ?)`
    )
    .run(
      id,
      userId,
      title.trim(),
      type,
      category.trim() || 'Other',
      description.trim(),
      location.trim(),
      itemDate,
      contactInfo.trim(),
      imageUrl,
      imagePath,
      now,
      now
    );

  return getItemById(id);
}

async function listItems({ q = '', type = '', category = '', status = '', userId = '' } = {}) {
  if (dbProvider === 'postgres') {
    await ensurePostgresSchema();
    const clauses = [];
    const params = [];

    if (type) {
      params.push(type);
      clauses.push(`i.type = $${params.length}`);
    }
    if (category) {
      params.push(category);
      clauses.push(`i.category = $${params.length}`);
    }
    if (status) {
      params.push(status);
      clauses.push(`i.status = $${params.length}`);
    }
    if (userId) {
      params.push(userId);
      clauses.push(`i.user_id = $${params.length}`);
    }
    if (q && q.trim()) {
      params.push(`%${q.trim()}%`);
      const idx = params.length;
      clauses.push(
        `(i.title ILIKE $${idx} OR i.description ILIKE $${idx} OR i.location ILIKE $${idx})`
      );
    }

    const whereSql = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
    const { rows } = await pgPool.query(
      `SELECT i.*, u.name AS poster_name, u.email AS poster_email,
              u.phone AS poster_phone, u.roll_no AS poster_roll_no
       FROM items i
       JOIN users u ON u.id = i.user_id
       ${whereSql}
       ORDER BY i.created_at DESC`,
      params
    );
    return rows.map(formatJoinedRow);
  }

  if (dbProvider === 'supabase') {
    let query = supabase
      .from('items')
      .select('*, users(name, email, phone, roll_no)')
      .order('created_at', { ascending: false });

    if (type) query = query.eq('type', type);
    if (category) query = query.eq('category', category);
    if (status) query = query.eq('status', status);
    if (userId) query = query.eq('user_id', userId);
    if (q) {
      const safe = q.replace(/[%_]/g, '').trim();
      if (safe) {
        query = query.or(
          `title.ilike.%${safe}%,description.ilike.%${safe}%,location.ilike.%${safe}%`
        );
      }
    }

    const { data, error } = await query;
    if (error) throw error;
    return (data || []).map(formatSupabaseItem);
  }

  const clauses = [];
  const params = [];

  if (type) {
    clauses.push('i.type = ?');
    params.push(type);
  }
  if (category) {
    clauses.push('i.category = ?');
    params.push(category);
  }
  if (status) {
    clauses.push('i.status = ?');
    params.push(status);
  }
  if (userId) {
    clauses.push('i.user_id = ?');
    params.push(userId);
  }
  if (q && q.trim()) {
    const pattern = `%${q.trim().toLowerCase()}%`;
    clauses.push(
      '(LOWER(i.title) LIKE ? OR LOWER(i.description) LIKE ? OR LOWER(i.location) LIKE ?)'
    );
    params.push(pattern, pattern, pattern);
  }

  const whereSql = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
  const rows = sqliteDb
    .prepare(
      `SELECT i.*, u.name AS poster_name, u.email AS poster_email,
              u.phone AS poster_phone, u.roll_no AS poster_roll_no
       FROM items i
       JOIN users u ON u.id = i.user_id
       ${whereSql}
       ORDER BY i.created_at DESC`
    )
    .all(...params);

  return rows.map(formatJoinedRow);
}

async function getItemById(id) {
  if (dbProvider === 'postgres') {
    await ensurePostgresSchema();
    const { rows } = await pgPool.query(
      `SELECT i.*, u.name AS poster_name, u.email AS poster_email,
              u.phone AS poster_phone, u.roll_no AS poster_roll_no
       FROM items i
       JOIN users u ON u.id = i.user_id
       WHERE i.id = $1`,
      [id]
    );
    return rows[0] ? formatJoinedRow(rows[0]) : null;
  }

  if (dbProvider === 'supabase') {
    const { data, error } = await supabase
      .from('items')
      .select('*, users(name, email, phone, roll_no)')
      .eq('id', id)
      .maybeSingle();

    if (error) throw error;
    return data ? formatSupabaseItem(data) : null;
  }

  const row = sqliteDb
    .prepare(
      `SELECT i.*, u.name AS poster_name, u.email AS poster_email,
              u.phone AS poster_phone, u.roll_no AS poster_roll_no
       FROM items i
       JOIN users u ON u.id = i.user_id
       WHERE i.id = ?`
    )
    .get(id);

  return row ? formatJoinedRow(row) : null;
}

async function updateItemStatus(id, status) {
  const now = new Date().toISOString();

  if (dbProvider === 'postgres') {
    await ensurePostgresSchema();
    await pgPool.query('UPDATE items SET status = $1, updated_at = $2 WHERE id = $3', [
      status,
      now,
      id,
    ]);
    return getItemById(id);
  }

  if (dbProvider === 'supabase') {
    const { data, error } = await supabase
      .from('items')
      .update({ status, updated_at: now })
      .eq('id', id)
      .select('*, users(name, email, phone, roll_no)')
      .single();

    if (error) throw error;
    return formatSupabaseItem(data);
  }

  sqliteDb.prepare('UPDATE items SET status = ?, updated_at = ? WHERE id = ?').run(status, now, id);
  return getItemById(id);
}

async function deleteItem(id) {
  if (dbProvider === 'postgres') {
    await ensurePostgresSchema();
    await pgPool.query('DELETE FROM items WHERE id = $1', [id]);
    return true;
  }

  if (dbProvider === 'supabase') {
    const { error } = await supabase.from('items').delete().eq('id', id);
    if (error) throw error;
    return true;
  }

  sqliteDb.prepare('DELETE FROM items WHERE id = ?').run(id);
  return true;
}

function formatSupabaseItem(row) {
  const poster = row.users || {};
  return {
    id: row.id,
    user_id: row.user_id,
    title: row.title,
    type: row.type,
    category: row.category,
    description: row.description,
    location: row.location,
    item_date: row.item_date,
    status: row.status,
    contact_info: row.contact_info,
    image_url: row.image_url,
    image_path: row.image_path,
    created_at: row.created_at,
    updated_at: row.updated_at,
    poster: {
      name: poster.name || 'Campus Member',
      email: poster.email || '',
      phone: poster.phone || '',
      roll_no: poster.roll_no || '',
    },
  };
}

function formatJoinedRow(row) {
  return {
    id: row.id,
    user_id: row.user_id,
    title: row.title,
    type: row.type,
    category: row.category,
    description: row.description,
    location: row.location,
    item_date: row.item_date,
    status: row.status,
    contact_info: row.contact_info,
    image_url: row.image_url,
    image_path: row.image_path,
    created_at: row.created_at,
    updated_at: row.updated_at,
    poster: {
      name: row.poster_name || 'Campus Member',
      email: row.poster_email || '',
      phone: row.poster_phone || '',
      roll_no: row.poster_roll_no || '',
    },
  };
}

module.exports = {
  getSupabaseClient,
  createUser,
  findUserByEmail,
  findUserById,
  createItem,
  listItems,
  getItemById,
  updateItemStatus,
  deleteItem,
};
