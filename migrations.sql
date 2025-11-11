-- Create students table (run automatically by db.js)
CREATE TABLE IF NOT EXISTS students (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  student_id TEXT UNIQUE NOT NULL,       -- e.g., "S2025-001"
  first_name TEXT NOT NULL,
  last_name TEXT,
  dob TEXT,                              -- ISO date string: YYYY-MM-DD
  class TEXT,
  department TEXT,
  email TEXT,
  phone TEXT,
  photo_filename TEXT,                   -- stored path/filename
  created_at TEXT DEFAULT (datetime('now')),
  updated_at TEXT
);
