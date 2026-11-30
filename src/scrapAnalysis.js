import { extractArticleReference } from './qualityNote.js';
import { monthDates } from './monthly.js';

const referenceKey = (value) => String(value || '').normalize('NFC').trim().replace(/\s+/g, ' ').toLowerCase();

export function scrapArticleReference(row) {
  return String(row.article_reference || extractArticleReference(row.note) || '').normalize('NFC').trim().replace(/\s+/g, ' ');
}

export function scrapArticleOptions(rows) {
  const references = new Map();
  for (const row of rows) {
    const reference = scrapArticleReference(row);
    if (reference && !references.has(referenceKey(reference))) references.set(referenceKey(reference), reference);
  }
  return [...references.values()].sort((a, b) => a.localeCompare(b));
}

export function filterScrapArticles(rows, reference) {
  return reference ? rows.filter((row) => referenceKey(scrapArticleReference(row)) === referenceKey(reference)) : rows;
}

export function analysisDates(from, to) {
  const valid = (date) => /^\d{4}-(0[1-9]|1[0-2])-\d{2}$/.test(date || '') && monthDates(date.slice(0, 7)).includes(date);
  if (!valid(from) || !valid(to) || from > to) return [];
  const dates = [];
  const cursor = new Date(`${from}T12:00:00Z`);
  while (cursor.toISOString().slice(0, 10) <= to) {
    dates.push(cursor.toISOString().slice(0, 10));
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  return dates;
}

export function buildScrapDetails(rows, from, to, defectsForRow) {
  if (!analysisDates(from, to).length) return { data: [], total: 0, hasEntries: false };
  const selected = rows.filter((row) => row.production_date >= from && row.production_date <= to);
  const details = new Map();
  for (const row of selected) {
    for (const [name, quantity] of defectsForRow(row)) {
      if (quantity <= 0) continue;
      const type = name || 'Autres';
      details.set(type, (details.get(type) || 0) + quantity);
    }
  }
  const data = [...details].map(([type, count]) => ({ type, count })).sort((a, b) => b.count - a.count);
  return { data, total: data.reduce((sum, item) => sum + item.count, 0), hasEntries: selected.length > 0 };
}
