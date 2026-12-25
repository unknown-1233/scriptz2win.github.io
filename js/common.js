/* Shared helpers for scriptz2win pages (static site, no server). */
(function () {
  function escapeHtml(value) {
    return String(value === null || value === undefined ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function formatDate(iso) {
    const d = new Date(iso);
    if (isNaN(d)) return '';
    return d.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
  }

  // Always fetches fresh data (no browser or CDN cache) so updated scripts,
  // game names and thumbnails show up on their own.
  async function fetchJson(path) {
    const sep = path.includes('?') ? '&' : '?';
    const res = await fetch(path + sep + 't=' + Date.now(), { cache: 'no-store' });
    if (!res.ok) throw new Error(`Could not load ${path} (${res.status})`);
    return res.json();
  }

  async function loadSiteData() {
    const [scriptsData, gamesData] = await Promise.all([
      fetchJson('data/scripts.json'),
      fetchJson('data/games.json').catch(() => ({ games: {} })),
    ]);
    return {
      scripts: scriptsData && Array.isArray(scriptsData.scripts) ? scriptsData.scripts : [],
      games: gamesData && gamesData.games ? gamesData.games : {},
    };
  }

  function loadGames() {
    return fetchJson('data/games.json')
      .then((d) => (d && d.games) || {})
      .catch(() => ({}));
  }

  // Accepts a Roblox game URL, ?placeId= link or plain place ID.
  function parsePlaceId(input) {
    if (input === null || input === undefined) return null;
    const text = String(input).trim();
    if (!text) return null;
    let match = null;
    if (/^\d+$/.test(text)) match = text;
    else {
      const m =
        text.match(/roblox\.com\/games\/(\d+)/i) ||
        text.match(/[?&]placeId=(\d+)/i) ||
        text.match(/universes\/v1\/places\/(\d+)/i);
      if (m) match = m[1];
    }
    if (!match) return null;
    const n = Number(match);
    return Number.isSafeInteger(n) && n > 0 ? n : null;
  }

  function toast(message, type) {
    let wrap = document.querySelector('.toast-wrap');
    if (!wrap) {
      wrap = document.createElement('div');
      wrap.className = 'toast-wrap';
      document.body.appendChild(wrap);
    }
    const el = document.createElement('div');
    el.className = 'toast ' + (type || '');
    el.textContent = message;
    wrap.appendChild(el);
    setTimeout(() => {
      el.style.opacity = '0';
      el.style.transition = 'opacity 0.25s';
      setTimeout(() => el.remove(), 2800);
    }, 3200);
  }

  async function copyText(text) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch (e) {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      let ok = false;
      try {
        ok = document.execCommand('copy');
      } catch (err) {
        ok = false;
      }
      ta.remove();
      return ok;
    }
  }

  window.S2W = {
    escapeHtml,
    formatDate,
    fetchJson,
    loadSiteData,
    loadGames,
    parsePlaceId,
    toast,
    copyText,
    PLACEHOLDER: 'img/placeholder.svg',
  };

  const yearEl = document.getElementById('year');
  if (yearEl) yearEl.textContent = new Date().getFullYear();
})();
