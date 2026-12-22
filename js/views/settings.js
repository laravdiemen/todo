/**
 * Instellingen — koppelen met GitHub, synchroniseren en de dagelijkse melding.
 */
import { html } from '../html.js';
import { icons } from '../icons.js';
import { formatRelative, formatShort, today } from '../dates.js';
import {
  disconnect, getSettings, getSyncStatus, isConfigured, onSyncStatus, saveSettings, syncNow,
} from '../sync.js';
import {
  disableNotifications, enableNotifications, getNotificationState, sendTestNotification,
} from '../notifications.js';
import { deviceName } from '../github.js';
import { topBar } from '../ui.js';

let stopListening = null;

export function renderSettings(root) {
  const settings = getSettings();
  const connected = isConfigured();

  root.innerHTML = html`
    ${topBar({ title: 'Instellingen', back: '#/' })}
    <main class="page">
      ${connected && html`
        <div class="status-panel sync-panel">
          <div class="sync-status"></div>
          <p class="sync-repo">${settings.owner}/${settings.repo}, bestand ${settings.path}</p>
          <button class="button primary full" data-action="sync">${icons.sync} Nu synchroniseren</button>
        </div>

        <section class="section">
          <h2>Melding om 7:00</h2>
          <div class="status-panel notify-panel"><p class="status-sub">Even kijken…</p></div>
        </section>`}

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
          <li>Bij <b>Permissions → Repository permissions</b>: zet <b>Contents</b> op <b>Read and write</b>.
            Wil je ook testmeldingen kunnen sturen? Zet dan <b>Actions</b> ook op <b>Read and write</b>.</li>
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

  const notifyPanel = root.querySelector('.notify-panel');
  if (notifyPanel) renderNotifyPanel(notifyPanel);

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

/* ------------------------------------------------------------------ */
/* Melding om 7:00                                                    */
/* ------------------------------------------------------------------ */

/**
 * Teken het meldingenblok. `message` is een tekst na een actie
 * (bijvoorbeeld "Testmelding aangevraagd"), `isError` kleurt hem rood.
 */
async function renderNotifyPanel(panel, message = '', isError = false) {
  const state = await getNotificationState();

  const texts = {
    'needs-install': html`<p class="status-sub">Meldingen werken alleen in de app op je beginscherm.
      Open deze pagina in Safari, tik op de deelknop, kies <b>Zet op beginscherm</b> en open de app vanaf daar.</p>`,
    unsupported: html`<p class="status-sub">Deze browser kan geen meldingen ontvangen.</p>`,
    denied: html`<p class="status-sub">Meldingen zijn uitgezet voor deze app. Zet ze aan in de
      Instellingen van je apparaat, bij <b>Meldingen → Todo</b>, en kom dan hier terug.</p>`,
    off: html`
      <p class="status-value">Uit</p>
      <p class="status-sub">Zet dit aan op elk apparaat waarop je de melding wilt krijgen.
        Je krijgt hem alleen als er iets te doen of te laat is.</p>
      <button class="button primary full" data-action="notify-on">Meldingen aanzetten</button>`,
    on: html`
      <p class="status-value">Aan op deze ${deviceName()}</p>
      <p class="status-sub">Elke ochtend rond 7:00 uur, als er iets te doen of te laat is.
        GitHub start soms wat later, dus het kan ook 7:20 worden.</p>
      <div class="button-row">
        <button class="button" data-action="notify-test">Testmelding</button>
        <button class="button" data-action="notify-off">Uitzetten</button>
      </div>`,
  };

  panel.innerHTML = html`
    ${texts[state]}
    ${message && html`<p class="notify-message ${isError ? 'sync-error' : ''}">${message}</p>`}`;

  const button = (action) => panel.querySelector(`[data-action="${action}"]`);

  // Let op: enableNotifications moet direct na de tik starten (eis van iOS),
  // dus geen andere `await` ervoor.
  button('notify-on')?.addEventListener('click', (event) => {
    event.currentTarget.disabled = true;
    enableNotifications()
      .then(() => renderNotifyPanel(panel, 'Meldingen staan aan. Stuur een testmelding om te kijken of hij aankomt.'))
      .catch((error) => renderNotifyPanel(panel, errorText(error), true));
  });

  button('notify-off')?.addEventListener('click', async (event) => {
    event.currentTarget.disabled = true;
    try {
      await disableNotifications();
      renderNotifyPanel(panel, 'Meldingen staan uit op dit apparaat.');
    } catch (error) {
      renderNotifyPanel(panel, errorText(error), true);
    }
  });

  button('notify-test')?.addEventListener('click', async (event) => {
    event.currentTarget.disabled = true;
    try {
      await sendTestNotification();
      renderNotifyPanel(panel, 'Testmelding aangevraagd. GitHub doet er meestal een halve tot twee minuten over.');
    } catch (error) {
      renderNotifyPanel(panel, errorText(error), true);
    }
  });
}

function errorText(error) {
  console.error(error);
  return error.userMessage || 'Dat lukte niet. Probeer het later opnieuw.';
}
