// server.js - Express REST API
const express = require('express');
const cors = require('cors');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const db = require('./db');
const { v4: uuidv4 } = require('uuid');

const app = express();
const PORT = process.env.PORT || 3000;

// Create uploads dir if missing
const UPLOAD_DIR = path.join(__dirname, 'uploads');
if (!fs.existsSync(UPLOAD_DIR)) fs.mkdirSync(UPLOAD_DIR);

// Multer config (store files with unique names)
const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, UPLOAD_DIR),
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname);
    cb(null, `${Date.now()}-${uuidv4()}${ext}`);
  }
});
const upload = multer({ storage, limits: { fileSize: 5 * 1024 * 1024 } }); // 5MB

app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use('/uploads', express.static(UPLOAD_DIR));     // serve photos
app.use(express.static(path.join(__dirname, 'public')));

// --- Helper SQL statements
const insertStmt = db.prepare(`
INSERT INTO students (
  student_id, first_name, last_name, dob, class, department, email, phone, photo_filename, created_at
) VALUES (
  @student_id, @first_name, @last_name, @dob, @class, @department, @email, @phone, @photo_filename, datetime('now')
)`);
const updateStmt = db.prepare(`
UPDATE students SET
  student_id=@student_id,
  first_name=@first_name,
  last_name=@last_name,
  dob=@dob,
  class=@class,
  department=@department,
  email=@email,
  phone=@phone,
  photo_filename=@photo_filename,
  updated_at=datetime('now')
WHERE id=@id
`);
const deleteStmt = db.prepare(`DELETE FROM students WHERE id = ?`);
const getAllStmt = db.prepare(`SELECT * FROM students ORDER BY id DESC`);
const getByIdStmt = db.prepare(`SELECT * FROM students WHERE id = ?`);
const getByStudentIdStmt = db.prepare(`SELECT * FROM students WHERE student_id = ?`);

// --- Validation (basic)
function validateStudent(data) {
  const errs = [];
  if (!data.student_id || data.student_id.trim().length < 3) errs.push('student_id is required and should be at least 3 chars');
  if (!data.first_name || data.first_name.trim().length === 0) errs.push('first_name is required');
  if (data.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email)) errs.push('email is invalid');
  if (data.phone && !/^[0-9+\- ]{7,20}$/.test(data.phone)) errs.push('phone is invalid');
  return errs;
}

// --- Routes

// GET /api/students - list
app.get('/api/students', (req, res) => {
  try {
    const rows = getAllStmt.all();
    res.json({ success: true, data: rows });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, error: 'DB error' });
  }
});

// GET /api/students/:id - get one
app.get('/api/students/:id', (req, res) => {
  const id = Number(req.params.id);
  const row = getByIdStmt.get(id);
  if (!row) return res.status(404).json({ success: false, error: 'Not found' });
  res.json({ success: true, data: row });
});

// POST /api/students - create (multipart/form-data for photo)
app.post('/api/students', upload.single('photo'), (req, res) => {
  const body = req.body;
  const photo = req.file ? req.file.filename : null;
  const student = {
    student_id: body.student_id,
    first_name: body.first_name,
    last_name: body.last_name || null,
    dob: body.dob || null,
    class: body.class || null,
    department: body.department || null,
    email: body.email || null,
    phone: body.phone || null,
    photo_filename: photo
  };
  const errs = validateStudent(student);
  if (errs.length) {
    // delete uploaded photo if validation fails
    if (photo) fs.unlinkSync(path.join(UPLOAD_DIR, photo));
    return res.status(400).json({ success: false, errors: errs });
  }

  // Check unique student_id
  const existing = getByStudentIdStmt.get(student.student_id);
  if (existing) {
    if (photo) fs.unlinkSync(path.join(UPLOAD_DIR, photo));
    return res.status(409).json({ success: false, error: 'student_id already exists' });
  }

  try {
    const info = insertStmt.run(student);
    const created = getByIdStmt.get(info.lastInsertRowid);
    res.status(201).json({ success: true, data: created });
  } catch (err) {
    console.error(err);
    if (photo) fs.unlinkSync(path.join(UPLOAD_DIR, photo));
    res.status(500).json({ success: false, error: 'DB error' });
  }
});

// PUT /api/students/:id - update (multipart optionally)
app.put('/api/students/:id', upload.single('photo'), (req, res) => {
  const id = Number(req.params.id);
  const existing = getByIdStmt.get(id);
  if (!existing) {
    if (req.file) fs.unlinkSync(path.join(UPLOAD_DIR, req.file.filename));
    return res.status(404).json({ success: false, error: 'Not found' });
  }

  const body = req.body;
  const newPhoto = req.file ? req.file.filename : existing.photo_filename;
  const student = {
    id,
    student_id: body.student_id || existing.student_id,
    first_name: body.first_name || existing.first_name,
    last_name: body.last_name || existing.last_name,
    dob: body.dob || existing.dob,
    class: body.class || existing.class,
    department: body.department || existing.department,
    email: body.email || existing.email,
    phone: body.phone || existing.phone,
    photo_filename: newPhoto
  };

  const errs = validateStudent(student);
  if (errs.length) {
    if (req.file) fs.unlinkSync(path.join(UPLOAD_DIR, req.file.filename));
    return res.status(400).json({ success: false, errors: errs });
  }

  // If student_id changed, check uniqueness
  if (student.student_id !== existing.student_id) {
    const other = getByStudentIdStmt.get(student.student_id);
    if (other) {
      if (req.file) fs.unlinkSync(path.join(UPLOAD_DIR, req.file.filename));
      return res.status(409).json({ success: false, error: 'student_id already in use' });
    }
  }

  try {
    updateStmt.run(student);
    // If a new photo was uploaded, remove old photo file
    if (req.file && existing.photo_filename) {
      const oldPath = path.join(UPLOAD_DIR, existing.photo_filename);
      if (fs.existsSync(oldPath)) fs.unlinkSync(oldPath);
    }
    const updated = getByIdStmt.get(id);
    res.json({ success: true, data: updated });
  } catch (err) {
    console.error(err);
    if (req.file) fs.unlinkSync(path.join(UPLOAD_DIR, req.file.filename));
    res.status(500).json({ success: false, error: 'DB error' });
  }
});

// DELETE /api/students/:id
app.delete('/api/students/:id', (req, res) => {
  const id = Number(req.params.id);
  const existing = getByIdStmt.get(id);
  if (!existing) return res.status(404).json({ success: false, error: 'Not found' });
  try {
    deleteStmt.run(id);
    if (existing.photo_filename) {
      const p = path.join(UPLOAD_DIR, existing.photo_filename);
      if (fs.existsSync(p)) fs.unlinkSync(p);
    }
    res.json({ success: true, message: 'Deleted' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, error: 'DB error' });
  }
});

// Start server
app.listen(PORT, () => {
  console.log(`Student ID server running on http://localhost:${PORT}`);
});
