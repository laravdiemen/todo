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
 *
 * Een nieuw scherm toevoegen? Maak een bestand in js/views/ en zet een regel in ROUTES.
 */
import { subscribe } from './store.js';
import { applyTheme } from './theme.js';
import { renderOverview } from './views/overview.js';
import { renderItemDetail } from './views/item-detail.js';
import { renderItemForm } from './views/item-form.js';
import { renderCategories } from './views/categories.js';

const ROUTES = [
  { pattern: /^#\/new$/, render: (root) => renderItemForm(root) },
  { pattern: /^#\/item\/([^/]+)\/edit$/, render: (root, [id]) => renderItemForm(root, { id }) },
  { pattern: /^#\/item\/([^/]+)$/, render: (root, [id]) => renderItemDetail(root, { id }) },
  { pattern: /^#\/categories$/, render: (root) => renderCategories(root) },
  { pattern: /.*/, render: (root) => renderOverview(root) }, // alles anders: overzicht
];

const root = document.getElementById('app');
let lastHash = null;

function render() {
  const hash = location.hash || '#/';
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

window.addEventListener('hashchange', render);

// Data gewijzigd → huidig scherm opnieuw tekenen. Behalve in een formulier,
// want dan zou wat je aan het typen bent verdwijnen.
subscribe(() => {
  const hash = location.hash;
  const isForm = hash === '#/new' || hash.endsWith('/edit');
  if (!isForm) applyTheme();
render();
});

// Nieuwe dag (app stond bijvoorbeeld 's nachts open) → opnieuw tekenen,
// zodat "vandaag" en "te laat" weer kloppen.
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') applyTheme();
render();
});

applyTheme();
render();
