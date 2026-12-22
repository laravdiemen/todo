/**
 * html.js — Een klein hulpmiddel om HTML te schrijven met template strings.
 *
 * Gebruik:
 *   html`<p>Hallo ${naam}</p>`
 *
 * Alles wat je met ${...} invoegt wordt automatisch "ge-escaped", zodat een
 * titel als "<b>test</b>" gewoon als tekst verschijnt en nooit als HTML.
 * Wil je toch HTML invoegen (bijvoorbeeld een ander html`...` stuk, of een
 * icoon), dan gaat dat vanzelf goed: die zijn al veilig gemaakt.
 * Lijsten (arrays) worden achter elkaar gezet; null, undefined en false
 * worden weggelaten, handig voor ${voorwaarde && html`...`}.
 */

class SafeHtml {
  constructor(value) { this.value = value; }
  toString() { return this.value; }
}

export function html(strings, ...values) {
  let result = strings[0];
  values.forEach((value, index) => {
    result += toHtml(value) + strings[index + 1];
  });
  return new SafeHtml(result);
}

/** Markeer een tekst als veilige HTML (alleen voor eigen, vaste HTML zoals iconen). */
export function raw(value) {
  return new SafeHtml(value);
}

function toHtml(value) {
  if (value === null || value === undefined || value === false) return '';
  if (value instanceof SafeHtml) return value.value;
  if (Array.isArray(value)) return value.map(toHtml).join('');
  return escapeHtml(String(value));
}

export function escapeHtml(text) {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}
