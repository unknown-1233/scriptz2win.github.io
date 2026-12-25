(function () {
  const { escapeHtml, formatDate, parsePlaceId, toast, fetchJson, PLACEHOLDER } = window.S2W;
  const GH = window.S2WGH;

  const loginView = document.getElementById('loginView');
  const dashView = document.getElementById('dashView');
  const loginForm = document.getElementById('loginForm');
  const tokenInput = document.getElementById('tokenInput');
  const logoutBtn = document.getElementById('logoutBtn');
  const scriptForm = document.getElementById('scriptForm');
  const formTitle = document.getElementById('formTitle');
  const saveBtn = document.getElementById('saveBtn');
  const cancelEditBtn = document.getElementById('cancelEditBtn');
  const formNote = document.getElementById('formNote');
  const titleInput = document.getElementById('title');
  const gameInput = document.getElementById('game');
  const descInput = document.getElementById('description');
  const tagsInput = document.getElementById('tags');
  const codeInput = document.getElementById('code');
  const previewBox = document.getElementById('gamePreview');
  const previewImg = document.getElementById('gamePreviewImg');
  const previewName = document.getElementById('gamePreviewName');
  const previewMeta = document.getElementById('gamePreviewMeta');
  const adminList = document.getElementById('adminList');
  const scriptCount = document.getElementById('scriptCount');

  let editingId = null;
  let scriptsCache = [];
  let gamesCache = {};

  function show(view) {
    loginView.classList.toggle('hidden', view !== 'login');
    dashView.classList.toggle('hidden', view !== 'dash');
  }

  function handleError(err) {
    if (err && err.status === 401) {
      GH.setToken('');
      resetForm();
      show('login');
      toast('GitHub rejected the token. Log in again.', 'err');
      return;
    }
    if (err && err.status === 409) {
      toast('The repository changed while saving. Please try again.', 'err');
      return;
    }
    toast(err.message || 'Something went wrong.', 'err');
  }

  function cleanTags(value) {
    const seen = new Set();
    const out = [];
    for (let tag of String(value || '').split(',')) {
      tag = tag.trim().replace(/^#/, '').trim().slice(0, 24);
      if (!tag) continue;
      const key = tag.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(tag);
      if (out.length >= 10) break;
    }
    return out;
  }

  function randomId() {
    const bytes = crypto.getRandomValues(new Uint8Array(5));
    return Array.from(bytes)
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }

  function gameOf(placeId) {
    return gamesCache[String(placeId)] || null;
  }

  // ---------- game preview ----------
  function updatePreview() {
    const raw = gameInput.value.trim();
    if (!raw) {
      previewBox.classList.add('hidden');
      return;
    }
    previewBox.classList.remove('hidden');
    const placeId = parsePlaceId(raw);
    if (!placeId) {
      previewImg.src = PLACEHOLDER;
      previewName.textContent = 'Not a Roblox game link';
      previewMeta.textContent = 'Use a link like roblox.com/games/123... or a place ID.';
      return;
    }
    const game = gameOf(placeId);
    if (game) {
      previewImg.onerror = function () {
        this.onerror = null;
        this.src = PLACEHOLDER;
      };
      previewImg.src = game.iconUrl || PLACEHOLDER;
      previewName.textContent = game.name || 'Roblox game';
      previewMeta.textContent = `Place ID ${placeId}${game.creator ? ' · by ' + game.creator : ''} · live thumbnail`;
    } else {
      previewImg.src = PLACEHOLDER;
      previewName.textContent = 'New game';
      previewMeta.textContent = `Place ID ${placeId} · name and thumbnail appear after publishing (about 1 minute)`;
    }
  }
  gameInput.addEventListener('input', updatePreview);

  // ---------- scripts list ----------
  function renderList() {
    scriptCount.textContent = scriptsCache.length ? `(${scriptsCache.length})` : '';
    if (!scriptsCache.length) {
      adminList.innerHTML = `<div class="empty" style="padding:34px 16px"><h3>No scripts yet</h3><p>Upload your first script with the form.</p></div>`;
      return;
    }
    adminList.innerHTML = scriptsCache
      .map((s) => {
        const game = gameOf(s.placeId);
        return `
      <div class="admin-item">
        <img src="${escapeHtml((game && game.iconUrl) || PLACEHOLDER)}" alt="" loading="lazy" onerror="this.onerror=null;this.src='${PLACEHOLDER}'">
        <div class="ai-main">
          <div class="ai-title">${escapeHtml(s.title)}</div>
          <div class="ai-meta">${escapeHtml((game && game.name) || 'Roblox game')} · ${formatDate(s.createdAt)}</div>
        </div>
        <div class="ai-actions">
          <button class="btn small" data-edit="${escapeHtml(s.id)}" type="button">Edit</button>
          <button class="btn small danger" data-delete="${escapeHtml(s.id)}" type="button">Delete</button>
        </div>
      </div>`;
      })
      .join('');
  }

  async function loadAll() {
    try {
      const scriptsFile = await GH.getFile('data/scripts.json');
      let list = [];
      if (scriptsFile) {
        try {
          const db = JSON.parse(scriptsFile.text);
          list = Array.isArray(db.scripts) ? db.scripts : [];
        } catch (e) {
          list = [];
        }
      }
      scriptsCache = list;
      gamesCache = await fetchJson('data/games.json')
        .then((d) => (d && d.games) || {})
        .catch(() => ({}));
      renderList();
      updatePreview();
    } catch (err) {
      handleError(err);
    }
  }

  adminList.addEventListener('click', async (e) => {
    const editBtn = e.target.closest('[data-edit]');
    const delBtn = e.target.closest('[data-delete]');
    if (editBtn) {
      const s = scriptsCache.find((x) => x.id === editBtn.dataset.edit);
      if (s) await startEdit(s);
    }
    if (delBtn) {
      const s = scriptsCache.find((x) => x.id === delBtn.dataset.delete);
      if (!s) return;
      if (!confirm(`Delete "${s.title}"? This cannot be undone.`)) return;
      try {
        formNote.textContent = 'Deleting…';
        const scriptsFile = await GH.getFile('data/scripts.json');
        if (!scriptsFile) throw new Error('data/scripts.json was not found in the repository.');
        const db = JSON.parse(scriptsFile.text);
        db.scripts = (db.scripts || []).filter((x) => x.id !== s.id);
        await GH.putFile('data/scripts.json', JSON.stringify(db, null, 2) + '\n', `Remove script: ${s.title}`, scriptsFile.sha);
        try {
          const luaFile = await GH.getFile(`lua/${s.id}.lua`);
          if (luaFile) await GH.deleteFile(`lua/${s.id}.lua`, luaFile.sha, `Remove script code: ${s.title}`);
        } catch (e) {
          /* the script is already removed from the list; an extra code file is harmless */
        }
        toast('Script deleted. The site refreshes in about a minute.', 'ok');
        if (editingId === s.id) resetForm();
        await loadAll();
      } catch (err) {
        handleError(err);
      } finally {
        formNote.textContent = '';
      }
    }
  });

  // ---------- form ----------
  async function startEdit(s) {
    try {
      formNote.textContent = 'Loading script…';
      const luaFile = await GH.getFile(`lua/${s.id}.lua`);
      editingId = s.id;
      formTitle.textContent = 'Edit script';
      saveBtn.textContent = 'Save changes';
      cancelEditBtn.classList.remove('hidden');
      titleInput.value = s.title;
      gameInput.value = String(s.placeId);
      descInput.value = s.description || '';
      tagsInput.value = (s.tags || []).join(', ');
      codeInput.value = luaFile ? luaFile.text : '';
      formNote.textContent = `Editing "${s.title}"`;
      updatePreview();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      formNote.textContent = '';
      handleError(err);
    }
  }

  function resetForm() {
    editingId = null;
    formTitle.textContent = 'Upload a script';
    saveBtn.textContent = 'Publish script';
    cancelEditBtn.classList.add('hidden');
    formNote.textContent = '';
    scriptForm.reset();
    previewBox.classList.add('hidden');
  }

  cancelEditBtn.addEventListener('click', resetForm);

  scriptForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const title = titleInput.value.trim();
    const placeId = parsePlaceId(gameInput.value);
    const description = descInput.value.trim().slice(0, 5000);
    const tags = cleanTags(tagsInput.value);
    const code = codeInput.value.replace(/\r\n/g, '\n').trimEnd();
    if (!title) return toast('Title is required.', 'err');
    if (!placeId) return toast('Enter a valid Roblox game link or place ID.', 'err');
    if (!code.trim()) return toast('Script code is required.', 'err');

    saveBtn.disabled = true;
    formNote.textContent = 'Saving to GitHub…';
    try {
      const scriptsFile = await GH.getFile('data/scripts.json');
      if (!scriptsFile) throw new Error('data/scripts.json was not found in the repository.');
      const db = JSON.parse(scriptsFile.text);
      if (!Array.isArray(db.scripts)) db.scripts = [];
      const now = new Date().toISOString();

      if (editingId) {
        const idx = db.scripts.findIndex((s) => s.id === editingId);
        if (idx === -1) throw new Error('This script no longer exists. Reload the page.');
        db.scripts[idx] = Object.assign({}, db.scripts[idx], { title, description, tags, placeId, updatedAt: now });
        const luaFile = await GH.getFile(`lua/${editingId}.lua`);
        await GH.putFile(`lua/${editingId}.lua`, code + '\n', `Update script: ${title}`, luaFile ? luaFile.sha : undefined);
        await GH.putFile('data/scripts.json', JSON.stringify(db, null, 2) + '\n', `Update script: ${title}`, scriptsFile.sha);
        toast('Script updated. The site refreshes in about a minute.', 'ok');
      } else {
        const id = randomId();
        const meta = { id, title, description, tags, placeId, createdAt: now, updatedAt: now };
        db.scripts.unshift(meta);
        await GH.putFile(`lua/${id}.lua`, code + '\n', `Add script: ${title}`);
        await GH.putFile('data/scripts.json', JSON.stringify(db, null, 2) + '\n', `Add script: ${title}`, scriptsFile.sha);
        toast('Script published. The site refreshes in about a minute.', 'ok');
      }
      resetForm();
      await loadAll();
    } catch (err) {
      handleError(err);
    } finally {
      saveBtn.disabled = false;
    }
  });

  // ---------- auth ----------
  loginForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const token = tokenInput.value.trim();
    if (!token) return toast('Paste your GitHub token first.', 'err');
    const btn = loginForm.querySelector('button[type="submit"]');
    btn.disabled = true;
    GH.setToken(token);
    try {
      await GH.verifyToken();
      tokenInput.value = '';
      show('dash');
      await loadAll();
    } catch (err) {
      GH.setToken('');
      toast(err.message || 'Could not connect to GitHub.', 'err');
    } finally {
      btn.disabled = false;
    }
  });

  logoutBtn.addEventListener('click', () => {
    GH.setToken('');
    resetForm();
    scriptsCache = [];
    gamesCache = {};
    show('login');
  });

  async function init() {
    if (!GH.getToken()) return show('login');
    try {
      await GH.verifyToken();
      show('dash');
      await loadAll();
    } catch (err) {
      GH.setToken('');
      show('login');
    }
  }

  init();
})();
