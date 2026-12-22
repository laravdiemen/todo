/**
 * Item aanmaken of bewerken.
 *   #/new            nieuw item
 *   #/item/<id>/edit bestaand item bewerken
 */
import { html } from '../html.js';
import { formatLong, formatRelative, MONTH_NAMES, splitDate, today, WEEKDAY_NAMES, weekday } from '../dates.js';
import { addItem, getCategoriesSorted, getCompletionsForItem, getItem, updateItem } from '../store.js';
import { analyzeItem, isFixed } from '../schedule.js';
import { emptyState, topBar } from '../ui.js';

// Weekdagen in Nederlandse volgorde: maandag eerst.
const WEEKDAY_ORDER = [1, 2, 3, 4, 5, 6, 0];

export function renderItemForm(root, { id } = {}) {
  const existing = id ? getItem(id) : null;
  if (id && !existing) {
    root.innerHTML = html`${topBar({ title: 'Niet gevonden', back: '#/' })}
      <main class="page">${emptyState('Dit item bestaat niet (meer).')}</main>`;
    return;
  }

  const todayDate = today();
  const startDate = existing ? existing.startDate : todayDate;
  const schedule = existing ? existing.schedule : { type: 'interval', every: 1, unit: 'week' };
  const defaults = defaultValues(schedule, startDate);
  const backLink = existing ? `#/item/${existing.id}` : '#/';

  root.innerHTML = html`
    ${topBar({ title: existing ? 'Item bewerken' : 'Nieuw item', back: backLink })}
    <main class="page">
      <form class="form" novalidate>
        <label class="field">
          <span>Wat moet er gebeuren?</span>
          <input name="title" type="text" required placeholder="Bijvoorbeeld: planten water geven"
            value="${existing ? existing.title : ''}" autocomplete="off">
        </label>

        <label class="field">
          <span>Categorie</span>
          <select name="categoryId">
            ${option('', 'Geen categorie', existing?.categoryId || '')}
            ${getCategoriesSorted().map((c) => option(c.id, c.name, existing?.categoryId || ''))}
          </select>
          <a class="field-link" href="#/categories">Categorieën beheren</a>
        </label>

        <fieldset class="field">
          <legend>Hoe herhaalt het?</legend>
          <div class="segmented">
            <label><input type="radio" name="kind" value="interval" ${radioChecked(!isFixed(schedule))}>
              <span>Na de laatste keer</span></label>
            <label><input type="radio" name="kind" value="fixed" ${radioChecked(isFixed(schedule))}>
              <span>Vast schema</span></label>
          </div>
        </fieldset>

        <!-- Na de laatste keer -->
        <div class="field-row" data-show="interval">
          <span>Elke</span>
          <input name="intervalEvery" type="number" min="1" inputmode="numeric" value="${defaults.intervalEvery}">
          <select name="intervalUnit">
            ${option('day', 'dag(en)', defaults.intervalUnit)}
            ${option('week', 'week/weken', defaults.intervalUnit)}
            ${option('month', 'maand(en)', defaults.intervalUnit)}
            ${option('year', 'jaar', defaults.intervalUnit)}
          </select>
        </div>
        <p class="hint" data-show="interval">
          Telt vanaf de dag dat je het laatst deed. Ben je te laat, dan schuift de volgende keer mee.
        </p>

        <!-- Vast schema -->
        <label class="field" data-show="fixed">
          <span>Schema</span>
          <select name="pattern">
            ${option('weekly', 'Wekelijks op een vaste dag', defaults.pattern)}
            ${option('monthlyDate', 'Maandelijks op een datum', defaults.pattern)}
            ${option('monthlyWeekday', 'Maandelijks op een weekdag', defaults.pattern)}
            ${option('yearly', 'Jaarlijks op een datum', defaults.pattern)}
          </select>
        </label>

        <div class="field-row" data-show="weekly">
          <span>Elke</span>
          <input name="weeklyEvery" type="number" min="1" inputmode="numeric" value="${defaults.weeklyEvery}">
          <span>week/weken op</span>
          <select name="weeklyWeekday">${weekdayOptions(defaults.weeklyWeekday)}</select>
        </div>

        <div class="field-row" data-show="monthlyDate">
          <span>Elke</span>
          <input name="monthlyDateEvery" type="number" min="1" inputmode="numeric" value="${defaults.monthlyDateEvery}">
          <span>maand(en) op</span>
          <select name="monthlyDateDay">
            ${Array.from({ length: 31 }, (_, i) => option(String(i + 1), `de ${i + 1}e`, defaults.monthlyDateDay))}
            ${option('last', 'de laatste dag', defaults.monthlyDateDay)}
          </select>
        </div>

        <div class="field-row" data-show="monthlyWeekday">
          <span>Elke</span>
          <input name="monthlyWeekdayEvery" type="number" min="1" inputmode="numeric" value="${defaults.monthlyWeekdayEvery}">
          <span>maand(en) op de</span>
          <select name="monthlyWeekdayNth">
            ${option('1', 'eerste', defaults.monthlyWeekdayNth)}
            ${option('2', 'tweede', defaults.monthlyWeekdayNth)}
            ${option('3', 'derde', defaults.monthlyWeekdayNth)}
            ${option('4', 'vierde', defaults.monthlyWeekdayNth)}
            ${option('-1', 'laatste', defaults.monthlyWeekdayNth)}
          </select>
          <select name="monthlyWeekdayWeekday">${weekdayOptions(defaults.monthlyWeekdayWeekday)}</select>
        </div>

        <div class="field-row" data-show="yearly">
          <span>Elk jaar op</span>
          <select name="yearlyDay">
            ${Array.from({ length: 31 }, (_, i) => option(String(i + 1), String(i + 1), defaults.yearlyDay))}
          </select>
          <select name="yearlyMonth">
            ${MONTH_NAMES.map((name, i) => option(String(i + 1), name, defaults.yearlyMonth))}
          </select>
        </div>

        <label class="field">
          <span>Begindatum</span>
          <input name="startDate" type="date" value="${startDate}" required>
          <small class="hint">Vanaf deze dag gaat het schema lopen.</small>
        </label>

        <div class="card preview" aria-live="polite"></div>

        <p class="form-error" hidden></p>

        <div class="form-buttons">
          <a class="button" href="${backLink}">Annuleren</a>
          <button type="submit" class="button primary">Opslaan</button>
        </div>
      </form>
    </main>`;

  const form = root.querySelector('form');
  const preview = root.querySelector('.preview');
  const error = root.querySelector('.form-error');

  /** Laat alleen de velden zien die bij de gekozen soort schema horen. */
  function update() {
    const kind = form.elements.kind.value;
    const pattern = form.elements.pattern.value;
    root.querySelectorAll('[data-show]').forEach((element) => {
      const show = element.dataset.show;
      element.hidden = !(show === kind || (kind === 'fixed' && show === pattern));
    });

    const draft = readForm(form);
    if (!draft.startDate) {
      preview.textContent = '';
      return;
    }
    const completions = existing ? getCompletionsForItem(existing.id) : [];
    const analysis = analyzeItem(draft, completions);
    preview.textContent = `${existing ? 'Volgende keer' : 'Eerste keer'}: ${formatLong(analysis.nextDue)} (${formatRelative(analysis.nextDue)})`;
  }

  form.addEventListener('input', update);
  form.addEventListener('change', update);
  update();

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const draft = readForm(form);
    const problem = validate(draft);
    if (problem) {
      error.textContent = problem;
      error.hidden = false;
      return;
    }
    if (existing) {
      updateItem(existing.id, draft);
      location.hash = `#/item/${existing.id}`;
    } else {
      addItem(draft);
      location.hash = '#/';
    }
  });

  if (!existing) form.elements.title.focus();
}

