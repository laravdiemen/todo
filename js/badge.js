/**
 * badge.js — Het getal op het app-icoon (zoals het rode bolletje bij Mail).
 *
 * Toont hoeveel items vandaag aan de beurt of te laat zijn.
 *
 * Werkt op iPhone/iPad (iOS 16.4+) alleen als de app op het beginscherm staat
 * én meldingen heeft mogen sturen. Dat toestemmen gebeurt in fase 4.
 * In andere browsers doet dit niets.
 */
import { getCompletionsForItem, getData } from './store.js';
import { analyzeItem } from './schedule.js';

/** Aantal items dat vandaag moet of te laat is. */
export function countDueItems() {
  return getData().items.filter((item) => {
    const { status } = analyzeItem(item, getCompletionsForItem(item.id));
    return status === 'late' || status === 'today';
  }).length;
}

export function updateBadge() {
  if (!('setAppBadge' in navigator)) return;
  const count = countDueItems();
  const result = count > 0 ? navigator.setAppBadge(count) : navigator.clearAppBadge();
  // Mag (nog) niet, bijvoorbeeld zonder toestemming voor meldingen: geen probleem.
  result?.catch?.(() => {});
}
