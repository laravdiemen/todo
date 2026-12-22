/**
 * Tests voor de datum- en schemalogica.
 * Draaien met:  node --test
 * (Node.js 18 of nieuwer; er hoeft niets geïnstalleerd te worden.)
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { addMonths, formatDuration, formatRelative } from '../js/dates.js';
import {
  analyzeItem, describeSchedule, nthWeekdayOfMonth,
  occurrenceOnOrAfter, occurrenceOnOrBefore,
} from '../js/schedule.js';

const done = (date, note) => ({ id: date, date, note });

test('maanden optellen loopt niet over naar de volgende maand', () => {
  assert.equal(addMonths('2026-01-31', 1), '2026-02-28');
  assert.equal(addMonths('2028-01-31', 1), '2028-02-29'); // schrikkeljaar
  assert.equal(addMonths('2026-11-15', 3), '2027-02-15');
});

test('laatste en n-de weekdag van de maand', () => {
  assert.equal(nthWeekdayOfMonth(2026, 12, -1, 6), 26); // laatste zaterdag dec 2026
  assert.equal(nthWeekdayOfMonth(2027, 1, -1, 6), 30);
  assert.equal(nthWeekdayOfMonth(2026, 12, 1, 1), 7); // eerste maandag dec 2026
  assert.equal(nthWeekdayOfMonth(2026, 12, 2, 2), 8); // tweede dinsdag
});

test('na de laatste keer: volgende datum telt vanaf echte datum', () => {
  const item = { schedule: { type: 'interval', every: 2, unit: 'week' }, startDate: '2026-11-01' };
  const result = analyzeItem(item, [done('2026-12-10')], '2026-12-16');
  assert.equal(result.nextDue, '2026-12-24');
  assert.equal(result.status, 'upcoming');
  assert.equal(result.daysUntil, 8);
});

test('nieuw item zonder geschiedenis is vandaag aan de beurt', () => {
  const item = { schedule: { type: 'interval', every: 1, unit: 'month' }, startDate: '2026-12-16' };
  const result = analyzeItem(item, [], '2026-12-16');
  assert.equal(result.status, 'today');
  assert.equal(result.lastDone, null);
});

test('na de laatste keer: te laat afgevinkt toont aantal dagen te laat', () => {
  const item = { schedule: { type: 'interval', every: 1, unit: 'week' }, startDate: '2026-12-01' };
  const result = analyzeItem(item, [done('2026-12-01'), done('2026-12-13')], '2026-12-16');
  // 1 dec gedaan → 8 dec gepland → 13 dec gedaan = 5 dagen te laat
  assert.equal(result.history[0].dueDate, '2026-12-08');
  assert.equal(result.history[0].daysLate, 5);
  assert.equal(result.history[1].daysLate, 0);
  assert.equal(result.nextDue, '2026-12-20');
});

test('laatste zaterdag van de maand: eerste datum en volgende datum', () => {
  const schedule = { type: 'monthlyWeekday', every: 1, nth: -1, weekday: 6 };
  assert.equal(occurrenceOnOrAfter(schedule, '2026-12-16', '2026-12-16'), '2026-12-26');
  assert.equal(occurrenceOnOrAfter(schedule, '2026-12-16', '2026-12-27'), '2027-01-30');
  assert.equal(occurrenceOnOrBefore(schedule, '2026-12-16', '2027-01-29'), '2026-12-26');
  assert.equal(occurrenceOnOrBefore(schedule, '2026-12-16', '2026-12-20'), null);
});

test('vast schema: te laat afvinken houdt het schema vast', () => {
  const item = {
    schedule: { type: 'monthlyWeekday', every: 1, nth: -1, weekday: 6 },
    startDate: '2026-11-01',
  };
  // Gepland 28 november, gedaan op 3 december (5 dagen te laat).
  const result = analyzeItem(item, [done('2026-12-03')], '2026-12-16');
  assert.equal(result.history[0].dueDate, '2026-11-28');
  assert.equal(result.history[0].daysLate, 5);
  assert.equal(result.nextDue, '2026-12-26'); // niet opgeschoven
});

test('vast schema: een dag te vroeg afvinken telt voor de geplande datum', () => {
  const item = { schedule: { type: 'weekly', every: 1, weekday: 6 }, startDate: '2026-12-01' };
  const result = analyzeItem(item, [done('2026-12-04')], '2026-12-04'); // vrijdag
  assert.equal(result.history[0].dueDate, '2026-12-05');
  assert.equal(result.nextDue, '2026-12-12');
});

test('vast schema: gemiste keren stapelen niet op', () => {
  const item = { schedule: { type: 'weekly', every: 1, weekday: 6 }, startDate: '2026-11-01' };
  // Geplande zaterdagen: 7, 14, 21, 28 nov, 5, 12 dec... nooit gedaan.
  const late = analyzeItem(item, [], '2026-11-25');
  assert.equal(late.status, 'late');
  assert.equal(late.nextDue, '2026-11-07');
  assert.equal(late.missedCount, 3); // 7, 14 en 21 november

  // Eén keer afvinken op 25 nov maakt alles in één keer bij.
  const after = analyzeItem(item, [done('2026-11-25')], '2026-11-25');
  assert.equal(after.nextDue, '2026-11-28');
  assert.equal(after.history[0].daysLate, 18);
});

test('elke 3 maanden op de 15e, geteld vanaf de begindatum', () => {
  const schedule = { type: 'monthlyDate', every: 3, day: 15 };
  assert.equal(occurrenceOnOrAfter(schedule, '2026-12-16', '2026-12-16'), '2027-03-15');
  assert.equal(occurrenceOnOrAfter(schedule, '2026-12-01', '2026-12-01'), '2026-12-15');
});

test('laatste dag van de maand', () => {
  const schedule = { type: 'monthlyDate', every: 1, day: 'last' };
  assert.equal(occurrenceOnOrAfter(schedule, '2027-02-01', '2027-02-01'), '2027-02-28');
});

test('31e van de maand wordt in korte maanden de laatste dag', () => {
  const schedule = { type: 'monthlyDate', every: 1, day: 31 };
  assert.equal(occurrenceOnOrAfter(schedule, '2026-04-01', '2026-04-01'), '2026-04-30');
});

test('jaarlijks, ook 29 februari', () => {
  const schedule = { type: 'yearly', month: 2, day: 29 };
  assert.equal(occurrenceOnOrAfter(schedule, '2026-12-16', '2026-12-16'), '2027-02-28');
  assert.equal(occurrenceOnOrAfter(schedule, '2027-03-01', '2027-03-01'), '2028-02-29');
});

test('elke 2 weken op zaterdag', () => {
  const schedule = { type: 'weekly', every: 2, weekday: 6 };
  assert.equal(occurrenceOnOrAfter(schedule, '2026-12-16', '2026-12-16'), '2026-12-19');
  assert.equal(occurrenceOnOrAfter(schedule, '2026-12-16', '2026-12-20'), '2027-01-02');
});

test('omschrijvingen', () => {
  assert.equal(describeSchedule({ type: 'interval', every: 2, unit: 'week' }), 'Elke 2 weken na de laatste keer');
  assert.equal(describeSchedule({ type: 'monthlyWeekday', every: 1, nth: -1, weekday: 6 }), 'Elke maand op de laatste zaterdag');
  assert.equal(describeSchedule({ type: 'yearly', month: 3, day: 1 }), 'Elk jaar op 1 maart');
  assert.equal(describeSchedule({ type: 'weekly', every: 1, weekday: 1 }), 'Elke maandag');
});

test('relatieve tekst', () => {
  assert.equal(formatRelative('2026-12-17', '2026-12-16'), 'morgen');
  assert.equal(formatRelative('2026-12-21', '2026-12-16'), 'over 5 dagen');
  assert.equal(formatRelative('2026-12-30', '2026-12-16'), 'over 2 weken');
  assert.equal(formatRelative('2027-03-16', '2026-12-16'), 'over 3 maanden');
  assert.equal(formatDuration(-5), '5 dagen');
});
