import { DatabaseSync } from 'node:sqlite';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const DATA_DIR = path.resolve(process.cwd(), '.data');
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

const DB_PATH = path.join(DATA_DIR, 'indexity.db');
export const db = new DatabaseSync(DB_PATH);

db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');

db.exec(`
  CREATE TABLE IF NOT EXISTS conversations (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    mode TEXT NOT NULL DEFAULT 'fast',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS messages (
    id TEXT PRIMARY KEY,
    conversation_id TEXT NOT NULL,
    role TEXT NOT NULL,
    content TEXT NOT NULL,
    mode TEXT,
    simple_explain INTEGER NOT NULL DEFAULT 0,
    images_json TEXT,
    sources_json TEXT,
    meta_json TEXT,
    created_at TEXT NOT NULL,
    FOREIGN KEY (conversation_id) REFERENCES conversations(id) ON DELETE CASCADE
  );

  CREATE INDEX IF NOT EXISTS idx_messages_conv ON messages(conversation_id, created_at);

  CREATE TABLE IF NOT EXISTS memories (
    id TEXT PRIMARY KEY,
    content TEXT NOT NULL,
    category TEXT NOT NULL DEFAULT 'preference',
    active INTEGER NOT NULL DEFAULT 1,
    source TEXT NOT NULL DEFAULT 'user',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS pinned_messages (
    message_id TEXT PRIMARY KEY,
    conversation_id TEXT NOT NULL,
    created_at TEXT NOT NULL,
    FOREIGN KEY (message_id) REFERENCES messages(id) ON DELETE CASCADE
  );
`);

function nowIso() {
  return new Date().toISOString();
}

export function listConversations(searchQuery = '') {
  const q = String(searchQuery || '').trim();
  const rows = q
    ? db
        .prepare(`
          SELECT c.*, (SELECT COUNT(*) FROM messages m WHERE m.conversation_id = c.id) AS message_count
          FROM conversations c
          WHERE c.title LIKE ? OR EXISTS (
            SELECT 1 FROM messages m WHERE m.conversation_id = c.id AND m.content LIKE ?
          )
          ORDER BY c.updated_at DESC
        `)
        .all(`%${q}%`, `%${q}%`)
    : db
        .prepare(`
          SELECT c.*, (SELECT COUNT(*) FROM messages m WHERE m.conversation_id = c.id) AS message_count
          FROM conversations c
          ORDER BY c.updated_at DESC
        `)
        .all();

  return rows.map((r) => ({
    id: r.id,
    title: r.title,
    mode: r.mode,
    messageCount: r.message_count || 0,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  }));
}

export function createConversation(title = 'Новый чат', mode = 'fast') {
  const id = crypto.randomUUID();
  const now = nowIso();
  db.prepare(`
    INSERT INTO conversations (id, title, mode, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?)
  `).run(id, title, mode, now, now);
  return { id, title, mode, messageCount: 0, createdAt: now, updatedAt: now };
}

function parseMessageRow(r) {
  let images = [];
  let sources = [];
  let meta = null;
  try {
    images = r.images_json ? JSON.parse(r.images_json) : [];
  } catch {}
  try {
    sources = r.sources_json ? JSON.parse(r.sources_json) : [];
  } catch {}
  try {
    meta = r.meta_json ? JSON.parse(r.meta_json) : null;
  } catch {}
  return {
    id: r.id,
    conversationId: r.conversation_id,
    role: r.role,
    content: r.content,
    mode: r.mode,
    simpleExplain: Boolean(r.simple_explain),
    images,
    sources,
    meta,
    createdAt: r.created_at,
  };
}

export function getConversation(id) {
  const row = db.prepare(`SELECT * FROM conversations WHERE id = ?`).get(id);
  if (!row) return null;
  const msgs = db
    .prepare(`SELECT * FROM messages WHERE conversation_id = ? ORDER BY created_at ASC, rowid ASC`)
    .all(id)
    .map(parseMessageRow);
  return {
    id: row.id,
    title: row.title,
    mode: row.mode,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    messages: msgs,
  };
}

