/**
 * schedule.js — Alle logica rond herhalingen: wanneer moet iets weer gebeuren?
 *
 * Dit bestand weet niets van het scherm of van opslag; het rekent alleen.
 * Daardoor is het goed te testen (zie tests/schedule.test.js).
 *
 * Er zijn twee soorten schema's:
 *
 * 1. "Na de laatste keer" (type 'interval')
 *      { type: 'interval', every: 2, unit: 'week' }
 *    De volgende keer = de datum waarop je het het laatst deed + het interval.
 *
 * 2. "Vast schema" — de datums liggen vast, los van wanneer je het deed:
 *      { type: 'weekly',         every: 1, weekday: 6 }            elke zaterdag
 *      { type: 'monthlyDate',    every: 1, day: 15 }               elke maand op de 15e
 *      { type: 'monthlyDate',    every: 1, day: 'last' }           laatste dag van de maand
 *      { type: 'monthlyWeekday', every: 1, nth: -1, weekday: 6 }   laatste zaterdag van de maand
 *      { type: 'yearly',         month: 3, day: 1 }                elk jaar op 1 maart
 *    `weekday`: 0 = zondag ... 6 = zaterdag. `nth`: 1-4, of -1 voor "laatste".
 *    Het schema begint te tellen vanaf de begindatum van het item
 *    (bij "elke 3 maanden" is dat dus de maand waarin je begon).
 *
 * Afvinken: je vult altijd de datum in waarop je het écht deed. De app rekent
 * zelf uit voor welke geplande datum dat telde en hoeveel dagen te laat het was.
 * Die gegevens worden niet opgeslagen maar steeds opnieuw berekend, zodat alles
 * klopt, ook als je later iets in de geschiedenis aanpast.
 */

import {
  addDays, addInterval, daysBetween, daysInMonth, makeDate, maxDate,
  monthIndex, splitDate, today, weekday, MONTH_NAMES, WEEKDAY_NAMES,
} from './dates.js';

/** Heeft dit schema vaste datums (en dus niet "na de laatste keer")? */
export function isFixed(schedule) {
  return schedule.type !== 'interval';
}

/* ------------------------------------------------------------------ */
/* Vaste schema's: welke datums horen erbij?                          */
/* ------------------------------------------------------------------ */

/** De eerste geplande datum op of na `date`. */
export function occurrenceOnOrAfter(schedule, startDate, date) {
  const target = maxDate(date, startDate);

  if (schedule.type === 'weekly') {
    const { first, stepDays } = weeklyPlan(schedule, startDate);
    if (target <= first) return first;
    const steps = Math.ceil(daysBetween(first, target) / stepDays);
    return addDays(first, steps * stepDays);
  }

  const plan = monthlyPlan(schedule, startDate);
  let k = Math.max(0, Math.floor((monthIndex(target) - plan.firstMonth) / plan.stepMonths));
  // Hooguit een paar stappen nodig: begin in de maand van `target` en loop door.
  for (;;) {
    const candidate = plan.dateForStep(k);
    if (candidate >= target) return candidate;
    k += 1;
  }
}

/** De laatste geplande datum op of vóór `date`, of null als die er niet is. */
export function occurrenceOnOrBefore(schedule, startDate, date) {
  if (date < startDate) return null;

  if (schedule.type === 'weekly') {
    const { first, stepDays } = weeklyPlan(schedule, startDate);
    if (date < first) return null;
    const steps = Math.floor(daysBetween(first, date) / stepDays);
    return addDays(first, steps * stepDays);
  }

  const plan = monthlyPlan(schedule, startDate);
  for (let k = Math.floor((monthIndex(date) - plan.firstMonth) / plan.stepMonths); k >= 0; k -= 1) {
    const candidate = plan.dateForStep(k);
    if (candidate <= date && candidate >= startDate) return candidate;
  }
  return null;
}

/** Wekelijks: de eerste juiste weekdag vanaf de begindatum, daarna elke N weken. */
function weeklyPlan(schedule, startDate) {
  const daysToWeekday = (schedule.weekday - weekday(startDate) + 7) % 7;
  return {
    first: addDays(startDate, daysToWeekday),
    stepDays: 7 * schedule.every,
  };
}

