/**
 * theme.js — Licht of donker.
 *
 * Zolang je zelf niets kiest, volgt de app de instelling van je apparaat.
 * Tik je op de zon/maan-knop, dan wordt je keuze onthouden.
 * De gekozen modus staat als data-theme="light" of "dark" op <html>;
 * css/style.css kiest daarmee de kleuren.
 *
 * (In index.html staat een klein stukje code dat het thema al zet vóórdat de
 * pagina getekend wordt, zodat het scherm niet eerst wit flitst.)
 */

const THEME_KEY = 'todo-theme';
const systemDark = window.matchMedia('(prefers-color-scheme: dark)');

/** Het thema dat nu getoond wordt: 'light' of 'dark'. */
export function currentTheme() {
  return localStorage.getItem(THEME_KEY) || (systemDark.matches ? 'dark' : 'light');
}

/** Wissel tussen licht en donker en onthoud de keuze. */
export function toggleTheme() {
  const next = currentTheme() === 'dark' ? 'light' : 'dark';
  localStorage.setItem(THEME_KEY, next);
  applyTheme();
}

/** Zet het huidige thema op de pagina. */
export function applyTheme() {
  const theme = currentTheme();
  document.documentElement.dataset.theme = theme;
  // Kleur van de statusbalk van iOS laten meekleuren.
  const background = getComputedStyle(document.documentElement).getPropertyValue('--bg').trim();
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', background);
}

// Verandert het apparaat van modus en heb je zelf niets gekozen? Dan volgen we mee.
systemDark.addEventListener('change', applyTheme);
