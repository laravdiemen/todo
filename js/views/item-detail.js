/**
 * Item — details, eerstvolgende datum en de volledige geschiedenis.
 */
import { html } from '../html.js';
import { icons } from '../icons.js';
import { formatDuration, formatLong, formatRelative, formatShort } from '../dates.js';
import { deleteItem, getCategory, getCompletionsForItem, getItem } from '../store.js';
import { analyzeItem, describeSchedule } from '../schedule.js';
import { categoryDot, emptyState, statusText, topBar } from '../ui.js';
import { openCompletionSheet } from './completion-sheet.js';

export function renderItemDetail(root, { id }) {
  const item = getItem(id);
  if (!item) {
    root.innerHTML = html`${topBar({ title: 'Niet gevonden', back: '#/' })}
      <main class="page">${emptyState('Dit item bestaat niet (meer).')}</main>`;
    return;
  }

  const category = getCategory(item.categoryId);
  const analysis = analyzeItem(item, getCompletionsForItem(item.id));

  root.innerHTML = html`
    ${topBar({
      title: '',
      back: '#/',
      actions: html`<a class="icon-button" href="#/item/${item.id}/edit" aria-label="Bewerken">${icons.edit}</a>`,
    })}
    <main class="page">
      <div class="detail-header">
        <h1 class="detail-title">${item.title}</h1>
        <p class="detail-meta">
          ${categoryDot(category)} ${category ? category.name : 'Geen categorie'}
          · ${describeSchedule(item.schedule)}
        </p>
      </div>

      <div class="card status-card status-${analysis.status}">
        <div>
          <div class="status-label">Volgende keer</div>
          <div class="status-value">${statusText(analysis)}</div>
          ${analysis.status === 'late' && html`<div class="status-sub">Gepland op ${formatShort(analysis.nextDue)}</div>`}
          <div class="status-sub">
            ${analysis.lastDone
              ? `Laatst gedaan: ${formatShort(analysis.lastDone)} (${formatRelative(analysis.lastDone)})`
              : 'Nog nooit gedaan'}
          </div>
        </div>
        <button class="button primary" data-action="complete">${icons.check} Afvinken</button>
      </div>

      <section class="section">
        <h2>Geschiedenis <span class="count">${analysis.history.length}</span></h2>
        ${analysis.history.length === 0
          ? emptyState('Nog niets afgevinkt.')
          : html`<ul class="list">${analysis.history.map(historyRow)}</ul>`}
      </section>

      <button class="button danger full" data-action="delete">${icons.trash} Item verwijderen</button>
    </main>`;

  root.querySelector('[data-action="complete"]').addEventListener('click', () => {
    openCompletionSheet({ itemId: item.id });
  });

  root.querySelectorAll('[data-completion]').forEach((row) => {
    row.addEventListener('click', () => {
      const entry = analysis.history.find((h) => h.completion.id === row.dataset.completion);
      openCompletionSheet({ completion: entry.completion });
    });
  });

  root.querySelector('[data-action="delete"]').addEventListener('click', () => {
    if (confirm(`"${item.title}" en de hele geschiedenis verwijderen?`)) {
      deleteItem(item.id);
      location.hash = '#/';
    }
  });
}

function historyRow({ completion, daysLate }) {
  return html`
    <li>
      <button class="row history-row" data-completion="${completion.id}">
        <span class="row-text">
          <span class="row-title">${formatLong(completion.date)}</span>
          <span class="row-meta ${daysLate > 0 ? 'late-text' : 'ontime-text'}">
            ${daysLate > 0 ? `${formatDuration(daysLate)} te laat` : 'Op tijd'}
          </span>
          ${completion.note && html`<span class="history-note">${icons.note} ${completion.note}</span>`}
        </span>
      </button>
    </li>`;
}
