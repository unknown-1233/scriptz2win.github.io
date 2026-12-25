/* GitHub API helper for the admin page. The site is static (GitHub Pages),
   so uploads are committed straight to the repository with a fine-grained
   GitHub token that only the admin pastes into this browser. */
(function () {
  const C = window.S2W_CONFIG;
  const API = 'https://api.github.com';
  const TOKEN_KEY = 's2w_github_token';

  function getToken() {
    try {
      return localStorage.getItem(TOKEN_KEY) || '';
    } catch (e) {
      return '';
    }
  }

  function setToken(token) {
    try {
      if (token) localStorage.setItem(TOKEN_KEY, token);
      else localStorage.removeItem(TOKEN_KEY);
    } catch (e) {
      /* storage blocked */
    }
  }

  async function gh(path, opts) {
    const options = Object.assign({ method: 'GET' }, opts || {});
    const headers = Object.assign(
      {
        Accept: 'application/vnd.github+json',
        'X-GitHub-Api-Version': '2022-11-28',
      },
      options.headers || {}
    );
    const token = getToken();
    if (token) headers.Authorization = 'Bearer ' + token;
    if (options.body && typeof options.body !== 'string') {
      headers['Content-Type'] = 'application/json';
      options.body = JSON.stringify(options.body);
    }
    options.headers = headers;
    const res = await fetch(API + path, options);
    let data = null;
    try {
      data = await res.json();
    } catch (e) {
      data = null;
    }
    if (!res.ok) {
      let msg = data && data.message ? data.message : `GitHub request failed (${res.status})`;
      if (res.status === 401) msg = 'GitHub rejected the token. Check that it is valid and not expired.';
      if (res.status === 404) msg = 'Not found in the repository. Check the token permissions.';
      const err = new Error(msg);
      err.status = res.status;
      throw err;
    }
    return data;
  }

  function repoPath(path) {
    return `/repos/${C.OWNER}/${C.REPO}/contents/${path}`;
  }

  function utf8ToBase64(str) {
    const bytes = new TextEncoder().encode(str);
    let binary = '';
    for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
    return btoa(binary);
  }

  function base64ToUtf8(b64) {
    const binary = atob(String(b64 || '').replace(/\s/g, ''));
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return new TextDecoder().decode(bytes);
  }

  /** Checks the token can write to the repo (push permission). */
  async function verifyToken() {
    const data = await gh(`/repos/${C.OWNER}/${C.REPO}`);
    if (!data.permissions || !data.permissions.push) {
      throw new Error(
        `This token cannot write to ${C.OWNER}/${C.REPO}. Create it with Contents: Read and write for this repository.`
      );
    }
    return data;
  }

  /** Returns { sha, text } or null when the file does not exist. */
  async function getFile(path) {
    try {
      const data = await gh(`${repoPath(path)}?ref=${encodeURIComponent(C.BRANCH)}`);
      return { sha: data.sha, text: base64ToUtf8(data.content) };
    } catch (err) {
      if (err.status === 404) return null;
      throw err;
    }
  }

  async function putFile(path, text, message, sha) {
    const body = { message, content: utf8ToBase64(text), branch: C.BRANCH };
    if (sha) body.sha = sha;
    return gh(repoPath(path), { method: 'PUT', body });
  }

  async function deleteFile(path, sha, message) {
    return gh(repoPath(path), { method: 'DELETE', body: { message, sha, branch: C.BRANCH } });
  }

  window.S2WGH = { getToken, setToken, verifyToken, getFile, putFile, deleteFile, utf8ToBase64, base64ToUtf8 };
})();