export function addMessage({
  conversationId,
  role,
  content,
  mode = null,
  simpleExplain = false,
  images = [],
  sources = [],
  meta = null,
}) {
  const id = crypto.randomUUID();
  const now = nowIso();
  db.prepare(`
    INSERT INTO messages (
      id, conversation_id, role, content, mode, simple_explain, images_json, sources_json, meta_json, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    conversationId,
    role,
    content,
    mode,
    simpleExplain ? 1 : 0,
    images?.length ? JSON.stringify(images) : null,
    sources?.length ? JSON.stringify(sources) : null,
    meta ? JSON.stringify(meta) : null,
    now
  );
  db.prepare(`UPDATE conversations SET updated_at = ? WHERE id = ?`).run(now, conversationId);
  return parseMessageRow(db.prepare(`SELECT * FROM messages WHERE id = ?`).get(id));
}

export function renameConversation(id, title) {
  db.prepare(`UPDATE conversations SET title = ?, updated_at = ? WHERE id = ?`).run(
    title.trim(),
    nowIso(),
    id
  );
}

export function updateConversationMode(id, mode) {
  db.prepare(`UPDATE conversations SET mode = ?, updated_at = ? WHERE id = ?`).run(mode, nowIso(), id);
}

export function deleteConversation(id) {
  db.prepare(`DELETE FROM conversations WHERE id = ?`).run(id);
}

export function getMessage(id) {
  const row = db.prepare(`SELECT * FROM messages WHERE id = ?`).get(id);
  return row ? parseMessageRow(row) : null;
}

export function listMemories({ onlyActive = false } = {}) {
  const rows = onlyActive
    ? db.prepare(`SELECT * FROM memories WHERE active = 1 ORDER BY updated_at DESC`).all()
    : db.prepare(`SELECT * FROM memories ORDER BY active DESC, updated_at DESC`).all();
  return rows.map((r) => ({
    id: r.id,
    content: r.content,
    category: r.category,
    active: Boolean(r.active),
    source: r.source,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  }));
}

export function addMemory({ content, category = 'preference', source = 'user' }) {
  const clean = String(content || '').trim();
  if (!clean) return null;
  const dup = db.prepare(`SELECT * FROM memories WHERE LOWER(content) = LOWER(?) LIMIT 1`).get(clean);
  if (dup) {
    return {
      id: dup.id,
      content: dup.content,
      category: dup.category,
      active: Boolean(dup.active),
      source: dup.source,
      createdAt: dup.created_at,
      updatedAt: dup.updated_at,
      duplicate: true,
    };
  }
  const id = crypto.randomUUID();
  const now = nowIso();
  db.prepare(`
    INSERT INTO memories (id, content, category, active, source, created_at, updated_at)
    VALUES (?, ?, ?, 1, ?, ?, ?)
  `).run(id, clean, category, source, now, now);
  return {
    id,
    content: clean,
    category,
    active: true,
    source,
    createdAt: now,
    updatedAt: now,
  };
}

export function updateMemory(id, patch) {
  const row = db.prepare(`SELECT * FROM memories WHERE id = ?`).get(id);
  if (!row) return null;
  const content = patch.content !== undefined ? String(patch.content).trim() || row.content : row.content;
  const category = patch.category !== undefined ? String(patch.category) : row.category;
  const active = patch.active !== undefined ? (patch.active ? 1 : 0) : row.active;
  const now = nowIso();
  db.prepare(`UPDATE memories SET content = ?, category = ?, active = ?, updated_at = ? WHERE id = ?`).run(
    content,
    category,
    active,
    now,
    id
  );
  return {
    id,
    content,
    category,
    active: Boolean(active),
    source: row.source,
    createdAt: row.created_at,
    updatedAt: now,
  };
}

export function deleteMemory(id) {
  db.prepare(`DELETE FROM memories WHERE id = ?`).run(id);
}

export function clearMemories() {
  db.prepare(`DELETE FROM memories`).run();
}

export function listPinnedMessages() {
  const rows = db
    .prepare(`
      SELECT m.*, c.title AS conversation_title, p.created_at AS pinned_at
      FROM pinned_messages p
      JOIN messages m ON m.id = p.message_id
      JOIN conversations c ON c.id = p.conversation_id
      ORDER BY p.created_at DESC
    `)
    .all();
  return rows.map((r) => ({
    ...parseMessageRow(r),
    conversationTitle: r.conversation_title,
    pinnedAt: r.pinned_at,
  }));
}

export function togglePinMessage(messageId) {
  const msg = db.prepare(`SELECT id, conversation_id FROM messages WHERE id = ?`).get(messageId);
  if (!msg) return null;
  const existing = db.prepare(`SELECT message_id FROM pinned_messages WHERE message_id = ?`).get(messageId);
  if (existing) {
    db.prepare(`DELETE FROM pinned_messages WHERE message_id = ?`).run(messageId);
    return { messageId, pinned: false };
  }
  db.prepare(`INSERT INTO pinned_messages (message_id, conversation_id, created_at) VALUES (?, ?, ?)`).run(
    messageId,
    msg.conversation_id,
    nowIso()
  );
  return { messageId, pinned: true };
}

export function listPinnedIds() {
  return db.prepare(`SELECT message_id FROM pinned_messages`).all().map((r) => r.message_id);
}
