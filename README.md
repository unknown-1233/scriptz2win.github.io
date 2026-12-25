# scriptz2win

A Roblox script library like ScriptBlox, with two differences:

- **You are the only uploader.** Scripts can only be added, edited or deleted from the admin page, and saving requires your GitHub token.
- **Game thumbnails are live.** Every script is linked to a Roblox game. A GitHub Actions workflow asks Roblox for each game's current name and thumbnail every 15 minutes, so when a game developer changes the thumbnail, the site shows the new one automatically.

The whole site is static and runs on GitHub Pages. There is no server to pay for or maintain.

## Pages

| Page | What it is |
| --- | --- |
| `index.html` | Browse, search and filter scripts |
| `script.html?id=<id>` | One script: code, copy button, one-line `loadstring` URL |
| `admin.html` | Upload, edit and delete scripts (needs your GitHub token) |

## How uploading works

GitHub Pages cannot run a login server, so the admin page talks to the GitHub API directly:

1. Create a fine-grained GitHub token for this repository only, with **Contents: Read and write** permission: GitHub → Settings → Developer settings → Personal access tokens → Fine-grained tokens.
2. Open `admin.html`, paste the token and press **Connect GitHub**.
3. Paste a Roblox game link (for example `https://www.roblox.com/games/920587237/Adopt-Me`), fill in the form and press **Publish script**.

The page commits the script to `lua/<id>.lua` and updates `data/scripts.json`. The token stays in your browser's local storage only. Press **Log out** to remove it from that browser. If you ever leak it, delete the token on GitHub.

## How live thumbnails work

- `data/scripts.json` holds script details and each script's Roblox place ID. It never holds a thumbnail.
- `.github/workflows/update-games.yml` runs on every push and every 15 minutes. It runs `.github/scripts/update-games.mjs`, which asks the Roblox APIs for each game's current name and icon URL, writes them to `data/games.json`, commits the change and deploys the site to GitHub Pages.
- The site reads `data/games.json` fresh (no cache) on load and once a minute, so a changed game thumbnail appears on its own.
- If a game has no icon yet, a neutral placeholder is shown.

## Repository layout

| Path | What it is |
| --- | --- |
| `index.html`, `script.html`, `admin.html`, `404.html` | Pages |
| `css/style.css` | Styles |
| `js/` | Page scripts; `js/config.js` holds the GitHub owner and repo name |
| `data/scripts.json` | Script list (edited by the admin page) |
| `lua/<id>.lua` | Script code (edited by the admin page) |
| `data/games.json` | Current game names and thumbnail URLs (written by the workflow) |
| `.github/workflows/update-games.yml` | Thumbnail refresh and GitHub Pages deploy |
| `.github/scripts/update-games.mjs` | Roblox lookup used by the workflow |

## Run locally

```bash
python3 -m http.server 3000
# open http://localhost:3000
```

To refresh thumbnails locally: `node .github/scripts/update-games.mjs`

## Notes

- If you rename your GitHub account or repository, update `OWNER`, `REPO` and `RAW_BASE` in `js/config.js`.
- GitHub Pages must use the GitHub Actions source: repository → Settings → Pages → Build and deployment → Source: GitHub Actions. The workflow turns Pages on by itself when it can; if the first run fails at "Set up GitHub Pages", pick that source once in Settings.
- The one-line loadstring points at `raw.githubusercontent.com`, so script updates are live without a site rebuild.
- This project is not affiliated with Roblox Corporation.
