/**
 * github.js — Praten met je privé-repo op GitHub.
 *
 * Hier staan:
 * - de koppeling (token, gebruiker, repo), alleen bewaard op dit apparaat;
 * - lezen en schrijven van JSON-bestanden in de repo (via de GitHub API);
 * - een GitHub Action starten (voor de testmelding).
 *
 * js/sync.js gebruikt dit voor data.json, js/notifications.js voor de
 * bestanden in de map push/.
 */

const SETTINGS_KEY = 'todo-sync-settings';
const API = 'https://api.github.com';

const DEFAULT_SETTINGS = { token: '', owner: 'laravdiemen', repo: 'todo-data', path: 'data.json' };

/* ------------------------------------------------------------------ */
/* Koppeling                                                          */
/* ------------------------------------------------------------------ */

export function getSettings() {
  try {
    return { ...DEFAULT_SETTINGS, ...JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}') };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(settings) {
  localStorage.setItem(SETTINGS_KEY, JSON.stringify({ ...getSettings(), ...settings }));
}

export function clearSettings() {
  localStorage.removeItem(SETTINGS_KEY);
}

export function isConfigured() {
  const { token, owner, repo, path } = getSettings();
  return Boolean(token && owner && repo && path);
}

/* ------------------------------------------------------------------ */
/* Bestanden lezen en schrijven                                       */
/* ------------------------------------------------------------------ */

/**
 * Lees een JSON-bestand uit de repo.
 * Geeft { data, sha } terug (sha = versie van het bestand), of null als het
 * bestand niet bestaat.
 */
export async function readJsonFile(path) {
  const { owner, repo } = getSettings();
  const response = await request('GET', `/repos/${owner}/${repo}/contents/${path}`);

  if (response.status === 404) {
    // Bestaat het bestand niet, of de hele repo niet (of geen toegang)?
    const repoResponse = await request('GET', `/repos/${owner}/${repo}`);
    if (repoResponse.status === 404) {
      throw userError(`Repo ${owner}/${repo} niet gevonden, of je token heeft er geen toegang toe.`);
    }
    if (!repoResponse.ok) throw await responseError(repoResponse);
    return null;
  }
  if (!response.ok) throw await responseError(response);

  const file = await response.json();
  try {
    return { data: JSON.parse(base64ToText(file.content)), sha: file.sha };
  } catch {
    throw userError(`${path} op GitHub is geen geldige JSON. Herstel het bestand op GitHub.`);
  }
}

/**
 * Schrijf een bestand naar de repo (wordt een commit).
 * `sha` is de versie die je gelezen hebt; leeg bij een nieuw bestand.
 * Heeft iemand anders het bestand intussen gewijzigd, dan gooit dit een fout
 * met `conflict: true`: lees dan opnieuw en probeer het nog eens.
 */
export async function writeFile(path, text, sha, message) {
  const { owner, repo } = getSettings();
  const body = {
    message: `${message} (${deviceName()})`,
    content: textToBase64(text),
    ...(sha ? { sha } : {}),
  };
  const response = await request('PUT', `/repos/${owner}/${repo}/contents/${path}`, body);

  if (response.status === 409 || response.status === 422) {
    const error = new Error('Versieconflict');
    error.conflict = true;
    throw error;
  }
  if (!response.ok) throw await responseError(response);
}

/**
 * Lees een JSON-bestand, pas het aan met `change(data)` en schrijf het terug.
 * Bij een versieconflict wordt het automatisch opnieuw geprobeerd.
 * @param {string} path
 * @param {(data: any|null) => any} change  krijgt de huidige inhoud (of null), geeft de nieuwe terug
 */
export async function updateJsonFile(path, change, message) {
  for (let attempt = 1; ; attempt += 1) {
    const current = await readJsonFile(path);
    const next = change(current ? current.data : null);
    try {
      await writeFile(path, `${JSON.stringify(next, null, 2)}\n`, current?.sha, message);
      return next;
    } catch (error) {
      if (!error.conflict || attempt >= 3) throw error;
    }
  }
}

/* ------------------------------------------------------------------ */
/* GitHub Actions                                                     */
/* ------------------------------------------------------------------ */

/** Start een workflow in de repo (bijvoorbeeld de dagelijkse melding als test). */
export async function runWorkflow(workflowFile, inputs = {}) {
  const { owner, repo } = getSettings();
  const response = await request('POST', `/repos/${owner}/${repo}/actions/workflows/${workflowFile}/dispatches`, {
    ref: 'main',
    inputs,
  });
  if (response.status === 404) {
    throw userError(`De workflow ${workflowFile} staat nog niet in ${owner}/${repo}. Push eerst de map .github naar GitHub.`);
  }
  if (response.status === 403) {
    throw userError('Je token mag geen GitHub Actions starten. Geef hem bij "Actions" de rechten "Read and write".');
  }
  if (!response.ok) throw await responseError(response);
}

/* ------------------------------------------------------------------ */
/* Intern                                                             */
/* ------------------------------------------------------------------ */

async function request(method, url, body) {
  try {
    return await fetch(API + url, {
      method,
      cache: 'no-store',
      headers: {
        Accept: 'application/vnd.github+json',
        Authorization: `Bearer ${getSettings().token}`,
        ...(body ? { 'Content-Type': 'application/json' } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw userError('Geen verbinding met GitHub. Je wijzigingen staan veilig op dit apparaat en gaan mee zodra je weer internet hebt.');
  }
}

/** Vertaal een foutantwoord van GitHub naar een begrijpelijke melding. */
async function responseError(response) {
  if (response.status === 401) {
    return userError('GitHub accepteert je token niet. Misschien is hij verlopen: maak een nieuwe aan en vul hem hieronder in.');
  }
  if (response.status === 403) {
    return userError('Je token mag niet in deze repo schrijven. Geef hem bij "Contents" de rechten "Read and write".');
  }
  let detail = '';
  try {
    detail = (await response.json()).message || '';
  } catch { /* geen JSON */ }
  return userError(`GitHub gaf een fout (${response.status}${detail ? `: ${detail}` : ''}).`);
}

/** Een fout met een tekst die je zo aan de gebruiker kunt laten zien. */
export function userError(message) {
  const error = new Error(message);
  error.userMessage = message;
  return error;
}

/** GitHub stuurt bestanden als base64; deze twee functies kunnen ook met é, ë enz. overweg. */
function base64ToText(base64) {
  const binary = atob(base64.replace(/\s/g, ''));
  const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

function textToBase64(text) {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  bytes.forEach((byte) => { binary += String.fromCharCode(byte); });
  return btoa(binary);
}

/** Naam van dit apparaat, voor commit-berichten en de lijst met meldingen. */
export function deviceName() {
  const agent = navigator.userAgent;
  if (/iPad/.test(agent) || (/Macintosh/.test(agent) && navigator.maxTouchPoints > 1)) return 'iPad';
  if (/iPhone/.test(agent)) return 'iPhone';
  if (/Macintosh/.test(agent)) return 'Mac';
  return 'browser';
}
