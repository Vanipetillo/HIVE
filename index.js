'use strict';

const sqlite3 = require('sqlite3').verbose();
const { open } = require('sqlite');
const path = require('path');

const DB_PATH = process.env.DB_PATH || path.join(__dirname, '../../data/buzz.db');

let _db = null;

/**
 * Returns a singleton SQLite connection.
 * Runs migrations on first open.
 */
async function getDb() {
  if (_db) return _db;

  _db = await open({ filename: DB_PATH, driver: sqlite3.Database });

  await _db.exec('PRAGMA journal_mode = WAL;');
  await _db.exec('PRAGMA foreign_keys = ON;');

  await migrate(_db);
  return _db;
}

async function migrate(db) {
  await db.exec(`
    CREATE TABLE IF NOT EXISTS buzz_events (
      id               INTEGER PRIMARY KEY AUTOINCREMENT,
      source_type      TEXT    NOT NULL CHECK(source_type IN ('message_text','reaction')),
      giver_user_id    TEXT    NOT NULL,
      receiver_user_id TEXT    NOT NULL,
      channel_id       TEXT    NOT NULL,
      message_ts       TEXT    NOT NULL,
      event_ts         TEXT    NOT NULL,
      raw_text_snapshot TEXT,
      dedupe_key       TEXT    NOT NULL UNIQUE,
      created_at       TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
    );

    CREATE INDEX IF NOT EXISTS idx_buzz_receiver    ON buzz_events(receiver_user_id);
    CREATE INDEX IF NOT EXISTS idx_buzz_giver       ON buzz_events(giver_user_id);
    CREATE INDEX IF NOT EXISTS idx_buzz_channel     ON buzz_events(channel_id);
    CREATE INDEX IF NOT EXISTS idx_buzz_event_ts    ON buzz_events(event_ts);
  `);
}

/**
 * Lazy-initialised db proxy.
 * Usage: await db.run(...), await db.all(...), await db.get(...)
 */
const db = new Proxy(
  {},
  {
    get(_, method) {
      return async (...args) => {
        const conn = await getDb();
        return conn[method](...args);
      };
    },
  }
);

module.exports = { db, getDb };
