(function () {
  const { escapeHtml, formatDate, fetchJson, loadGames, toast, copyText, PLACEHOLDER } = window.S2W;
  const C = window.S2W_CONFIG;
  const content = document.getElementById('content');
  const id = new URLSearchParams(location.search).get('id') || '';

  function gameOf(games, placeId) {
    const g = games[String(placeId)];
    return {
      name: (g && g.name) || 'Roblox game',
      creator: (g && g.creator) || '',
      iconUrl: (g && g.iconUrl) || PLACEHOLDER,
    };
  }

  function render(script, code, games) {
    const game = gameOf(games, script.placeId);
    document.title = `${script.title} — scriptz2win`;
    const desc = document.createElement('meta');
    desc.name = 'description';
    desc.content = script.description || `${script.title} for ${game.name} on scriptz2win.`;
    document.head.appendChild(desc);

    const tags = (script.tags || []).map((t) => `<span class="tag">${escapeHtml(t)}</span>`).join('');
    const rawUrl = `${C.RAW_BASE}/lua/${encodeURIComponent(script.id)}.lua`;
    const loadstring = `loadstring(game:HttpGet("${rawUrl}"))()`;

    content.innerHTML = `
      <div class="detail">
        <div class="detail-thumb">
          <img id="gameThumb" src="${escapeHtml(game.iconUrl)}" alt="${escapeHtml(game.name)} thumbnail"
               onerror="this.onerror=null;this.src='${PLACEHOLDER}'">
          <span class="live-pill"><span class="live-dot"></span> Live thumbnail</span>
        </div>
        <div class="detail-info">
          <div class="game-line">
            <img src="${escapeHtml(game.iconUrl)}" alt="" onerror="this.onerror=null;this.src='${PLACEHOLDER}'">
            <span><strong id="gameNameText">${escapeHtml(game.name)}</strong><span id="gameCreatorText">${game.creator ? ' · by ' + escapeHtml(game.creator) : ''}</span></span>
          </div>
          <h1>${escapeHtml(script.title)}</h1>
          <div class="meta-row">
            <span>📅 ${formatDate(script.createdAt)}</span>
            ${script.updatedAt && script.updatedAt !== script.createdAt ? `<span>✏️ Updated ${formatDate(script.updatedAt)}</span>` : ''}
          </div>
          ${script.description ? `<p class="detail-desc">${escapeHtml(script.description)}</p>` : ''}
          <div class="detail-tags">${tags}</div>
        </div>
      </div>

      <div class="panel">
        <div class="panel-head">
          <h2>Script <span class="hint">Copy and run it in your Roblox executor</span></h2>
          <button class="btn primary small" id="copyCode">Copy script</button>
        </div>
        <pre class="code"><code id="codeBlock"></code></pre>
      </div>

      <div class="panel">
        <div class="panel-head">
          <h2>One-line loadstring</h2>
          <button class="btn small" id="copyRaw">Copy</button>
        </div>
        <div class="raw-box">
          <p>Paste this into your executor to load the latest version of this script.</p>
          <div class="raw-line">
            <code id="rawLine">${escapeHtml(loadstring)}</code>
          </div>
        </div>
      </div>

      <div style="margin-top: 22px; display:flex; gap:10px; flex-wrap:wrap;">
        <a class="btn" id="moreGameLink" href="./?game=${encodeURIComponent(script.placeId)}">More scripts for ${escapeHtml(game.name)}</a>
      </div>
    `;

    document.getElementById('codeBlock').textContent = code;

    document.getElementById('copyCode').addEventListener('click', async () => {
      const ok = await copyText(code);
      toast(ok ? 'Script copied to clipboard.' : 'Clipboard is blocked. Select the code and copy it.', ok ? 'ok' : 'err');
    });
    document.getElementById('copyRaw').addEventListener('click', async () => {
      const ok = await copyText(loadstring);
      toast(ok ? 'Loadstring copied to clipboard.' : 'Clipboard is blocked.', ok ? 'ok' : 'err');
    });
  }

  // Watch data/games.json while the page is open: when the GitHub Action
  // picks up a new game thumbnail, swap it in without a reload.
  function watchThumbnails(script) {
    let currentIcon = '';
    let currentName = '';
    setInterval(async () => {
      if (document.hidden) return;
      try {
        const games = await loadGames();
        const game = gameOf(games, script.placeId);
        const thumb = document.getElementById('gameThumb');
        const nameEl = document.getElementById('gameNameText');
        const creatorEl = document.getElementById('gameCreatorText');
        if (thumb && game.iconUrl !== PLACEHOLDER && game.iconUrl !== currentIcon) {
          if (currentIcon && game.iconUrl === PLACEHOLDER) return;
          currentIcon = game.iconUrl;
          thumb.onerror = function () {
            this.onerror = null;
            this.src = PLACEHOLDER;
          };
          thumb.src = game.iconUrl;
          const mini = document.querySelector('.game-line img');
          if (mini) mini.src = game.iconUrl;
        }
        if (nameEl && game.name && game.name !== 'Roblox game' && game.name !== currentName) {
          currentName = game.name;
          nameEl.textContent = game.name;
          const link = document.getElementById('moreGameLink');
          if (link) link.textContent = `More scripts for ${game.name}`;
          if (creatorEl) creatorEl.textContent = game.creator ? ' · by ' + game.creator : '';
        }
      } catch (e) {
        /* keep the last good thumbnail */
      }
    }, 60 * 1000);
  }

  function notFound() {
    document.title = 'Script not found — scriptz2win';
    content.innerHTML = `<div class="empty" style="margin-top:24px"><h3>Script not found</h3><p>It may have been removed. <a href="./" style="color:var(--accent)">Browse all scripts</a>.</p></div>`;
  }

  async function init() {
    if (!id) return notFound();
    try {
      const [scriptsData, games] = await Promise.all([fetchJson('data/scripts.json'), loadGames()]);
      const script = (scriptsData.scripts || []).find((s) => s.id === id);
      if (!script) return notFound();
      let code = '';
      try {
        const res = await fetch(`lua/${encodeURIComponent(id)}.lua?t=${Date.now()}`, { cache: 'no-store' });
        if (res.ok) code = await res.text();
      } catch (e) {
        code = '';
      }
      render(script, code, games);
      watchThumbnails(script);
    } catch (err) {
      content.innerHTML = `<div class="empty" style="margin-top:24px"><h3>Could not load this script</h3><p>${escapeHtml(err.message)}</p></div>`;
    }
  }

  init();
})();
