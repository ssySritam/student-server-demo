// db.js - SQLite initialization and helper
const Database = require('better-sqlite3');
const fs = require('fs');
const path = require('path');

const DB_PATH = path.join(__dirname, 'data', 'students.db');
const MIGRATION = fs.readFileSync(path.join(__dirname, 'migrations.sql'), 'utf8');

if (!fs.existsSync(path.join(__dirname, 'data'))) {
  fs.mkdirSync(path.join(__dirname, 'data'));
}

const db = new Database(DB_PATH);
db.exec(MIGRATION);

module.exports = db;
