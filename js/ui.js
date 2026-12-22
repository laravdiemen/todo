/**
 * ui.js — Kleine bouwstenen die op meerdere schermen terugkomen.
 */
import { html } from './html.js';
import { icons } from './icons.js';
import { formatDuration, formatRelative, formatShort } from './dates.js';

/**
 * De balk bovenaan een scherm.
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

/** Gekleurd bolletje voor een categorie (grijs als er geen categorie is). */
export function categoryDot(category) {
  const color = category ? category.color : 'var(--muted)';
  return html`<span class="dot" style="background:${color}"></span>`;
}

/**
 * Korte statustekst voor een item, bijvoorbeeld
 * "5 dagen te laat", "Vandaag" of "over 2 weken · za 27 dec".
 * @param {ReturnType<import('./schedule.js').analyzeItem>} analysis
 */
export function statusText(analysis) {
  if (analysis.status === 'late') {
    const missed = analysis.missedCount > 1 ? ` · ${analysis.missedCount}× gemist` : '';
    return `${formatDuration(analysis.daysUntil)} te laat${missed}`;
  }
  if (analysis.status === 'today') return 'Vandaag';
  return `${formatRelative(analysis.nextDue)} · ${formatShort(analysis.nextDue)}`;
}

/** Een lege toestand met een vriendelijke tekst. */
export function emptyState(text, action) {
  return html`<div class="empty"><p>${text}</p>${action}</div>`;
}
