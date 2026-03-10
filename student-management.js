import { initializeApp } from 'https://www.gstatic.com/firebasejs/9.22.0/firebase-app.js';
import { getDatabase, ref, get, remove } from 'https://www.gstatic.com/firebasejs/9.22.0/firebase-database.js';

const firebaseConfig = {
  apiKey: "AIzaSyA7CjJb3SpL6Lcf0KKil6vMcdDIrUvuZ60",
  authDomain: "the-final-8602e.firebaseapp.com",
  projectId: "the-final-8602e",
  storageBucket: "the-final-8602e.firebasestorage.app",
  messagingSenderId: "219785573543",
  appId: "1:219785573543:web:30d21a7fbdfe6eec025782"
};

const app = initializeApp(firebaseConfig);
const db = getDatabase(app);

document.addEventListener('DOMContentLoaded', () => {
  document.body.addEventListener('click', async (e) => {
    const deleteBtn = e.target.closest('.btn-delete');
    const editBtn = e.target.closest('.btn-edit');
    if (deleteBtn) {
      e.preventDefault();
      const id = deleteBtn.dataset.id;
      if (!id) return alert('Missing student id');
      if (!confirm('Delete this student?')) return;
      try {
        const studentRef = ref(db, `students/${id}`);
        const snap = await get(studentRef);
        if (!snap.exists()) throw new Error('Student not found');
        await remove(studentRef);
        const row = deleteBtn.closest('tr');
        if (row) row.remove();
      } catch (err) {
        console.error(err);
        alert(err.message || 'Delete failed');
      }
      return;
    }
    if (editBtn) {
      e.preventDefault();
      const id = editBtn.dataset.id;
      if (!id) return alert('Missing student id');
      // Open edit UI (modal or page). Example: redirect to edit page with id param
      window.location.href = `/students/edit.html?id=${encodeURIComponent(id)}`;
      return;
    }
  });
});
