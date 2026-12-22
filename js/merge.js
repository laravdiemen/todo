/**
 * merge.js — Twee versies van de data samenvoegen (bijvoorbeeld van je iPhone
 * en van je iPad).
 *
 * Regels:
 * - Elk record (categorie, item, afvinking) wordt herkend aan zijn `id`.
 * - Staat een record in beide versies, dan wint de versie met de nieuwste `updatedAt`.
 * - Staat een record maar in één versie, dan blijft het bestaan...
 * - ...behalve als het in `deleted` staat: daar staat per verwijderd id het
 *   tijdstip van verwijderen. Een record dat ná het verwijderen nog gewijzigd
 *   is, blijft bestaan; anders verdwijnt het.
 * - Afvinkingen van een item dat niet meer bestaat, verdwijnen ook.
 *
 * Dit bestand rekent alleen; het weet niets van GitHub of opslag.
 */

const COLLECTIONS = ['categories', 'items', 'completions'];

export function mergeData(local, remote) {
  const deleted = mergeDeleted(local.deleted || {}, remote.deleted || {});
  const result = { version: 1, deleted };

  for (const name of COLLECTIONS) {
    result[name] = mergeCollection(local[name] || [], remote[name] || [], deleted);
  }

  // Afvinkingen van verdwenen items opruimen.
  const itemIds = new Set(result.items.map((item) => item.id));
  result.completions = result.completions.filter((completion) => itemIds.has(completion.itemId));

  // Items die naar een verdwenen categorie wijzen: zonder categorie.
  const categoryIds = new Set(result.categories.map((category) => category.id));
  result.items = result.items.map((item) => (item.categoryId && !categoryIds.has(item.categoryId)
    ? { ...item, categoryId: null }
    : item));

  return result;
}

function mergeCollection(localList, remoteList, deleted) {
  const byId = new Map();
  for (const record of [...remoteList, ...localList]) {
    const existing = byId.get(record.id);
    if (!existing || isNewer(record, existing)) byId.set(record.id, record);
  }
  return [...byId.values()].filter((record) => {
    const deletedAt = deleted[record.id];
    return !deletedAt || (record.updatedAt || '') > deletedAt;
  });
}

function mergeDeleted(a, b) {
  const result = { ...a };
  for (const [id, deletedAt] of Object.entries(b)) {
    if (!result[id] || deletedAt > result[id]) result[id] = deletedAt;
  }
  return result;
}

function isNewer(a, b) {
  return (a.updatedAt || '') > (b.updatedAt || '');
}

/**
 * Zijn twee versies inhoudelijk gelijk? (Volgorde van records maakt niet uit.)
 * Gebruikt om te bepalen of er iets naar GitHub geschreven moet worden.
 */
export function sameData(a, b) {
  return canonical(a) === canonical(b);
}

/** De data als nette, gesorteerde JSON-tekst: zo komt hij ook in data.json. */
export function toJson(data) {
  return `${JSON.stringify(sortData(data), null, 2)}\n`;
}

function canonical(data) {
  return JSON.stringify(sortData(data));
}

function sortData(data) {
  const byId = (a, b) => (a.id < b.id ? -1 : 1);
  const deleted = Object.fromEntries(Object.entries(data.deleted || {}).sort());
  return {
    version: data.version || 1,
    categories: [...(data.categories || [])].sort(byId),
    items: [...(data.items || [])].sort(byId),
    completions: [...(data.completions || [])].sort(byId),
    deleted,
  };
}
