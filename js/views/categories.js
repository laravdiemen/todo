/**
 * Categorieën — aanmaken, hernoemen, kleur kiezen en verwijderen.
 */
import { html } from '../html.js';
import { icons } from '../icons.js';
import { addCategory, deleteCategory, getCategoriesSorted, getData, updateCategory } from '../store.js';
import { emptyState, topBar } from '../ui.js';

/** Kleuren die een nieuwe categorie om de beurt krijgt (je kunt ze altijd aanpassen). */
const PALETTE = ['#4a90d9', '#e0823d', '#47a86b', '#c8524f', '#8b6fd1', '#d4a72c', '#3fa7a3', '#d0679b'];

export function renderCategories(root) {
  const categories = getCategoriesSorted();
  const nextColor = PALETTE[getData().categories.length % PALETTE.length];

  root.innerHTML = html`
    ${topBar({ title: 'Categorieën', back: '#/' })}
    <main class="page">
      ${categories.length === 0
        ? emptyState('Nog geen categorieën.')
        : html`<ul class="list">${categories.map(categoryRow)}</ul>`}

      <form class="card add-category">
        <h2>Nieuwe categorie</h2>
        <div class="field-row">
          ${colorPicker(nextColor, 'Kleur')}
          <input type="text" name="name" placeholder="Bijvoorbeeld: Huishouden" required autocomplete="off">
          <button type="submit" class="button primary">${icons.plus} Toevoegen</button>
        </div>
      </form>
    </main>`;

  // Kleurrondjes meteen meekleuren terwijl je een kleur kiest
  root.querySelectorAll('.color-picker input').forEach((input) => {
    input.addEventListener('input', () => { input.parentElement.style.background = input.value; });
  });

  // Nieuwe categorie
  const addForm = root.querySelector('.add-category');
  addForm.addEventListener('submit', (event) => {
    event.preventDefault();
    const name = addForm.elements.name.value.trim();
    if (!name) return;
    addCategory(name, addForm.elements.color.value);
  });

  // Bestaande categorieën: opslaan zodra je een veld verlaat of een kleur kiest
  root.querySelectorAll('[data-category]').forEach((row) => {
    const id = row.dataset.category;
    const nameInput = row.querySelector('[name="name"]');
    const colorInput = row.querySelector('[name="color"]');

    nameInput.addEventListener('change', () => {
      const name = nameInput.value.trim();
      if (name) updateCategory(id, { name });
    });
    colorInput.addEventListener('change', () => updateCategory(id, { color: colorInput.value }));

    row.querySelector('[data-action="delete"]').addEventListener('click', () => {
      const count = Number(row.dataset.count);
      const message = count > 0
        ? `Categorie "${nameInput.value}" verwijderen? De ${count} item(s) erin blijven bestaan, maar zonder categorie.`
        : `Categorie "${nameInput.value}" verwijderen?`;
      if (confirm(message)) deleteCategory(id);
    });
  });
}

function categoryRow(category) {
  const count = getData().items.filter((item) => item.categoryId === category.id).length;
  return html`
    <li class="row category-row" data-category="${category.id}" data-count="${count}">
      ${colorPicker(category.color, `Kleur van ${category.name}`)}
      <input type="text" name="name" value="${category.name}" aria-label="Naam">
      <span class="count">${count}</span>
      <button class="icon-button danger" data-action="delete" aria-label="${category.name} verwijderen">
        ${icons.trash}
      </button>
    </li>`;
}

/**
 * Een rond kleurvakje. De echte kleurkiezer van de browser ligt er
 * onzichtbaar overheen: tik je op het rondje, dan opent die. Zo ziet het
 * rondje er op iPhone, iPad en computer hetzelfde uit.
 */
function colorPicker(color, label) {
  return html`
    <label class="color-picker" style="background:${color}">
      <input type="color" name="color" value="${color}" aria-label="${label}">
    </label>`;
}
