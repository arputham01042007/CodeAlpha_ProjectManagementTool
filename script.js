let token = localStorage.getItem('pm_token') || '';
let currentProject = null;

if (token) showApp();

function showApp() {
  document.getElementById('auth-screen').style.display = 'none';
  document.getElementById('app-screen').style.display = 'block';
  loadProjects();
}

function logout() {
  localStorage.removeItem('pm_token');
  token = '';
  document.getElementById('auth-screen').style.display = 'block';
  document.getElementById('app-screen').style.display = 'none';
}

async function api(url, method = 'GET', body = null) {
  const res = await fetch(url, {
    method,
    headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + token },
    body: body ? JSON.stringify(body) : null
  });
  return res.json();
}

async function register() {
  const username = document.getElementById('username').value.trim();
  const password = document.getElementById('password').value.trim();
  if (!username || !password) return alert('Fill all fields');
  const r = await api('/api/register', 'POST', { username, password });
  if (r.error) return alert(r.error);
  alert('Registered! Now login.');
}

async function login() {
  const username = document.getElementById('username').value.trim();
  const password = document.getElementById('password').value.trim();
  const r = await api('/api/login', 'POST', { username, password });
  if (r.error) return alert(r.error);
  token = r.token;
  localStorage.setItem('pm_token', token);
  showApp();
}

async function createProject() {
  const name = document.getElementById('project-name').value.trim();
  if (!name) return;
  await api('/api/projects', 'POST', { name });
  document.getElementById('project-name').value = '';
  loadProjects();
}

async function loadProjects() {
  const projects = await api('/api/projects');
  const div = document.getElementById('projects');
  div.innerHTML = '';
  if (!projects.length) {
    div.innerHTML = '<p style="color:#888;text-align:center;">No projects yet.</p>';
    return;
  }
  projects.forEach(p => {
    const el = document.createElement('div');
    el.className = 'project';
    el.innerHTML = `<b>📁 ${p.name}</b>
      <button onclick="deleteProject(${p.id}, event)" style="float:right;background:#e41e3f;padding:3px 8px;font-size:12px;">🗑️</button>`;
    el.onclick = () => openBoard(p);
    div.appendChild(el);
  });
}

async function deleteProject(id, event) {
  event.stopPropagation();
  if (!confirm('Delete this project and its tasks?')) return;
  await api('/api/projects/' + id, 'DELETE');
  loadProjects();
}

function openBoard(project) {
  currentProject = project;
  document.getElementById('projects').style.display = 'none';
  document.getElementById('board').style.display = 'block';
  document.getElementById('board-title').innerText = '📁 ' + project.name;
  loadTasks();
}

function backToProjects() {
  document.getElementById('board').style.display = 'none';
  document.getElementById('projects').style.display = 'block';
  loadProjects();
}

async function createTask() {
  const title = document.getElementById('task-title').value.trim();
  const assigneeName = document.getElementById('task-assign').value.trim();
  if (!title) return;

  let assigned_to = null;
  if (assigneeName) {
    const users = await api('/api/users');
    const user = users.find(u => u.username === assigneeName);
    if (user) assigned_to = user.id;
  }

  await api('/api/tasks', 'POST', {
    project_id: currentProject.id, title, assigned_to
  });
  document.getElementById('task-title').value = '';
  document.getElementById('task-assign').value = '';
  loadTasks();
}

async function loadTasks() {
  const tasks = await api(`/api/projects/${currentProject.id}/tasks`);
  const colTodo = document.getElementById('col-todo');
  const colProgress = document.getElementById('col-progress');
  const colDone = document.getElementById('col-done');
  colTodo.innerHTML = colProgress.innerHTML = colDone.innerHTML = '';

  tasks.forEach(t => {
    const el = document.createElement('div');
    el.className = 'task';
    el.innerHTML = `
      <b>${t.title}</b>
      <small>${t.assignee ? '👤 ' + t.assignee : 'Unassigned'}</small>
      <div class="task-actions">
        <button onclick="moveTask(${t.id}, 'todo')">To Do</button>
        <button onclick="moveTask(${t.id}, 'progress')">In Progress</button>
        <button onclick="moveTask(${t.id}, 'done')">Done</button>
      </div>
      <div class="task-actions">
        <button onclick="openComments(${t.id})">💬 Comments</button>
        <button onclick="deleteTask(${t.id})" style="background:#e41e3f;">🗑️ Delete</button>
      </div>
      <div id="comments-${t.id}" style="display:none;margin-top:5px;"></div>
    `;
    if (t.status === 'todo') colTodo.appendChild(el);
    else if (t.status === 'progress') colProgress.appendChild(el);
    else colDone.appendChild(el);
  });
}

async function moveTask(id, status) {
  await api(`/api/tasks/${id}/status`, 'PUT', { status });
  loadTasks();
}

async function deleteTask(id) {
  if (!confirm('Delete this task?')) return;
  await api('/api/tasks/' + id, 'DELETE');
  loadTasks();
}

async function openComments(taskId) {
  const div = document.getElementById('comments-' + taskId);
  if (div.style.display === 'block') { div.style.display = 'none'; return; }
  div.style.display = 'block';
  const comments = await api(`/api/tasks/${taskId}/comments`);
  let html = comments.map(c => `<div style="font-size:12px">💬 <b>${c.username}:</b> ${c.text}</div>`).join('');
  html += `<input id="c-${taskId}" placeholder="Comment..." style="width:70%;padding:4px;margin:4px 0;font-size:12px;">
           <button onclick="addComment(${taskId})" style="padding:3px 8px;font-size:11px;">Send</button>`;
  div.innerHTML = html;
}

async function addComment(taskId) {
  const input = document.getElementById('c-' + taskId);
  const text = input.value.trim();
  if (!text) return;
  await api(`/api/tasks/${taskId}/comments`, 'POST', { text });
  openComments(taskId);
  openComments(taskId);
}