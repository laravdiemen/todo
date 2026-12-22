/**
 * Overzicht — het hoofdscherm: te laat, vandaag en binnenkort.
 */
import { html } from '../html.js';
import { icons } from '../icons.js';
import { formatRelative, splitDate, today, weekday, MONTH_NAMES, WEEKDAY_NAMES } from '../dates.js';
import { getCategoriesSorted, getCategory, getCompletionsForItem, getData } from '../store.js';
import { analyzeItem } from '../schedule.js';
import {
  bindThemeButton, categoryLabel, emptyState, rhythmBar, statusDetail, statusText, themeButton,
} from '../ui.js';
import { openCompletionSheet } from './completion-sheet.js';
import { getSyncStatus } from '../sync.js';

const FILTER_KEY = 'todo-filter';

/** Gekozen categorie-filter: 'all', 'none' (zonder categorie) of een categorie-id. */
let filter = localStorage.getItem(FILTER_KEY) || 'all';

export function renderOverview(root) {
  // Aantal items per categorie ('none' = zonder categorie). Alleen categorieën
  // waar iets in zit krijgen een filterknop.
  const items = getData().items;
  const countFor = (value) => items.filter((item) => matchesCategory(item, value)).length;
  const categories = getCategoriesSorted().filter((category) => countFor(category.id) > 0);
  const withoutCategory = countFor('none');

  // Gekozen filter bestaat niet meer of is leeg geworden? Terug naar "Alles".
  if (filter !== 'all' && countFor(filter) === 0) filter = 'all';

  // Reken elk item door, gesorteerd op eerstvolgende datum.
  const allRows = getData().items
    .map((item) => ({ item, analysis: analyzeItem(item, getCompletionsForItem(item.id)) }))
    .sort((a, b) => (a.analysis.nextDue.localeCompare(b.analysis.nextDue)
      || a.item.title.localeCompare(b.item.title, 'nl')));

  // De lijsten volgen het filter; de kop bovenaan telt altijd alles.
  const rows = allRows.filter((row) => matchesFilter(row.item));
  const byStatus = (list, status) => list.filter((row) => row.analysis.status === status);

  root.innerHTML = html`
    <header class="hero">
      <div class="hero-bar">
        <span class="hero-date">${todayText()}</span>
        <div class="hero-actions">
          ${syncButton()}
          ${themeButton()}
          <a class="icon-button" href="#/categories" aria-label="Categorieën">${icons.tag}</a>
          <a class="icon-button primary" href="#/new" aria-label="Nieuw item">${icons.plus}</a>
        </div>
      </div>
      ${heroSummary(allRows)}
    </header>

    <main class="page">
      ${categories.length > 0 && html`
        <nav class="chips" aria-label="Filter op categorie">
          ${chip('all', 'Alles', items.length)}
          ${categories.map((category) => chip(category.id, category.name, countFor(category.id), category.color))}
          ${withoutCategory > 0 && chip('none', 'Zonder categorie', withoutCategory)}
        </nav>`}

      ${allRows.length > 0 && rows.length === 0 && emptyState('Geen items in deze categorie.')}

      ${section('Te laat', byStatus(rows, 'late'), 'late')}
      ${section('Vandaag', byStatus(rows, 'today'), 'today')}
      ${section('Binnenkort', byStatus(rows, 'upcoming'), 'upcoming')}
    </main>`;

  root.querySelectorAll('[data-filter]').forEach((button) => {
    button.addEventListener('click', () => {
      filter = button.dataset.filter;
      localStorage.setItem(FILTER_KEY, filter);
      renderOverview(root);
    });
  });

  root.querySelectorAll('[data-complete]').forEach((button) => {
    button.addEventListener('click', () => openCompletionSheet({ itemId: button.dataset.complete }));
  });

  bindThemeButton(root, () => renderOverview(root));
}

/** Knop naar het sync-scherm; een gekleurd puntje laat de status zien. */
function syncButton() {
  const { state } = getSyncStatus();
  const labels = {
    off: 'Synchroniseren instellen',
    offline: 'Offline: wijzigingen gaan later mee',
    syncing: 'Bezig met synchroniseren',
    ok: 'Gesynchroniseerd',
    error: 'Synchroniseren mislukt',
  };
  return html`
    <a class="icon-button sync-button sync-${state}" href="#/settings" aria-label="${labels[state]}" title="Instellingen">
      ${icons.cloud}<span class="sync-dot"></span>
    </a>`;
}

/** "Woensdag 16 dec" (maand kort, zodat het naast de knoppen past) */
function todayText() {
  const date = today();
  const { day, month } = splitDate(date);
  const name = WEEKDAY_NAMES[weekday(date)];
  return `${name.charAt(0).toUpperCase()}${name.slice(1)} ${day} ${MONTH_NAMES[month - 1].slice(0, 3)}`;
}

/** De grote kop: hoe staat het ervoor? */
function heroSummary(rows) {
  if (rows.length === 0) {
    return html`
      <h1 class="hero-title">Wat komt er steeds terug?</h1>
      <p class="hero-sub">Maak je eerste item aan, bijvoorbeeld planten water geven of de verwarming ontluchten.</p>
      <a class="button primary" href="#/new">${icons.plus} Nieuw item</a>`;
  }

  const late = rows.filter((row) => row.analysis.status === 'late').length;
  const dueToday = rows.filter((row) => row.analysis.status === 'today').length;

  if (late === 0 && dueToday === 0) {
    const next = rows[0];
    return html`
      <h1 class="hero-title">Alles bij</h1>
      <p class="hero-sub">Volgende: ${next.item.title}, ${formatRelative(next.analysis.nextDue)}.</p>`;
  }

  return html`
    <h1 class="hero-title">
      ${late > 0 && html`<span class="hero-late">${late} te laat</span>`}
      ${late > 0 && dueToday > 0 && ' en '}
      ${dueToday > 0 && html`<span class="hero-today">${dueToday} voor vandaag</span>`}
    </h1>`;
}

function matchesFilter(item) {
  return filter === 'all' || matchesCategory(item, filter);
}

/** Hoort het item bij deze categorie? `value` is een categorie-id of 'none'. */
function matchesCategory(item, value) {
  return value === 'none' ? !item.categoryId : item.categoryId === value;
}

/** Filterknop met een klein getal voor het aantal items. */
function chip(value, label, count, color) {
  return html`
    <button class="chip ${filter === value ? 'selected' : ''}" data-filter="${value}" aria-pressed="${filter === value}">
      ${color && html`<span class="dot" style="background:${color}"></span>`}${label}<span class="chip-count">${count}</span>
    </button>`;
}

function section(title, rows, kind) {
  if (rows.length === 0) return null;
  return html`
    <section class="section section-${kind}">
      <h2>${title}<span class="count">${rows.length}</span></h2>
      <ul class="list">${rows.map(itemRow)}</ul>
    </section>`;
}

function itemRow({ item, analysis }) {
  const detail = statusDetail(analysis);
  return html`
    <li class="row status-${analysis.status}">
      <a class="row-main" href="#/item/${item.id}">
        <span class="row-title">${item.title}</span>
        <span class="row-meta">
          <span class="row-status">${statusText(analysis)}</span>
          ${detail && html`<span>${detail}</span>`}
          ${categoryLabel(getCategory(item.categoryId))}
        </span>
        ${rhythmBar(analysis)}
      </a>
      <button class="check-button" data-complete="${item.id}" aria-label="${item.title} afvinken">
        ${icons.check}
      </button>
    </li>`;
}
