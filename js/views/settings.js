/**
 * Synchroniseren — token invullen, status bekijken, handmatig synchroniseren.
 */
import { html } from '../html.js';
import { icons } from '../icons.js';
import { formatRelative, formatShort, today } from '../dates.js';
import {
  disconnect, getSettings, getSyncStatus, isConfigured, onSyncStatus, saveSettings, syncNow,
} from '../sync.js';
import { topBar } from '../ui.js';

let stopListening = null;

export function renderSettings(root) {
  const settings = getSettings();
  const connected = isConfigured();

  root.innerHTML = html`
    ${topBar({ title: 'Synchroniseren', back: '#/' })}
    <main class="page">
      ${connected && html`
        <div class="status-panel sync-panel">
          <div class="sync-status"></div>
          <p class="sync-repo">${settings.owner}/${settings.repo}, bestand ${settings.path}</p>
          <button class="button primary full" data-action="sync">${icons.sync} Nu synchroniseren</button>
        </div>`}

      ${!connected && html`
        <div class="intro">
          <h1 class="detail-title">Zelfde lijst op iPhone en iPad</h1>
          <p>Je data wordt bewaard in je privé-repo op GitHub. Vul hieronder een token in;
            dat doe je één keer per apparaat.</p>
        </div>`}

      <form class="form settings-form">
        <h2 class="form-heading">${connected ? 'Instellingen' : 'Koppelen met GitHub'}</h2>
        <label class="field">
          <span>Token</span>
          <input name="token" type="password" autocomplete="off" autocapitalize="off" spellcheck="false"
            placeholder="${connected ? 'Laat leeg om het huidige token te houden' : 'github_pat_…'}">
        </label>
        <div class="field-row">
          <label class="field grow">
            <span>GitHub-gebruiker</span>
            <input name="owner" type="text" value="${settings.owner}" autocapitalize="off" spellcheck="false" required>
          </label>
          <label class="field grow">
            <span>Repo</span>
            <input name="repo" type="text" value="${settings.repo}" autocapitalize="off" spellcheck="false" required>
          </label>
        </div>
        <p class="form-error" hidden></p>
        <button type="submit" class="button primary">${connected ? 'Opslaan' : 'Koppelen'}</button>
      </form>

      <details class="help" ${connected ? '' : 'open'}>
        <summary>Zo maak je een token</summary>
        <ol>
          <li>Ga op GitHub naar <b>Settings → Developer settings → Personal access tokens → Fine-grained tokens</b>
            en kies <b>Generate new token</b>.</li>
          <li>Geef hem een naam, bijvoorbeeld "Todo iPhone", en kies een vervaldatum.
            Is hij verlopen, dan meldt de app dat vanzelf.</li>
          <li>Bij <b>Repository access</b>: kies <b>Only select repositories</b> en dan <b>${settings.repo}</b>.</li>
          <li>Bij <b>Permissions → Repository permissions</b>: zet <b>Contents</b> op <b>Read and write</b>.</li>
          <li>Klik op <b>Generate token</b>, kopieer hem en plak hem hierboven.</li>
        </ol>
        <p>Het token blijft alleen op dit apparaat bewaard en kan alleen bij die ene repo.</p>
      </details>

      ${connected && html`
        <button class="button subtle-danger" data-action="disconnect">Ontkoppelen op dit apparaat</button>`}
    </main>`;

  // Status bijwerken zonder het hele scherm (en wat je aan het typen bent) te vervangen.
  const statusElement = root.querySelector('.sync-status');
  const showStatus = (status) => { if (statusElement) statusElement.innerHTML = statusHtml(status); };
  showStatus(getSyncStatus());
  stopListening?.();
  stopListening = onSyncStatus((status) => {
    if (!root.contains(statusElement)) {
      stopListening();
      return;
    }
    showStatus(status);
  });

  root.querySelector('[data-action="sync"]')?.addEventListener('click', () => syncNow());

  root.querySelector('[data-action="disconnect"]')?.addEventListener('click', () => {
    if (confirm('Token van dit apparaat verwijderen? Je data blijft hier en op GitHub gewoon staan.')) {
      disconnect();
      renderSettings(root);
    }
  });

  const form = root.querySelector('.settings-form');
  const error = form.querySelector('.form-error');
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const token = form.elements.token.value.trim();
    const owner = form.elements.owner.value.trim();
    const repo = form.elements.repo.value.trim();

    if (!connected && !token) {
      error.textContent = 'Plak eerst je token.';
      error.hidden = false;
      return;
    }
    if (!owner || !repo) {
      error.textContent = 'Vul je GitHub-gebruikersnaam en de naam van de repo in.';
      error.hidden = false;
      return;
    }

    saveSettings({ owner, repo, ...(token ? { token } : {}) });
    renderSettings(root);
    await syncNow();
  });
}

function statusHtml({ state, message, lastSync }) {
  if (state === 'syncing') {
    return html`<p class="status-value">Bezig…</p>`;
  }
  if (state === 'offline') {
    return html`<p class="status-value">Offline</p>
      <p class="status-sub">Je wijzigingen staan veilig op dit apparaat en gaan mee zodra je weer internet hebt.</p>`;
  }
  if (state === 'error') {
    return html`<p class="status-value sync-error">Niet gelukt</p><p class="status-sub">${message}</p>`;
  }
  return html`
    <p class="status-value">Bijgewerkt</p>
    <p class="status-sub">${lastSync ? lastSyncText(lastSync) : 'Nog niet gesynchroniseerd'}</p>`;
}

function lastSyncText(iso) {
  const moment = new Date(iso);
  const time = moment.toLocaleTimeString('nl-NL', { hour: '2-digit', minute: '2-digit' });
  const day = `${moment.getFullYear()}-${String(moment.getMonth() + 1).padStart(2, '0')}-${String(moment.getDate()).padStart(2, '0')}`;
  const dayText = day === today() ? 'vandaag' : `${formatShort(day)} (${formatRelative(day)})`;
  return `Laatst gesynchroniseerd ${dayText} om ${time}`;
}
