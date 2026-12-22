/**
 * Item — details, eerstvolgende datum en de volledige geschiedenis.
 */
import { html } from '../html.js';
import { icons } from '../icons.js';
import { formatDuration, formatLong, formatShort } from '../dates.js';
import { deleteItem, getCategory, getCompletionsForItem, getItem } from '../store.js';
import { analyzeItem, describeSchedule } from '../schedule.js';
import { categoryLabel, emptyState, rhythmBar, statusDetail, statusText, topBar } from '../ui.js';
import { openCompletionSheet } from './completion-sheet.js';

export function renderItemDetail(root, { id }) {
  const item = getItem(id);
  if (!item) {
    root.innerHTML = html`${topBar({ title: 'Niet gevonden', back: '#/' })}
      <main class="page">${emptyState('Dit item bestaat niet (meer).')}</main>`;
    return;
  }

  const analysis = analyzeItem(item, getCompletionsForItem(item.id));
  // De datum staat al onder de balk; hier alleen "x keer gemist".
  const detail = analysis.status === 'late' ? statusDetail(analysis) : null;

  root.innerHTML = html`
    ${topBar({
      title: '',
      back: '#/',
      actions: html`<a class="icon-button" href="#/item/${item.id}/edit" aria-label="Bewerken">${icons.edit}</a>`,
    })}
    <main class="page">
      <div class="detail-header">
        ${categoryLabel(getCategory(item.categoryId))}
        <h1 class="detail-title">${item.title}</h1>
        <p class="detail-schedule">${describeSchedule(item.schedule)}</p>
      </div>

      <div class="status-panel status-${analysis.status}">
        <p class="status-value">${statusText(analysis)}</p>
        ${detail && html`<p class="status-sub">${detail}</p>`}
        ${rhythmBar(analysis, { large: true })}
        <div class="rhythm-ends">
          <span>${analysis.lastDone ? `Laatst ${formatShort(analysis.lastDone)}` : 'Nog nooit gedaan'}</span>
          <span>${analysis.status === 'late' ? 'Gepland' : 'Volgende'} ${formatShort(analysis.nextDue)}</span>
        </div>
        <button class="button primary full" data-action="complete">${icons.check} Afvinken</button>
      </div>

      <section class="section">
        <h2>Geschiedenis<span class="count">${analysis.history.length}</span></h2>
        ${analysis.history.length === 0
          ? emptyState('Hier komt elke keer te staan dat je het gedaan hebt.')
          : html`<ol class="timeline">${analysis.history.map(historyEntry)}</ol>`}
      </section>

      <button class="button subtle-danger" data-action="delete">${icons.trash} Item verwijderen</button>
    </main>`;

  root.querySelector('[data-action="complete"]').addEventListener('click', () => {
    openCompletionSheet({ itemId: item.id });
  });

  root.querySelectorAll('[data-completion]').forEach((entry) => {
    entry.addEventListener('click', () => {
      const found = analysis.history.find((h) => h.completion.id === entry.dataset.completion);
      openCompletionSheet({ completion: found.completion });
    });
  });

  root.querySelector('[data-action="delete"]').addEventListener('click', () => {
    if (confirm(`"${item.title}" en de hele geschiedenis verwijderen?`)) {
      deleteItem(item.id);
      location.hash = '#/';
    }
  });
}

/** Eén punt op de tijdlijn. Tikken = bewerken. */
function historyEntry({ completion, daysLate }) {
  const late = daysLate > 0;
  return html`
    <li class="timeline-entry ${late ? 'is-late' : 'is-ontime'}">
      <button class="timeline-button" data-completion="${completion.id}" aria-label="Afvinking van ${formatLong(completion.date)} bewerken">
        <span class="timeline-date">${formatLong(completion.date)}</span>
        <span class="timeline-status">${late ? `${formatDuration(daysLate)} te laat` : 'Op tijd'}</span>
        ${completion.note && html`<span class="timeline-note">${completion.note}</span>`}
      </button>
    </li>`;
}
