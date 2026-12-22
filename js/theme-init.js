/*
 * theme-init.js — Zet licht of donker al vóórdat de pagina getekend wordt,
 * zodat het scherm niet eerst wit flitst. (Het wisselen zelf staat in js/theme.js.)
 *
 * Dit is een apart bestand en geen stukje code in index.html, omdat de
 * Content Security Policy in index.html code in de HTML zelf blokkeert.
 */
try {
  document.documentElement.dataset.theme = localStorage.getItem('todo-theme')
    || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
} catch (e) { /* geen opslag beschikbaar: standaard licht */ }
