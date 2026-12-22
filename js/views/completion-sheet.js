/**
 * Afvinken — een paneel dat van onderen inschuift.
 *
 * openCompletionSheet({ itemId })      nieuwe afvinking (standaard vandaag)
 * openCompletionSheet({ completion })  bestaande afvinking bewerken of verwijderen
 */
import { html } from '../html.js';
import { addDays, formatLong, today } from '../dates.js';
import { addCompletion, deleteCompletion, getItem, updateCompletion } from '../store.js';

export function openCompletionSheet({ itemId, completion }) {
  const isEdit = Boolean(completion);
  const item = getItem(isEdit ? completion.itemId : itemId);
  const todayDate = today();
  const startDate = isEdit ? completion.date : todayDate;

  const dialog = document.createElement('dialog');
  dialog.className = 'sheet';
  dialog.innerHTML = html`
    <form method="dialog" class="sheet-form">
      <h2>${isEdit ? 'Afvinking bewerken' : 'Afvinken'}</h2>
      <p class="sheet-subtitle">${item.title}</p>

      <label class="field">
        <span>Wanneer heb je het gedaan?</span>
        <input type="date" name="date" value="${startDate}" max="${todayDate}" required>
      </label>
      <div class="quick-dates">
        <button type="button" class="chip" data-date="${todayDate}">Vandaag</button>
        <button type="button" class="chip" data-date="${addDays(todayDate, -1)}">Gisteren</button>
        <button type="button" class="chip" data-date="${addDays(todayDate, -2)}">Eergisteren</button>
      </div>
      <p class="date-preview"></p>

      <label class="field">
        <span>Notitie (optioneel)</span>
        <textarea name="note" rows="3" placeholder="Bijvoorbeeld: nieuw filter gekocht">${isEdit ? completion.note : ''}</textarea>
      </label>

      <div class="sheet-buttons">
        ${isEdit && html`<button type="button" class="button danger" data-action="delete">Verwijderen</button>`}
        <span class="spacer"></span>
        <button type="button" class="button" data-action="cancel">Annuleren</button>
        <button type="submit" class="button primary" autofocus>Opslaan</button>
      </div>
    </form>`;

  const form = dialog.querySelector('form');
  const dateInput = form.elements.date;
  const preview = dialog.querySelector('.date-preview');

  const updatePreview = () => {
    preview.textContent = dateInput.value ? formatLong(dateInput.value) : '';
    dialog.querySelectorAll('[data-date]').forEach((button) => {
      button.classList.toggle('selected', button.dataset.date === dateInput.value);
    });
  };
  updatePreview();
  dateInput.addEventListener('input', updatePreview);

  dialog.querySelectorAll('[data-date]').forEach((button) => {
    button.addEventListener('click', () => {
      dateInput.value = button.dataset.date;
      updatePreview();
    });
  });

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const date = dateInput.value;
    const note = form.elements.note.value;
    if (!date) return;
    if (isEdit) updateCompletion(completion.id, { date, note });
    else addCompletion(item.id, date, note);
    dialog.close();
  });

  dialog.querySelector('[data-action="cancel"]').addEventListener('click', () => dialog.close());

  dialog.querySelector('[data-action="delete"]')?.addEventListener('click', () => {
    if (confirm('Deze afvinking verwijderen?')) {
      deleteCompletion(completion.id);
      dialog.close();
    }
  });

  // Tik buiten het paneel = sluiten
  dialog.addEventListener('click', (event) => {
    if (event.target === dialog) dialog.close();
  });
  dialog.addEventListener('close', () => dialog.remove());

  document.body.append(dialog);
  dialog.showModal();
}