/**
 * Maandelijks en jaarlijks werken hetzelfde: elke N maanden (jaarlijks = elke
 * 12 maanden) valt er één datum. `dateForStep(k)` geeft de datum in de k-de
 * maand van de reeks.
 */
function monthlyPlan(schedule, startDate) {
  let firstMonth;
  let stepMonths;
  let dayInMonth; // functie (jaar, maand) => dagnummer

  if (schedule.type === 'monthlyDate') {
    firstMonth = monthIndex(startDate);
    stepMonths = schedule.every;
    dayInMonth = (year, month) => (schedule.day === 'last'
      ? daysInMonth(year, month)
      : Math.min(schedule.day, daysInMonth(year, month)));
  } else if (schedule.type === 'monthlyWeekday') {
    firstMonth = monthIndex(startDate);
    stepMonths = schedule.every;
    dayInMonth = (year, month) => nthWeekdayOfMonth(year, month, schedule.nth, schedule.weekday);
  } else if (schedule.type === 'yearly') {
    firstMonth = splitDate(startDate).year * 12 + (schedule.month - 1);
    stepMonths = 12;
    // 29 februari bestaat niet elk jaar; dan wordt het 28 februari.
    dayInMonth = (year, month) => Math.min(schedule.day, daysInMonth(year, month));
  } else {
    throw new Error(`Onbekend schema: ${schedule.type}`);
  }

  return {
    firstMonth,
    stepMonths,
    dateForStep(k) {
      const index = firstMonth + k * stepMonths;
      const year = Math.floor(index / 12);
      const month = (index % 12) + 1;
      return makeDate(year, month, dayInMonth(year, month));
    },
  };
}

/**
 * Dagnummer van bijvoorbeeld "de 2e dinsdag" of "de laatste zaterdag" van een maand.
 * nth: 1-4, of -1 voor de laatste.
 */
export function nthWeekdayOfMonth(year, month, nth, wantedWeekday) {
  if (nth === -1) {
    const lastDay = daysInMonth(year, month);
    const lastWeekday = weekday(makeDate(year, month, lastDay));
    return lastDay - ((lastWeekday - wantedWeekday + 7) % 7);
  }
  const firstWeekday = weekday(makeDate(year, month, 1));
  const firstMatch = 1 + ((wantedWeekday - firstWeekday + 7) % 7);
  return firstMatch + (nth - 1) * 7;
}

/* ------------------------------------------------------------------ */
/* Een item doorrekenen                                               */
/* ------------------------------------------------------------------ */

/**
 * Bereken alles wat het scherm over een item wil weten.
 *
 * @param {object} item          het item (met schedule en startDate)
 * @param {object[]} completions de afvinkingen van dit item ({ id, date, note })
 * @param {string} [onDate]      "vandaag" (alleen anders in tests)
 * @returns {{
 *   nextDue: string,          eerstvolgende datum waarop het moet gebeuren
 *   status: 'late'|'today'|'upcoming',
 *   daysUntil: number,        dagen tot nextDue (negatief = te laat)
 *   missedCount: number,      hoeveel geplande keren al voorbij zijn (alleen vast schema)
 *   lastDone: string|null,    laatste datum waarop je het deed
 *   history: { completion, dueDate, daysLate }[]   nieuwste eerst
 * }}
 */
export function analyzeItem(item, completions, onDate = today()) {
  const { schedule, startDate } = item;
  const sorted = [...completions].sort(compareCompletions);
  const history = [];

  // Loop de geschiedenis van oud naar nieuw door. `due` is steeds de
  // datum waarop het volgens het schema moest gebeuren.
  let due = isFixed(schedule) ? occurrenceOnOrAfter(schedule, startDate, startDate) : startDate;

  for (const completion of sorted) {
    history.push({
      completion,
      dueDate: due,
      daysLate: Math.max(0, daysBetween(due, completion.date)),
    });

    if (isFixed(schedule)) {
      // Deze afvinking telt voor de geplande datum `due`, en ook voor
      // eventuele latere geplande datums die je óók gemist had.
      const latestPassed = occurrenceOnOrBefore(schedule, startDate, completion.date);
      const covered = latestPassed ? maxDate(due, latestPassed) : due;
      due = occurrenceOnOrAfter(schedule, startDate, addDays(covered, 1));
    } else {
      due = addInterval(completion.date, schedule.every, schedule.unit);
    }
  }

  const daysUntil = daysBetween(onDate, due);
  let status = 'upcoming';
  if (daysUntil < 0) status = 'late';
  else if (daysUntil === 0) status = 'today';

  const lastDone = sorted.length ? sorted[sorted.length - 1].date : null;

  return {
    nextDue: due,
    cycleStart: cycleStartFor(schedule, startDate, due, lastDone),
    status,
    daysUntil,
    missedCount: status === 'late' && isFixed(schedule) ? countMissed(schedule, startDate, due, onDate) : 0,
    lastDone,
    history: history.reverse(),
  };
}

