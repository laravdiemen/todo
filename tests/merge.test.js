/**
 * Tests voor het samenvoegen van data van twee apparaten.
 * Draaien met:  node --test
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { mergeData, sameData, toJson } from '../js/merge.js';

const T1 = '2026-12-16T10:00:00.000Z';
const T2 = '2026-12-16T11:00:00.000Z';
const T3 = '2026-12-16T12:00:00.000Z';

const empty = () => ({ categories: [], items: [], completions: [], deleted: {} });
const item = (id, title, updatedAt, extra = {}) => ({ id, title, updatedAt, categoryId: null, ...extra });

test('nieuwe records van beide kanten blijven bestaan', () => {
  const iphone = { ...empty(), items: [item('a', 'Planten', T1)] };
  const ipad = { ...empty(), items: [item('b', 'Bedden', T1)] };
  const merged = mergeData(iphone, ipad);
  assert.deepEqual(merged.items.map((i) => i.id).sort(), ['a', 'b']);
});

test('bij een wijziging aan beide kanten wint de nieuwste', () => {
  const iphone = { ...empty(), items: [item('a', 'Planten water geven', T2)] };
  const ipad = { ...empty(), items: [item('a', 'Planten', T1)] };
  assert.equal(mergeData(iphone, ipad).items[0].title, 'Planten water geven');
  assert.equal(mergeData(ipad, iphone).items[0].title, 'Planten water geven');
});

test('verwijderen op het ene apparaat wordt overgenomen', () => {
  const iphone = { ...empty(), items: [], deleted: { a: T2 } };
  const ipad = { ...empty(), items: [item('a', 'Planten', T1)] };
  const merged = mergeData(ipad, iphone);
  assert.equal(merged.items.length, 0);
  assert.equal(merged.deleted.a, T2);
});

test('een wijziging na het verwijderen houdt het record in leven', () => {
  const iphone = { ...empty(), deleted: { a: T2 } };
  const ipad = { ...empty(), items: [item('a', 'Planten', T3)] };
  assert.equal(mergeData(iphone, ipad).items.length, 1);
});

test('afvinkingen van een verwijderd item verdwijnen', () => {
  const iphone = { ...empty(), deleted: { a: T2 } };
  const ipad = {
    ...empty(),
    items: [item('a', 'Planten', T1)],
    completions: [{ id: 'c1', itemId: 'a', date: '2026-12-16', updatedAt: T3 }],
  };
  const merged = mergeData(iphone, ipad);
  assert.equal(merged.items.length, 0);
  assert.equal(merged.completions.length, 0);
});

test('items van een verwijderde categorie worden "zonder categorie"', () => {
  const iphone = { ...empty(), deleted: { cat: T2 } };
  const ipad = {
    ...empty(),
    categories: [{ id: 'cat', name: 'Tuin', updatedAt: T1 }],
    items: [item('a', 'Planten', T1, { categoryId: 'cat' })],
  };
  const merged = mergeData(iphone, ipad);
  assert.equal(merged.categories.length, 0);
  assert.equal(merged.items[0].categoryId, null);
});

test('afvinkingen op twee apparaten komen allebei in de geschiedenis', () => {
  const base = { ...empty(), items: [item('a', 'Planten', T1)] };
  const iphone = { ...base, completions: [{ id: 'c1', itemId: 'a', date: '2026-12-10', updatedAt: T2 }] };
  const ipad = { ...base, completions: [{ id: 'c2', itemId: 'a', date: '2026-12-16', updatedAt: T3 }] };
  assert.equal(mergeData(iphone, ipad).completions.length, 2);
});

test('volgorde maakt niet uit voor sameData, en toJson is stabiel', () => {
  const a = { ...empty(), items: [item('a', 'A', T1), item('b', 'B', T1)] };
  const b = { ...empty(), items: [item('b', 'B', T1), item('a', 'A', T1)] };
  assert.ok(sameData(a, b));
  assert.equal(toJson(a), toJson(b));
});
