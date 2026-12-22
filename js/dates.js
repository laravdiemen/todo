/**
 * dates.js — Hulpfuncties voor datums.
 *
 * In de hele app is een datum een tekst in de vorm "JJJJ-MM-DD", bijvoorbeeld
 * "2026-12-16". Tijden en tijdzones spelen geen rol: een taak hoort bij een dag.
 *
 * Intern rekenen we met UTC-datums, zodat zomer- en wintertijd nooit een dag
 * kunnen laten verspringen.
 */

const MS_PER_DAY = 24 * 60 * 60 * 1000;

export const WEEKDAY_NAMES = ['zondag', 'maandag', 'dinsdag', 'woensdag', 'donderdag', 'vrijdag', 'zaterdag'];
export const WEEKDAY_SHORT = ['zo', 'ma', 'di', 'wo', 'do', 'vr', 'za'];
export const MONTH_NAMES = [
  'januari', 'februari', 'maart', 'april', 'mei', 'juni',
  'juli', 'augustus', 'september', 'oktober', 'november', 'december',
];

/** Zet "2026-12-16" om naar een Date (middernacht UTC). */
export function parseDate(dateString) {
  const [year, month, day] = dateString.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day));
}

/** Zet een Date (UTC) om naar "2026-12-16". */
export function toDateString(date) {
  return date.toISOString().slice(0, 10);
}

/** Maak een datum-tekst van jaar, maand (1-12) en dag. */
export function makeDate(year, month, day) {
  return toDateString(new Date(Date.UTC(year, month - 1, day)));
}

/** De datum van vandaag, volgens de klok van het apparaat. */
export function today() {
  const now = new Date();
  return makeDate(now.getFullYear(), now.getMonth() + 1, now.getDate());
}

/** Tel een aantal dagen op bij een datum (mag ook negatief zijn). */
export function addDays(dateString, days) {
  return toDateString(new Date(parseDate(dateString).getTime() + days * MS_PER_DAY));
}

/** Aantal dagen in een maand (maand 1-12). */
export function daysInMonth(year, month) {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

/**
 * Tel een aantal maanden op bij een datum.
 * Bestaat de dag niet in de nieuwe maand, dan wordt het de laatste dag:
 * 31 januari + 1 maand = 28 (of 29) februari.
 */
export function addMonths(dateString, months) {
  const { year, month, day } = splitDate(dateString);
  const monthIndex = year * 12 + (month - 1) + months;
  const newYear = Math.floor(monthIndex / 12);
  const newMonth = (monthIndex % 12) + 1;
  const newDay = Math.min(day, daysInMonth(newYear, newMonth));
  return makeDate(newYear, newMonth, newDay);
}

/** Tel een aantal dagen, weken, maanden of jaren op bij een datum. */
export function addInterval(dateString, every, unit) {
  switch (unit) {
    case 'day': return addDays(dateString, every);
    case 'week': return addDays(dateString, every * 7);
    case 'month': return addMonths(dateString, every);
    case 'year': return addMonths(dateString, every * 12);
    default: throw new Error(`Onbekende eenheid: ${unit}`);
  }
}

/** Aantal dagen van datum `from` tot datum `to` (negatief als `to` eerder is). */
export function daysBetween(from, to) {
  return Math.round((parseDate(to) - parseDate(from)) / MS_PER_DAY);
}

/** Dag van de week: 0 = zondag, 1 = maandag, ... 6 = zaterdag. */
export function weekday(dateString) {
  return parseDate(dateString).getUTCDay();
}

/** Splits "2026-12-16" in { year: 2026, month: 12, day: 16 }. */
export function splitDate(dateString) {
  const [year, month, day] = dateString.split('-').map(Number);
  return { year, month, day };
}

/** Maandnummer dat doortelt over jaren heen (handig om maanden te vergelijken). */
export function monthIndex(dateString) {
  const { year, month } = splitDate(dateString);
  return year * 12 + (month - 1);
}

/** De vroegste of laatste van twee datums. */
export function minDate(a, b) { return a <= b ? a : b; }
export function maxDate(a, b) { return a >= b ? a : b; }

/* ------------------------------------------------------------------ */
/* Tekst voor op het scherm                                           */
/* ------------------------------------------------------------------ */

/** "za 27 dec" — kort, voor in lijsten. Jaar alleen als het niet dit jaar is. */
export function formatShort(dateString, referenceDate = today()) {
  const { year, month, day } = splitDate(dateString);
  const monthShort = MONTH_NAMES[month - 1].slice(0, 3);
  const yearPart = year !== splitDate(referenceDate).year ? ` ${year}` : '';
  return `${WEEKDAY_SHORT[weekday(dateString)]} ${day} ${monthShort}${yearPart}`;
}

/** "zaterdag 27 december 2026" — voluit. */
export function formatLong(dateString) {
  const { year, month, day } = splitDate(dateString);
  return `${WEEKDAY_NAMES[weekday(dateString)]} ${day} ${MONTH_NAMES[month - 1]} ${year}`;
}

/**
 * Een aantal dagen als leesbare duur: "1 dag", "5 dagen", "2 weken",
 * "3 maanden", "1 jaar". Hoe groter de afstand, hoe grover de eenheid.
 */
export function formatDuration(days) {
  const d = Math.abs(days);
  if (d < 14) return d === 1 ? '1 dag' : `${d} dagen`;
  if (d < 60) {
    const weeks = Math.round(d / 7);
    return `${weeks} weken`;
  }
  const months = Math.round(d / 30.44);
  if (months < 18) return months === 1 ? '1 maand' : `${months} maanden`;
  const years = Math.round(d / 365.25);
  return years === 1 ? '1 jaar' : `${years} jaar`;
}

/** "vandaag", "morgen", "over 5 dagen", "gisteren", "3 weken geleden". */
export function formatRelative(dateString, referenceDate = today()) {
  const days = daysBetween(referenceDate, dateString);
  if (days === 0) return 'vandaag';
  if (days === 1) return 'morgen';
  if (days === -1) return 'gisteren';
  return days > 0 ? `over ${formatDuration(days)}` : `${formatDuration(days)} geleden`;
}
