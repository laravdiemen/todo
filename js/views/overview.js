/**
 * Overzicht — het hoofdscherm: te laat, vandaag en binnenkort.
 */
import { html } from '../html.js';
import { icons } from '../icons.js';
import { getCategoriesSorted, getCategory, getCompletionsForItem, getData } from '../store.js';
import { analyzeItem } from '../schedule.js';
import { categoryDot, emptyState, statusText, topBar } from '../ui.js';
import { openCompletionSheet } from './completion-sheet.js';

const FILTER_KEY = 'todo-filter';

/** Gekozen categorie-filter: 'all', 'none' (zonder categorie) of een categorie-id. */
let filter = localStorage.getItem(FILTER_KEY) || 'all';

export function renderOverview(root) {
  const categories = getCategoriesSorted();
  if (filter !== 'all' && filter !== 'none' && !getCategory(filter)) filter = 'all';

  // Reken elk item door en verdeel ze over de drie groepen.
  const rows = getData().items
    .filter((item) => matchesFilter(item))
    .map((item) => ({ item, analysis: analyzeItem(item, getCompletionsForItem(item.id)) }))
    .sort((a, b) => (a.analysis.nextDue.localeCompare(b.analysis.nextDue)
      || a.item.title.localeCompare(b.item.title, 'nl')));

  const late = rows.filter((row) => row.analysis.status === 'late');
  const dueToday = rows.filter((row) => row.analysis.status === 'today');
  const upcoming = rows.filter((row) => row.analysis.status === 'upcoming');

  const hasItems = getData().items.length > 0;

  root.innerHTML = html`
    ${topBar({
      title: 'Todo',
      actions: html`
        <a class="icon-button" href="#/categories" aria-label="Categorieën">${icons.tag}</a>
        <a class="icon-button primary" href="#/new" aria-label="Nieuw item">${icons.plus}</a>`,
    })}
    <main class="page">
      ${categories.length > 0 && html`
        <nav class="chips" aria-label="Filter op categorie">
          ${chip('all', 'Alles')}
          ${categories.map((category) => chip(category.id, category.name, category.color))}
          ${getData().items.some((item) => !item.categoryId) && chip('none', 'Zonder categorie')}
        </nav>`}

      ${!hasItems && emptyState(
        'Nog geen items. Maak je eerste terugkerende taak aan.',
        html`<a class="button primary" href="#/new">${icons.plus} Nieuw item</a>`,
      )}
      ${hasItems && rows.length === 0 && emptyState('Geen items in deze categorie.')}

      ${section('Te laat', late, 'late')}
      ${section('Vandaag', dueToday, 'today')}
      ${section('Binnenkort', upcoming, 'upcoming')}
    </main>`;

  // Filter-knoppen
  root.querySelectorAll('[data-filter]').forEach((button) => {
    button.addEventListener('click', () => {
      filter = button.dataset.filter;
      localStorage.setItem(FILTER_KEY, filter);
      renderOverview(root);
    });
  });

  // Afvink-knoppen
  root.querySelectorAll('[data-complete]').forEach((button) => {
    button.addEventListener('click', () => openCompletionSheet({ itemId: button.dataset.complete }));
  });
}

function matchesFilter(item) {
  if (filter === 'all') return true;
  if (filter === 'none') return !item.categoryId;
  return item.categoryId === filter;
}

function chip(value, label, color) {
  return html`
    <button class="chip ${filter === value ? 'selected' : ''}" data-filter="${value}">
      ${color && html`<span class="dot" style="background:${color}"></span>`}${label}
    </button>`;
}

function section(title, rows, kind) {
  if (rows.length === 0) return null;
  return html`
    <section class="section section-${kind}">
      <h2>${title} <span class="count">${rows.length}</span></h2>
      <ul class="list">${rows.map(itemRow)}</ul>
    </section>`;
}

function itemRow({ item, analysis }) {
  const category = getCategory(item.categoryId);
  return html`
    <li class="row status-${analysis.status}">
      <a class="row-main" href="#/item/${item.id}">
        ${categoryDot(category)}
        <span class="row-text">
          <span class="row-title">${item.title}</span>
          <span class="row-meta">${statusText(analysis)}${category && html` · ${category.name}`}</span>
        </span>
      </a>
      <button class="check-button" data-complete="${item.id}" aria-label="${item.title} afvinken">
        ${icons.check}
      </button>
    </li>`;
}