/** Lees het formulier uit tot een item-object (zonder id). */
function readForm(form) {
  const f = form.elements;
  const number = (input) => Math.max(1, parseInt(input.value, 10) || 1);
  let schedule;

  if (f.kind.value === 'interval') {
    schedule = { type: 'interval', every: number(f.intervalEvery), unit: f.intervalUnit.value };
  } else {
    switch (f.pattern.value) {
      case 'weekly':
        schedule = { type: 'weekly', every: number(f.weeklyEvery), weekday: Number(f.weeklyWeekday.value) };
        break;
      case 'monthlyDate':
        schedule = {
          type: 'monthlyDate',
          every: number(f.monthlyDateEvery),
          day: f.monthlyDateDay.value === 'last' ? 'last' : Number(f.monthlyDateDay.value),
        };
        break;
      case 'monthlyWeekday':
        schedule = {
          type: 'monthlyWeekday',
          every: number(f.monthlyWeekdayEvery),
          nth: Number(f.monthlyWeekdayNth.value),
          weekday: Number(f.monthlyWeekdayWeekday.value),
        };
        break;
      default:
        schedule = { type: 'yearly', month: Number(f.yearlyMonth.value), day: Number(f.yearlyDay.value) };
    }
  }

  return {
    title: f.title.value.trim(),
    categoryId: f.categoryId.value || null,
    schedule,
    startDate: f.startDate.value,
  };
}

function validate(draft) {
  if (!draft.title) return 'Vul in wat er moet gebeuren.';
  if (!draft.startDate) return 'Kies een begindatum.';
  return null;
}

/**
 * Beginwaarden voor alle velden. Bij een bestaand item komen ze uit het
 * schema; de rest krijgt een logische standaardwaarde op basis van de begindatum.
 */
function defaultValues(schedule, startDate) {
  const { month, day } = splitDate(startDate);
  const values = {
    intervalEvery: 1,
    intervalUnit: 'week',
    pattern: 'weekly',
    weeklyEvery: 1,
    weeklyWeekday: String(weekday(startDate)),
    monthlyDateEvery: 1,
    monthlyDateDay: String(day),
    monthlyWeekdayEvery: 1,
    monthlyWeekdayNth: '-1',
    monthlyWeekdayWeekday: '6',
    yearlyDay: String(day),
    yearlyMonth: String(month),
  };

  switch (schedule.type) {
    case 'interval':
      Object.assign(values, { intervalEvery: schedule.every, intervalUnit: schedule.unit });
      break;
    case 'weekly':
      Object.assign(values, { pattern: 'weekly', weeklyEvery: schedule.every, weeklyWeekday: String(schedule.weekday) });
      break;
    case 'monthlyDate':
      Object.assign(values, { pattern: 'monthlyDate', monthlyDateEvery: schedule.every, monthlyDateDay: String(schedule.day) });
      break;
    case 'monthlyWeekday':
      Object.assign(values, {
        pattern: 'monthlyWeekday',
        monthlyWeekdayEvery: schedule.every,
        monthlyWeekdayNth: String(schedule.nth),
        monthlyWeekdayWeekday: String(schedule.weekday),
      });
      break;
    case 'yearly':
      Object.assign(values, { pattern: 'yearly', yearlyDay: String(schedule.day), yearlyMonth: String(schedule.month) });
      break;
    default:
  }
  return values;
}

function option(value, label, current) {
  return html`<option value="${value}" ${String(value) === String(current) ? 'selected' : ''}>${label}</option>`;
}

function radioChecked(checked) {
  return checked ? 'checked' : '';
}

function weekdayOptions(current) {
  return WEEKDAY_ORDER.map((day) => option(String(day), WEEKDAY_NAMES[day], current));
}
