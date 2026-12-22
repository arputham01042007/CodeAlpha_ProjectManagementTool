const express = require('express');
const sqlite3 = require('sqlite3').verbose();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const cors = require('cors');

const app = express();
app.use(express.json());
app.use(cors());
app.use(express.static('public'));

const SECRET = 'codealpha_secret';

const db = new sqlite3.Database('./pm.db');

db.serialize(() => {
  db.run(`CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT UNIQUE, password TEXT
  )`);
  db.run(`CREATE TABLE IF NOT EXISTS projects (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT, owner_id INTEGER,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )`);
  db.run(`CREATE TABLE IF NOT EXISTS tasks (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    project_id INTEGER, title TEXT,
    assigned_to INTEGER, status TEXT DEFAULT 'todo',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )`);
  db.run(`CREATE TABLE IF NOT EXISTS comments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    task_id INTEGER, user_id INTEGER, text TEXT
  )`);
});

function auth(req, res, next) {
  const token = req.headers['authorization']?.split(' ')[1];
  if (!token) return res.status(401).json({ error: 'No token' });
  try {
    req.user = jwt.verify(token, SECRET);
    next();
  } catch {
    res.status(401).json({ error: 'Invalid token' });
  }
}

app.post('/api/register', (req, res) => {
  const { username, password } = req.body;
  const hash = bcrypt.hashSync(password, 8);
  db.run('INSERT INTO users (username, password) VALUES (?, ?)',
    [username, hash], function(err) {
      if (err) return res.status(400).json({ error: 'User already exists' });
      res.json({ id: this.lastID, username });
    });
});

app.post('/api/login', (req, res) => {
  const { username, password } = req.body;
  db.get('SELECT * FROM users WHERE username=?', [username], (err, user) => {
    if (!user || !bcrypt.compareSync(password, user.password))
      return res.status(400).json({ error: 'Invalid credentials' });
    const token = jwt.sign({ id: user.id, username: user.username }, SECRET);
    res.json({ token, username: user.username, id: user.id });
  });
});

app.post('/api/projects', auth, (req, res) => {
  db.run('INSERT INTO projects (name, owner_id) VALUES (?, ?)',
    [req.body.name, req.user.id], function(err) {
      if (err) return res.status(500).json({ error: err.message });
      res.json({ id: this.lastID, name: req.body.name });
    });
});

app.get('/api/projects', auth, (req, res) => {
  db.all('SELECT * FROM projects ORDER BY id DESC', [], (err, rows) => {
    if (err) return res.status(500).json({ error: err.message });
    res.json(rows);
  });
});

app.delete('/api/projects/:id', auth, (req, res) => {
  db.run('DELETE FROM tasks WHERE project_id=?', [req.params.id]);
  db.run('DELETE FROM projects WHERE id=?', [req.params.id], function(err) {
    if (err) return res.status(500).json({ error: err.message });
    res.json({ deleted: true });
  });
});

app.post('/api/tasks', auth, (req, res) => {
  const { project_id, title, assigned_to } = req.body;
  db.run('INSERT INTO tasks (project_id, title, assigned_to) VALUES (?, ?, ?)',
    [project_id, title, assigned_to || null], function(err) {
      if (err) return res.status(500).json({ error: err.message });
      res.json({ id: this.lastID });
    });
});

app.get('/api/projects/:id/tasks', auth, (req, res) => {
  db.all(`SELECT t.*, u.username as assignee
    FROM tasks t LEFT JOIN users u ON t.assigned_to=u.id
    WHERE t.project_id=? ORDER BY t.id DESC`,
    [req.params.id], (err, rows) => {
      if (err) return res.status(500).json({ error: err.message });
      res.json(rows);
    });
});

app.put('/api/tasks/:id/status', auth, (req, res) => {
  db.run('UPDATE tasks SET status=? WHERE id=?',
    [req.body.status, req.params.id], function(err) {
      if (err) return res.status(500).json({ error: err.message });
      res.json({ updated: true });
    });
});

app.delete('/api/tasks/:id', auth, (req, res) => {
  db.run('DELETE FROM comments WHERE task_id=?', [req.params.id]);
  db.run('DELETE FROM tasks WHERE id=?', [req.params.id], function(err) {
    if (err) return res.status(500).json({ error: err.message });
    res.json({ deleted: true });
  });
});

app.post('/api/tasks/:id/comments', auth, (req, res) => {
  db.run('INSERT INTO comments (task_id, user_id, text) VALUES (?, ?, ?)',
    [req.params.id, req.user.id, req.body.text], function(err) {
      if (err) return res.status(500).json({ error: err.message });
      res.json({ id: this.lastID });
    });
});

app.get('/api/tasks/:id/comments', auth, (req, res) => {
  db.all(`SELECT c.*, u.username FROM comments c
    JOIN users u ON c.user_id=u.id
    WHERE c.task_id=? ORDER BY c.id ASC`,
    [req.params.id], (err, rows) => {
      res.json(rows || []);
    });
});

app.get('/api/users', auth, (req, res) => {
  db.all('SELECT id, username FROM users', [], (err, rows) => {
    res.json(rows || []);
  });
});

const PORT = process.env.PORT || 3001;
app.listen(PORT, () => console.log(`✅ PM Server running on http://localhost:${PORT}`));