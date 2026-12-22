/**
 * store.js — Hier staat al je data, en alleen via dit bestand wordt die gewijzigd.
 *
 * De data is één object (zie `emptyData`) dat als JSON in de opslag van de
 * browser (localStorage) wordt bewaard. In fase 2 wordt hetzelfde JSON-object
 * gesynchroniseerd met de repo `todo-data` op GitHub.
 *
 * Elk record heeft een `id` en een `updatedAt` (tijdstip van laatste wijziging).
 * Dat laatste is nodig om straks wijzigingen van iPhone en iPad samen te voegen.
 *
 * Wat je verwijdert, komt met het tijdstip in `deleted` te staan. Zo weet je
 * andere apparaat bij het synchroniseren dat het weg moet (zie js/merge.js).
 *
 * Schermen lezen met `getData()` en de get-functies, en wijzigen met de
 * functies hieronder (addItem, updateItem, ...). Na elke wijziging wordt de
 * data opgeslagen en krijgt iedereen die zich met `subscribe` heeft aangemeld
 * een seintje, zodat het scherm opnieuw getekend wordt (en js/sync.js weet
 * dat er iets naar GitHub moet).
 */

const STORAGE_KEY = 'todo-data';

/** Zo ziet de data eruit als er nog niets is. */
function emptyData() {
  return {
    version: 1,
    categories: [], // { id, name, color, updatedAt }
    items: [],      // { id, title, categoryId, schedule, startDate, createdAt, updatedAt }
    completions: [], // { id, itemId, date, note, createdAt, updatedAt }
    deleted: {},     // { [id]: tijdstip van verwijderen } — zodat een verwijdering ook op je andere apparaat doorkomt
  };
}

let data = load();
const listeners = new Set();

/* ------------------------------------------------------------------ */
/* Lezen                                                              */
/* ------------------------------------------------------------------ */

export function getData() {
  return data;
}

export function getItem(id) {
  return data.items.find((item) => item.id === id) || null;
}

export function getCategory(id) {
  return data.categories.find((category) => category.id === id) || null;
}

export function getCompletion(id) {
  return data.completions.find((completion) => completion.id === id) || null;
}

/** Alle afvinkingen van één item. */
export function getCompletionsForItem(itemId) {
  return data.completions.filter((completion) => completion.itemId === itemId);
}

/** Categorieën op alfabet. */
export function getCategoriesSorted() {
  return [...data.categories].sort((a, b) => a.name.localeCompare(b.name, 'nl'));
}

/* ------------------------------------------------------------------ */
/* Items                                                              */
/* ------------------------------------------------------------------ */

/** @param {{ title, categoryId, schedule, startDate }} fields */
export function addItem(fields) {
  const now = timestamp();
  const item = { id: newId(), ...fields, createdAt: now, updatedAt: now };
  data.items.push(item);
  save();
  return item;
}

export function updateItem(id, fields) {
  updateRecord(data.items, id, fields);
  save();
}

/** Verwijdert het item én de geschiedenis ervan. */
export function deleteItem(id) {
  data.items = data.items.filter((item) => item.id !== id);
  markDeleted(id);
  for (const completion of getCompletionsForItem(id)) markDeleted(completion.id);
  data.completions = data.completions.filter((completion) => completion.itemId !== id);
  save();
}

/* ------------------------------------------------------------------ */
/* Afvinkingen                                                        */
/* ------------------------------------------------------------------ */

/** Vink een item af op een datum, met een optionele notitie. */
export function addCompletion(itemId, date, note = '') {
  const now = timestamp();
  const completion = { id: newId(), itemId, date, note: note.trim(), createdAt: now, updatedAt: now };
  data.completions.push(completion);
  save();
  return completion;
}

export function updateCompletion(id, fields) {
  updateRecord(data.completions, id, { ...fields, note: (fields.note || '').trim() });
  save();
}

export function deleteCompletion(id) {
  data.completions = data.completions.filter((completion) => completion.id !== id);
  markDeleted(id);
  save();
}

/* ------------------------------------------------------------------ */
/* Categorieën                                                        */
/* ------------------------------------------------------------------ */

export function addCategory(name, color) {
  const category = { id: newId(), name: name.trim(), color, updatedAt: timestamp() };
  data.categories.push(category);
  save();
  return category;
}

export function updateCategory(id, fields) {
  updateRecord(data.categories, id, fields);
  save();
}

/** Verwijdert de categorie; items die erbij hoorden krijgen geen categorie. */
export function deleteCategory(id) {
  data.categories = data.categories.filter((category) => category.id !== id);
  markDeleted(id);
  for (const item of data.items) {
    if (item.categoryId === id) {
      item.categoryId = null;
      item.updatedAt = timestamp();
    }
  }
  save();
}

/* ------------------------------------------------------------------ */
/* Wijzigingen volgen                                                 */
/* ------------------------------------------------------------------ */

/**
 * Laat `listener(data, source)` aanroepen na elke wijziging. `source` is
 * 'local' (je deed zelf iets) of 'sync' (nieuwe data van GitHub).
 * Geeft een afmeld-functie terug.
 */
export function subscribe(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Vervang alle data in één keer (na het samenvoegen met GitHub). */
export function replaceData(newData) {
  data = { ...emptyData(), ...newData };
  save('sync');
}

/* ------------------------------------------------------------------ */
/* Intern                                                             */
/* ------------------------------------------------------------------ */

function load() {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    return stored ? { ...emptyData(), ...JSON.parse(stored) } : emptyData();
  } catch (error) {
    console.error('Kon data niet laden', error);
    return emptyData();
  }
}

function save(source = 'local') {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch (error) {
    console.error('Kon data niet opslaan', error);
  }
  listeners.forEach((listener) => listener(data, source));
}

function markDeleted(id) {
  data.deleted[id] = timestamp();
}

function updateRecord(list, id, fields) {
  const record = list.find((entry) => entry.id === id);
  if (!record) throw new Error(`Niet gevonden: ${id}`);
  Object.assign(record, fields, { updatedAt: timestamp() });
}

function timestamp() {
  return new Date().toISOString();
}

function newId() {
  if (globalThis.crypto?.randomUUID) return crypto.randomUUID();
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}
