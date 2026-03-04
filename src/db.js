const path = require("path");
const fs = require("fs");
const initSqlJs = require("sql.js");
const logger = require("./logger");

const DB_PATH = path.join(__dirname, "..", "data", "notifications.db");

let db;

async function init() {
  const SQL = await initSqlJs();

  // Load existing database if it exists
  if (fs.existsSync(DB_PATH)) {
    const buffer = fs.readFileSync(DB_PATH);
    db = new SQL.Database(buffer);
    logger.debug("Loaded existing database from disk");
  } else {
    db = new SQL.Database();
    logger.debug("Created new in-memory database");
  }

  db.run(`
    CREATE TABLE IF NOT EXISTS sent_notifications (
      event_id   TEXT PRIMARY KEY,
      phone      TEXT NOT NULL,
      sent_at    TEXT NOT NULL,
      event_time TEXT NOT NULL,
      customer   TEXT
    )
  `);

  // Clean up old records (older than 7 days)
  db.run(`
    DELETE FROM sent_notifications
    WHERE sent_at < datetime('now', '-7 days')
  `);

  save();
  logger.info("Notification database initialized", DB_PATH);
}

function save() {
  const dir = path.dirname(DB_PATH);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  const data = db.export();
  fs.writeFileSync(DB_PATH, Buffer.from(data));
}

function alreadyNotified(eventId) {
  const stmt = db.prepare("SELECT 1 FROM sent_notifications WHERE event_id = ?");
  stmt.bind([eventId]);
  const found = stmt.step();
  stmt.free();
  return found;
}

function recordNotification({ eventId, phone, eventTime, customer }) {
  db.run(
    `INSERT OR IGNORE INTO sent_notifications (event_id, phone, sent_at, event_time, customer)
     VALUES (?, ?, datetime('now'), ?, ?)`,
    [eventId, phone, eventTime, customer]
  );
  save();
}

function close() {
  if (db) {
    save();
    db.close();
    logger.debug("Database connection closed");
  }
}

module.exports = { init, alreadyNotified, recordNotification, close };
