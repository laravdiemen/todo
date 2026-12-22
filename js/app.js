/**
 * app.js — Startpunt van de app.
 *
 * Bepaalt welk scherm getoond wordt op basis van het adres na het #-teken
 * ("hash"), en tekent het scherm opnieuw als de data verandert.
 *
 *   #/                 overzicht
 *   #/new              nieuw item
 *   #/item/<id>        item met geschiedenis
 *   #/item/<id>/edit   item bewerken
 *   #/categories       categorieën beheren
 *   #/settings         synchroniseren met GitHub
 *
 * Een nieuw scherm toevoegen? Maak een bestand in js/views/ en zet een regel in ROUTES.
 */
import { subscribe } from './store.js';
import { applyTheme } from './theme.js';
import { onSyncStatus, startAutoSync } from './sync.js';
import { updateBadge } from './badge.js';
import { renderOverview } from './views/overview.js';
import { renderItemDetail } from './views/item-detail.js';
import { renderItemForm } from './views/item-form.js';
import { renderCategories } from './views/categories.js';
import { renderSettings } from './views/settings.js';

const ROUTES = [
  { pattern: /^#\/new$/, render: (root) => renderItemForm(root) },
  { pattern: /^#\/item\/([^/]+)\/edit$/, render: (root, [id]) => renderItemForm(root, { id }) },
  { pattern: /^#\/item\/([^/]+)$/, render: (root, [id]) => renderItemDetail(root, { id }) },
  { pattern: /^#\/categories$/, render: (root) => renderCategories(root) },
  { pattern: /^#\/settings$/, render: (root) => renderSettings(root) },
  { pattern: /.*/, render: (root) => renderOverview(root) }, // alles anders: overzicht
];

const root = document.getElementById('app');
let lastHash = null;

function currentHash() {
  return location.hash || '#/';
}

function render() {
  const hash = currentHash();
  for (const route of ROUTES) {
    const match = hash.match(route.pattern);
    if (match) {
      route.render(root, match.slice(1));
      break;
    }
  }
  // Naar boven scrollen bij een ander scherm, niet bij een update van hetzelfde scherm.
  if (hash !== lastHash) window.scrollTo(0, 0);
  lastHash = hash;
}

// Data gewijzigd of terug in de app: badge op het app-icoon bijwerken.
subscribe(updateBadge);
document.addEventListener('visibilitychange', updateBadge);

/** Schermen met invulvelden: niet zomaar opnieuw tekenen, anders verdwijnt wat je typt. */
function isFormScreen() {
  const hash = currentHash();
  return hash === '#/new' || hash.endsWith('/edit') || hash === '#/settings';
}

window.addEventListener('hashchange', render);

// Data gewijzigd (door jou of door een synchronisatie) → scherm opnieuw tekenen.
subscribe(() => {
  if (!isFormScreen()) render();
});

// Sync-status veranderd → het wolkje op het overzicht bijwerken.
onSyncStatus(() => {
  if (currentHash() === '#/') render();
});

// Terug in de app (misschien is het intussen een nieuwe dag) → opnieuw tekenen,
// zodat "vandaag" en "te laat" weer kloppen.
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && !isFormScreen()) render();
});

// Service worker aanmelden, zodat de app ook offline opent (zie sw.js).
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js').catch((error) => console.error('Service worker', error));
}

// Vraag de browser de data niet zomaar op te ruimen als er weinig ruimte is.
navigator.storage?.persist?.();

applyTheme();
render();
updateBadge();
startAutoSync();
