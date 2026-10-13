// Normalize transport markup, never rewrite card wording or invent paragraphs.
// Some feeds contain real HTML breaks, others contain escaped <br> strings.
export function normalizeCardText(value) {
  return String(value ?? '')
    .replace(/&(?:amp;)?lt;\s*br\s*\/?\s*&(?:amp;)?gt;/gi, '\n')
    .replace(/<br\s*\/?\s*>/gi, '\n')
    .replace(/\r\n?|\u2028|\u2029/g, '\n')
    .replace(/[\t ]*\n[\t ]*/g, '\n')
    .trim();
}
