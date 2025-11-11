// public/app.js - frontend logic
const apiBase = '/api/students';

const form = document.getElementById('student-form');
const studentsList = document.getElementById('students-list');
const formTitle = document.getElementById('form-title');
const cancelEditBtn = document.getElementById('cancel-edit');

let editId = null;

async function fetchStudents() {
  const res = await fetch(apiBase);
  const json = await res.json();
  if (!json.success) return studentsList.innerHTML = '<p>Error loading</p>';
  renderList(json.data);
}

function renderList(items) {
  if (!items.length) {
    studentsList.innerHTML = '<p>No students yet</p>';
    return;
  }
  studentsList.innerHTML = items.map(s => {
    const photo = s.photo_filename ? `/uploads/${s.photo_filename}` : `https://via.placeholder.com/64?text=${encodeURIComponent(s.first_name.charAt(0) || 'S')}`;
    return `
      <div class="student-card" data-id="${s.id}">
        <img src="${photo}" alt="${s.first_name}" />
        <div class="student-meta">
          <h3>${escapeHtml(s.first_name)} ${escapeHtml(s.last_name || '')} <small style="color:#999">(${escapeHtml(s.student_id)})</small></h3>
          <p>${escapeHtml(s.department || '')} • ${escapeHtml(s.class || '')} • ${escapeHtml(s.email || '')}</p>
        </div>
        <div class="actions">
          <button class="edit-btn" data-action="edit" data-id="${s.id}">Edit</button>
          <button class="del-btn" data-action="delete" data-id="${s.id}">Delete</button>
        </div>
      </div>
    `;
  }).join('');

  // attach handlers
  studentsList.querySelectorAll('button[data-action="edit"]').forEach(btn =>
    btn.addEventListener('click', () => startEdit(btn.dataset.id))
  );
  studentsList.querySelectorAll('button[data-action="delete"]').forEach(btn =>
    btn.addEventListener('click', () => removeStudent(btn.dataset.id))
  );
}

function escapeHtml(str) {
  if (!str) return '';
  return str.replace(/[&<>"']/g, s => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[s]));
}

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  const fd = new FormData(form);
  try {
    if (editId) {
      const res = await fetch(`${apiBase}/${editId}`, { method: 'PUT', body: fd });
      const j = await res.json();
      if (!j.success) return alert('Error: ' + (j.error || (j.errors && j.errors.join(', ')) || ''));
      resetForm();
      await fetchStudents();
    } else {
      const res = await fetch(apiBase, { method: 'POST', body: fd });
      const j = await res.json();
      if (!j.success) return alert('Error: ' + (j.error || (j.errors && j.errors.join(', ')) || ''));
      form.reset();
      await fetchStudents();
    }
  } catch (err) {
    alert('Network error');
    console.error(err);
  }
});

async function startEdit(id) {
  const res = await fetch(`${apiBase}/${id}`);
  const j = await res.json();
  if (!j.success) return alert('Could not load student');
  const s = j.data;
  editId = id;
  formTitle.textContent = 'Edit Student';
  document.getElementById('student_id').value = s.student_id || '';
  document.getElementById('first_name').value = s.first_name || '';
  document.getElementById('last_name').value = s.last_name || '';
  document.getElementById('dob').value = s.dob || '';
  document.getElementById('class').value = s.class || '';
  document.getElementById('department').value = s.department || '';
  document.getElementById('email').value = s.email || '';
  document.getElementById('phone').value = s.phone || '';
  cancelEditBtn.style.display = 'inline-block';
}

cancelEditBtn.addEventListener('click', resetForm);

function resetForm() {
  editId = null;
  formTitle.textContent = 'Add Student';
  form.reset();
  cancelEditBtn.style.display = 'none';
}

async function removeStudent(id) {
  if (!confirm('Delete student?')) return;
  const res = await fetch(`${apiBase}/${id}`, { method: 'DELETE' });
  const j = await res.json();
  if (!j.success) return alert('Delete failed');
  await fetchStudents();
}

// initial load
fetchStudents();
