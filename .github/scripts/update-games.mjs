// Refreshes data/games.json with the CURRENT Roblox game name and thumbnail
// for every place ID used by a script. Run by the "Update game thumbnails"
// GitHub Actions workflow on every push and every 10 minutes.
//
// Roblox thumbnail URLs are versioned: a game developer changing the game icon
// gives a new URL. Storing that URL here, and letting the site read this file
// fresh, is what makes thumbnails update on their own.
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const SCRIPTS_FILE = path.join(ROOT, 'data', 'scripts.json');
const GAMES_FILE = path.join(ROOT, 'data', 'games.json');
const UA = 'scriptz2win-thumbnail-updater/1.0';
const CONCURRENCY = 4;

function readJson(file, fallback) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return fallback;
  }
}

async function rbxJson(url) {
  const res = await fetch(url, {
    headers: { 'User-Agent': UA, Accept: 'application/json' },
    signal: AbortSignal.timeout(10000),
  });
  if (!res.ok) throw new Error(`${res.status} for ${url}`);
  return res.json();
}

async function mapLimit(items, limit, fn) {
  const out = new Array(items.length);
  let next = 0;
  async function worker() {
    while (next < items.length) {
      const i = next++;
      out[i] = await fn(items[i]);
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return out;
}

function iconVersion(url) {
  const m = String(url || '').match(/180DAY-([a-f0-9]+)/i) || String(url || '').match(/\/([a-f0-9]{24,})\//i);
  return m ? m[1].slice(0, 16) : '';
}

function chunks(list, size) {
  const out = [];
  for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size));
  return out;
}

async function main() {
  const db = readJson(SCRIPTS_FILE, { scripts: [] });
  const scripts = Array.isArray(db.scripts) ? db.scripts : [];
  const old = readJson(GAMES_FILE, { games: {} });
  const oldGames = old && typeof old.games === 'object' && old.games ? old.games : {};

  const placeIds = [...new Set(scripts.map((s) => Number(s.placeId)).filter((n) => Number.isSafeInteger(n) && n > 0))];
  if (!placeIds.length) {
    console.log('No scripts with a game yet.');
  }

  // 1. place ID -> universe ID
  const universeByPlace = new Map();
  await mapLimit(placeIds, CONCURRENCY, async (placeId) => {
    try {
      const json = await rbxJson(`https://apis.roblox.com/universes/v1/places/${placeId}/universe`);
      const universeId = Number(json.universeId);
      if (Number.isSafeInteger(universeId) && universeId > 0) universeByPlace.set(placeId, universeId);
    } catch (err) {
      console.warn(`place ${placeId}: universe lookup failed (${err.message})`);
    }
  });

  // 2. game names + creators (batched)
  const universeIds = [...new Set([...universeByPlace.values()])];
  const infoByUniverse = new Map();
  for (const batch of chunks(universeIds, 50)) {
    try {
      const json = await rbxJson(`https://games.roblox.com/v1/games?universeIds=${batch.join(',')}`);
      for (const g of json.data || []) {
        infoByUniverse.set(Number(g.id), { name: g.name || '', creator: g.creator?.name || '' });
      }
    } catch (err) {
      console.warn(`games batch failed (${err.message})`);
    }
  }

  // 3. current game icons (batched)
  const iconByPlace = new Map();
  for (const batch of chunks(placeIds, 50)) {
    try {
      const json = await rbxJson(
        `https://thumbnails.roblox.com/v1/places/gameicons?placeIds=${batch.join(',')}` +
          `&returnPolicy=PlaceHolder&size=512x512&format=Png&isCircular=false`
      );
      for (const item of json.data || []) {
        if (item.imageUrl) iconByPlace.set(Number(item.targetId), item.imageUrl);
      }
    } catch (err) {
      console.warn(`icons batch failed (${err.message})`);
    }
  }

  // 4. build the new map, keeping the previous entry when a lookup fails
  const games = {};
  for (const placeId of placeIds) {
    const prev = oldGames[String(placeId)] || {};
    const universeId = universeByPlace.get(placeId) || prev.universeId || 0;
    const info = infoByUniverse.get(universeId) || {};
    const iconUrl = iconByPlace.get(placeId) || prev.iconUrl || '';
    games[String(placeId)] = {
      placeId,
      universeId,
      name: info.name || prev.name || '',
      creator: info.creator || prev.creator || '',
      iconUrl,
      version: iconUrl ? iconVersion(iconUrl) : '',
    };
  }

  const before = JSON.stringify(oldGames);
  const after = JSON.stringify(games);
  if (before === after) {
    console.log('No changes.');
    return;
  }

  const output = { updatedAt: new Date().toISOString(), games };
  fs.mkdirSync(path.dirname(GAMES_FILE), { recursive: true });
  fs.writeFileSync(GAMES_FILE, JSON.stringify(output, null, 2) + '\n');
  console.log(`Updated ${Object.keys(games).length} game(s) in data/games.json.`);
}

main().catch((err) => {
  console.error('update-games failed:', err);
  process.exit(1);
});
