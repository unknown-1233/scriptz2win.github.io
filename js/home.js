(function () {
  const { escapeHtml, formatDate, loadSiteData, PLACEHOLDER } = window.S2W;
  const grid = document.getElementById('grid');
  const gameBar = document.getElementById('gameBar');
  const resultCount = document.getElementById('resultCount');
  const searchForm = document.getElementById('searchForm');
  const searchInput = document.getElementById('searchInput');

  const state = { q: '', game: '' };
  const params = new URLSearchParams(location.search);
  state.q = params.get('q') || '';
  state.game = params.get('game') || '';
  searchInput.value = state.q;

  let requestId = 0;
  let latest = { scripts: [], games: {} };

  function syncUrl() {
    const p = new URLSearchParams();
    if (state.q) p.set('q', state.q);
    if (state.game) p.set('game', state.game);
    const qs = p.toString();
    history.replaceState(null, '', qs ? `?${qs}` : location.pathname);
  }

  function img(src, alt, extra) {
    return `<img src="${escapeHtml(src || PLACEHOLDER)}" alt="${escapeHtml(alt || '')}" loading="lazy" onerror="this.onerror=null;this.src='${PLACEHOLDER}'" ${extra || ''}>`;
  }

  function gameInfo(placeId) {
    const g = latest.games[String(placeId)];
    return {
      name: (g && g.name) || 'Roblox game',
      iconUrl: (g && g.iconUrl) || PLACEHOLDER,
    };
  }

  // Games that have at least one script, most scripts first.
  function buildGameList() {
    const map = new Map();
    for (const s of latest.scripts) {
      const key = String(s.placeId);
      if (!map.has(key)) {
        const info = gameInfo(s.placeId);
        map.set(key, { placeId: key, name: info.name, iconUrl: info.iconUrl, count: 0 });
      }
      map.get(key).count += 1;
    }
    return [...map.values()].sort((a, b) => b.count - a.count);
  }

  function renderGames() {
    const games = buildGameList();
    if (state.game && !games.some((g) => g.placeId === state.game)) state.game = '';
    const all = `<button class="game-chip all ${state.game ? '' : 'active'}" data-game="">All games</button>`;
    const chips = games
      .map(
        (g) => `
      <button class="game-chip ${g.placeId === state.game ? 'active' : ''}" data-game="${escapeHtml(g.placeId)}" title="${escapeHtml(g.name)}">
        ${img(g.iconUrl, g.name)}
        <span>${escapeHtml(g.name)}</span>
        <span class="count">${g.count}</span>
      </button>`
      )
      .join('');
    gameBar.innerHTML = all + chips;
  }

  function cardHtml(s) {
    const info = gameInfo(s.placeId);
    const desc = s.description ? `<p class="card-desc">${escapeHtml(s.description)}</p>` : '';
    const tags = (s.tags || []).length
      ? `<div class="card-tags">${s.tags.slice(0, 4).map((t) => `<span class="tag">${escapeHtml(t)}</span>`).join('')}</div>`
      : '';
    return `
      <a class="card" href="script.html?id=${encodeURIComponent(s.id)}">
        <div class="card-thumb">
          ${img(info.iconUrl, info.name + ' thumbnail')}
          <span class="card-badge">
            ${img(info.iconUrl, '')}
            <span>${escapeHtml(info.name)}</span>
          </span>
        </div>
        <div class="card-body">
          <h3 class="card-title">${escapeHtml(s.title)}</h3>
          ${desc}
          ${tags}
          <div class="card-meta">
            <span>${formatDate(s.createdAt)}</span>
          </div>
        </div>
      </a>`;
  }

  function render() {
    const q = state.q.toLowerCase();
    let scripts = latest.scripts.slice();
    if (state.game) scripts = scripts.filter((s) => String(s.placeId) === state.game);
    if (q) {
      scripts = scripts.filter((s) => {
        const info = gameInfo(s.placeId);
        return [s.title, s.description, info.name, ...(s.tags || [])].join(' ').toLowerCase().includes(q);
      });
    }
    scripts.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));

    if (scripts.length === 0) {
      const filtered = state.q || state.game;
      resultCount.textContent = filtered ? 'No scripts match your search.' : 'No scripts yet.';
      grid.innerHTML = `
        <div class="empty" style="grid-column: 1 / -1">
          <h3>${filtered ? 'Nothing found' : 'No scripts uploaded yet'}</h3>
          <p>${filtered ? 'Try a different search or pick another game.' : 'New scripts will show up here as soon as they are uploaded.'}</p>
        </div>`;
      return;
    }

    const gameName = state.game ? gameInfo(state.game).name : '';
    resultCount.innerHTML = `Showing <strong>${scripts.length}</strong> of <strong>${latest.scripts.length}</strong> script${latest.scripts.length === 1 ? '' : 's'}${gameName ? ` for <strong>${escapeHtml(gameName)}</strong>` : ''}`;
    grid.innerHTML = scripts.map(cardHtml).join('');
  }

  async function load(silent) {
    const myId = ++requestId;
    if (!silent) {
      grid.innerHTML = '<div class="skeleton"></div><div class="skeleton"></div><div class="skeleton"></div><div class="skeleton"></div><div class="skeleton"></div><div class="skeleton"></div>';
    }
    try {
      const data = await loadSiteData();
      if (myId !== requestId) return;
      latest = data;
      renderGames();
      render();
    } catch (err) {
      if (myId !== requestId || silent) return;
      grid.innerHTML = `<div class="empty" style="grid-column: 1 / -1"><h3>Could not load scripts</h3><p>${escapeHtml(err.message)}</p></div>`;
      resultCount.textContent = '';
    }
  }

  searchForm.addEventListener('submit', (e) => {
    e.preventDefault();
    state.q = searchInput.value.trim();
    syncUrl();
    renderGames();
    render();
  });
  let searchTimer = null;
  searchInput.addEventListener('input', () => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => {
      state.q = searchInput.value.trim();
      syncUrl();
      renderGames();
      render();
    }, 250);
  });
  gameBar.addEventListener('click', (e) => {
    const chip = e.target.closest('.game-chip');
    if (!chip) return;
    state.game = chip.dataset.game || '';
    syncUrl();
    renderGames();
    render();
  });

  // Re-check every minute. data/games.json is fetched fresh (no cache), so
  // when the GitHub Action records a changed game thumbnail, cards update
  // without a page reload.
  setInterval(() => {
    if (document.hidden) return;
    load(true);
  }, 60 * 1000);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) load(true);
  });

  load(false);
})();
