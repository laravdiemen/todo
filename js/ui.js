/**
 * ui.js — Kleine bouwstenen die op meerdere schermen terugkomen.
 */
import { html } from './html.js';
import { icons } from './icons.js';
import { formatDuration, formatRelative, formatShort } from './dates.js';
import { cycleProgress } from './schedule.js';
import { currentTheme, toggleTheme } from './theme.js';

/**
 * De balk bovenaan een scherm (voor alle schermen behalve het overzicht).
 * @param {{ title: string, back?: string, actions?: any }} options
 *   back:    link voor de terug-knop (bijv. '#/'), of weglaten
 *   actions: knoppen rechts (html`...`)
 */
export function topBar({ title, back, actions }) {
  return html`
    <header class="top-bar">
      <div class="top-bar-side">
        ${back && html`<a class="icon-button" href="${back}" aria-label="Terug">${icons.back}</a>`}
      </div>
      <h1>${title}</h1>
      <div class="top-bar-side top-bar-actions">${actions}</div>
    </header>`;
}

/** Knop om te wisselen tussen licht en donker. Koppel hem met `bindThemeButton`. */
export function themeButton() {
  const dark = currentTheme() === 'dark';
  return html`
    <button class="icon-button" data-action="theme" aria-label="${dark ? 'Lichte modus' : 'Donkere modus'}">
      ${dark ? icons.sun : icons.moon}
    </button>`;
}

/** Laat de themaknop in `root` werken; `rerender` tekent daarna het scherm opnieuw. */
export function bindThemeButton(root, rerender) {
  root.querySelector('[data-action="theme"]')?.addEventListener('click', () => {
    toggleTheme();
    rerender();
  });
}

/** Categorie als klein label met gekleurd bolletje. */
export function categoryLabel(category) {
  if (!category) return null;
  return html`<span class="category-label"><span class="dot" style="background:${category.color}"></span>${category.name}</span>`;
}

/**
 * Korte statustekst voor een item: "5 dagen te laat", "Vandaag" of "Over 2 weken".
 * @param {ReturnType<import('./schedule.js').analyzeItem>} analysis
 */
export function statusText(analysis) {
  if (analysis.status === 'late') return `${formatDuration(analysis.daysUntil)} te laat`;
  if (analysis.status === 'today') return 'Vandaag';
  const relative = formatRelative(analysis.nextDue);
  return relative.charAt(0).toUpperCase() + relative.slice(1);
}

/** Extra regel bij de status: de datum, of hoe vaak het al gemist is. */
export function statusDetail(analysis) {
  if (analysis.status === 'late' && analysis.missedCount > 1) return `${analysis.missedCount} keer gemist`;
  if (analysis.status === 'upcoming') return formatShort(analysis.nextDue);
  return null;
}

/**
 * De ritmebalk: loopt vol van de vorige keer tot de volgende keer.
 * Te laat = helemaal vol, in de "te laat"-kleur.
 */
export function rhythmBar(analysis, { large = false } = {}) {
  const percent = Math.round(cycleProgress(analysis) * 100);
  return html`
    <div class="rhythm ${large ? 'rhythm-large' : ''} status-${analysis.status}" role="presentation">
      <div class="rhythm-fill" style="width:${percent}%"></div>
    </div>`;
}

/** Een lege toestand met een vriendelijke tekst. */
export function emptyState(text, action) {
  return html`<div class="empty"><p>${text}</p>${action}</div>`;
}
