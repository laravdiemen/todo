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
 * Het lezen en schrijven zelf gebeurt in js/github.js.
 */
import { getData, replaceData, subscribe } from './store.js';
import { mergeData, sameData, toJson } from './merge.js';
import { clearSettings, getSettings, isConfigured, readJsonFile, writeFile } from './github.js';

// De koppeling zelf (token, repo) staat in github.js; ook hier beschikbaar voor het instellingenscherm.
export { getSettings, isConfigured, saveSettings } from './github.js';

const LAST_SYNC_KEY = 'todo-last-sync';
const DELAY_AFTER_CHANGE_MS = 2000;

/** Token van dit apparaat verwijderen. De data blijft gewoon staan. */
export function disconnect() {
  clearSettings();
  localStorage.removeItem(LAST_SYNC_KEY);
  setStatus('off');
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
  const { path } = getSettings();
  const remote = await readJsonFile(path); // null als data.json nog niet bestaat
  const local = getData();
  const merged = mergeData(local, remote ? remote.data : {});

  if (!sameData(merged, local)) replaceData(merged);

  if (!remote || !sameData(merged, remote.data)) {
    try {
      await writeFile(path, toJson(merged), remote?.sha, 'Bijgewerkt');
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
