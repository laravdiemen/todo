/**
 * sync.js — Synchroniseren met data.json in je privé-repo op GitHub.
 *
 * Zo werkt een synchronisatie (`syncNow`):
 *   1. Haal data.json op van GitHub (met de "sha": de versie van het bestand).
 *   2. Voeg die samen met de data op dit apparaat (js/merge.js).
 *   3. Is het resultaat anders dan wat hier stond? Dan wordt het hier opgeslagen.
 *   4. Is het resultaat anders dan wat op GitHub stond? Dan wordt het
 *      teruggeschreven, mét de sha. Heeft je andere apparaat intussen ook
 *      geschreven, dan weigert GitHub dat (de sha klopt niet meer) en
 *      beginnen we opnieuw bij stap 1. Zo gaat er nooit iets verloren.
 *
 * Wanneer er gesynchroniseerd wordt (zie `startAutoSync`):
 *   - bij het openen van de app;
 *   - als je terugkomt in de app (bijvoorbeeld na een andere app);
 *   - een paar seconden nadat je iets wijzigt;
 *   - als je weer internet hebt;
 *   - als je op "Nu synchroniseren" tikt.
 *
 * Instellingen (token, repo) staan alleen op dit apparaat, in localStorage.
 */
import { getData, replaceData, subscribe } from './store.js';
import { mergeData, sameData, toJson } from './merge.js';

const SETTINGS_KEY = 'todo-sync-settings';
const LAST_SYNC_KEY = 'todo-last-sync';
const DELAY_AFTER_CHANGE_MS = 2000;
const API = 'https://api.github.com';

const DEFAULT_SETTINGS = { token: '', owner: 'laravdiemen', repo: 'todo-data', path: 'data.json' };

/* ------------------------------------------------------------------ */
/* Instellingen                                                       */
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

/** Token van dit apparaat verwijderen. De data blijft gewoon staan. */
export function disconnect() {
  localStorage.removeItem(SETTINGS_KEY);
  localStorage.removeItem(LAST_SYNC_KEY);
  setStatus('off');
}

export function isConfigured() {
  const { token, owner, repo, path } = getSettings();
  return Boolean(token && owner && repo && path);
}

/* ------------------------------------------------------------------ */
/* Status (voor op het scherm)                                        */
/* ------------------------------------------------------------------ */

/**
 * state: 'off' (niet ingesteld), 'offline', 'syncing', 'ok' of 'error'
 * message: foutmelding bij 'error'
 * lastSync: tijdstip (ISO) van de laatste gelukte synchronisatie
 */
let status = {
  state: isConfigured() ? 'ok' : 'off',
  message: '',
  lastSync: localStorage.getItem(LAST_SYNC_KEY),
};
const statusListeners = new Set();

export function getSyncStatus() {
  return status;
}

/** Laat `listener(status)` aanroepen als de status verandert. */
export function onSyncStatus(listener) {
  statusListeners.add(listener);
  return () => statusListeners.delete(listener);
}

function setStatus(state, message = '') {
  status = { ...status, state, message };
  if (state === 'ok') {
    status.lastSync = new Date().toISOString();
    localStorage.setItem(LAST_SYNC_KEY, status.lastSync);
  }
  statusListeners.forEach((listener) => listener(status));
}

/* ------------------------------------------------------------------ */
/* Synchroniseren                                                     */
/* ------------------------------------------------------------------ */

let running = null;     // de synchronisatie die nu loopt (een Promise)
let runAgain = false;   // tijdens het synchroniseren iets gewijzigd? Dan straks nog een keer.

/** Synchroniseer nu. Loopt er al een, dan volgt er direct daarna nog een. */
export function syncNow() {
  if (!isConfigured()) {
    setStatus('off');
    return Promise.resolve();
  }
  if (navigator.onLine === false) {
    setStatus('offline');
    return Promise.resolve();
  }
  if (running) {
    runAgain = true;
    return running;
  }

  running = (async () => {
    setStatus('syncing');
    try {
      await syncOnce();
      setStatus('ok');
    } catch (error) {
      console.error('Synchroniseren mislukt', error);
      setStatus('error', error.userMessage || 'Synchroniseren is mislukt. Probeer het later opnieuw.');
    } finally {
      running = null;
      if (runAgain) {
        runAgain = false;
        syncNow();
      }
    }
  })();
  return running;
}

async function syncOnce(attempt = 1) {
  const remote = await readRemote(); // null als data.json nog niet bestaat
  const local = getData();
  const merged = mergeData(local, remote ? remote.data : {});

  if (!sameData(merged, local)) replaceData(merged);

  if (!remote || !sameData(merged, remote.data)) {
    try {
      await writeRemote(merged, remote?.sha);
    } catch (error) {
      // Iemand anders (je andere apparaat) was ons net voor: opnieuw proberen.
      if (error.conflict && attempt < 3) return syncOnce(attempt + 1);
      throw error;
    }
  }
  return undefined;
}

/** Start het automatisch synchroniseren. Wordt één keer aangeroepen vanuit app.js. */
export function startAutoSync() {
  let timer = null;

  // Na een wijziging die je zelf deed: even wachten (misschien volgen er
  // meer), dan synchroniseren.
  subscribe((data, source) => {
    if (source !== 'local' || !isConfigured()) return;
    clearTimeout(timer);
    timer = setTimeout(syncNow, DELAY_AFTER_CHANGE_MS);
  });

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') syncNow();
  });
  window.addEventListener('online', syncNow);

  syncNow();
}

/* ------------------------------------------------------------------ */
/* GitHub API                                                         */
/* ------------------------------------------------------------------ */

/** Lees data.json. Geeft { data, sha } terug, of null als het bestand nog niet bestaat. */
async function readRemote() {
  const { owner, repo, path } = getSettings();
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

/** Schrijf data.json. `sha` is de versie die we gelezen hebben (leeg bij een nieuw bestand). */
async function writeRemote(data, sha) {
  const { owner, repo, path } = getSettings();
  const body = {
    message: `Bijgewerkt vanaf ${deviceName()}`,
    content: textToBase64(toJson(data)),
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

function userError(message) {
  const error = new Error(message);
  error.userMessage = message;
  return error;
}

/* ------------------------------------------------------------------ */
/* Hulpjes                                                            */
/* ------------------------------------------------------------------ */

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

/** Voor in het commit-bericht op GitHub. */
function deviceName() {
  const agent = navigator.userAgent;
  if (/iPad/.test(agent) || (/Macintosh/.test(agent) && navigator.maxTouchPoints > 1)) return 'iPad';
  if (/iPhone/.test(agent)) return 'iPhone';
  if (/Macintosh/.test(agent)) return 'Mac';
  return 'browser';
}