/**
 * Begin van de huidige ronde, voor de ritmebalk: die loopt van `cycleStart`
 * tot `nextDue`. Bij "na de laatste keer" is dat de laatste keer gedaan; bij
 * een vast schema de vorige geplande datum.
 */
function cycleStartFor(schedule, startDate, nextDue, lastDone) {
  if (isFixed(schedule)) {
    return occurrenceOnOrBefore(schedule, startDate, addDays(nextDue, -1)) || lastDone || startDate;
  }
  return lastDone || startDate;
}

/** Hoe ver de huidige ronde is, van 0 (net gedaan) tot 1 (nu aan de beurt). */
export function cycleProgress(analysis, onDate = today()) {
  const total = daysBetween(analysis.cycleStart, analysis.nextDue);
  if (total <= 0) return 1;
  return Math.min(1, Math.max(0, daysBetween(analysis.cycleStart, onDate) / total));
}

/** Hoeveel geplande datums liggen er vanaf `from` tot (niet t/m) `until`? */
function countMissed(schedule, startDate, from, until) {
  let count = 0;
  let date = from;
  while (date < until && count < 1000) {
    count += 1;
    date = occurrenceOnOrAfter(schedule, startDate, addDays(date, 1));
  }
  return count;
}

/** Sorteer afvinkingen op datum; bij dezelfde datum op volgorde van aanmaken. */
function compareCompletions(a, b) {
  if (a.date !== b.date) return a.date < b.date ? -1 : 1;
  return (a.createdAt || '') < (b.createdAt || '') ? -1 : 1;
}

/* ------------------------------------------------------------------ */
/* Schema als tekst                                                   */
/* ------------------------------------------------------------------ */

const UNIT_WORDS = {
  day: ['dag', 'dagen'],
  week: ['week', 'weken'],
  month: ['maand', 'maanden'],
  year: ['jaar', 'jaar'],
};

const NTH_WORDS = { 1: 'eerste', 2: 'tweede', 3: 'derde', 4: 'vierde', '-1': 'laatste' };

/** "elke 2 weken", "elke maand", "elk jaar" */
function every(count, unit) {
  const [singular, plural] = UNIT_WORDS[unit];
  if (count === 1) return unit === 'year' ? 'Elk jaar' : `Elke ${singular}`;
  return `Elke ${count} ${plural}`;
}

/** Leesbare omschrijving, bijvoorbeeld "Elke maand op de laatste zaterdag". */
export function describeSchedule(schedule) {
  switch (schedule.type) {
    case 'interval':
      return `${every(schedule.every, schedule.unit)} na de laatste keer`;
    case 'weekly':
      return schedule.every === 1
        ? `Elke ${WEEKDAY_NAMES[schedule.weekday]}`
        : `${every(schedule.every, 'week')} op ${WEEKDAY_NAMES[schedule.weekday]}`;
    case 'monthlyDate': {
      const day = schedule.day === 'last' ? 'de laatste dag' : `de ${schedule.day}e`;
      return `${every(schedule.every, 'month')} op ${day}`;
    }
    case 'monthlyWeekday':
      return `${every(schedule.every, 'month')} op de ${NTH_WORDS[schedule.nth]} ${WEEKDAY_NAMES[schedule.weekday]}`;
    case 'yearly':
      return `Elk jaar op ${schedule.day} ${MONTH_NAMES[schedule.month - 1]}`;
    default:
      return 'Onbekend schema';
  }
}
