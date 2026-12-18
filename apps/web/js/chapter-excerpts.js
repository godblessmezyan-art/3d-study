// Store excerpts inside the chapter's Markdown so the server library remains
// the durable source and chapter moves carry their excerpts with them.
const marker = /(?:\n\n)?<!-- study-chapter-excerpts:([A-Za-z0-9%_.!~*'()-]+) -->\s*$/;

export function readChapterExcerpts(body) {
  const source = String(body || '');
  const match = source.match(marker);
  if (!match) return { body:source, excerpts:[] };
  try {
    const value = JSON.parse(decodeURIComponent(match[1]));
    if (!Array.isArray(value) || value.some(item => !item || typeof item.id !== 'string' || typeof item.text !== 'string')) throw new Error('invalid excerpts');
    return { body:source.slice(0, match.index), excerpts:value };
  } catch { return { body:source, excerpts:[] }; }
}

export function writeChapterExcerpts(body, excerpts) {
  if (!excerpts.length) return body;
  return `${body.replace(/\s+$/, '')}${body.trim() ? '\n\n' : ''}<!-- study-chapter-excerpts:${encodeURIComponent(JSON.stringify(excerpts))} -->`;
}

export function updateChapterExcerpts(text, previous, newId = () => crypto.randomUUID()) {
  const lines = text.replace(/\r\n?/g, '\n').split(/\n\s*\n/).map(x => x.trim()).filter(Boolean);
  const used = new Set();
  const matched = lines.map(value => {
    const index = previous.findIndex((item, i) => !used.has(i) && item.text === value);
    if (index >= 0) used.add(index);
    return index;
  });
  return lines.map((value, index) => {
    if (matched[index] >= 0) return previous[matched[index]];
    if (previous[index] && !used.has(index)) { used.add(index); return { id:previous[index].id, text:value }; }
    return { id:newId(), text:value };
  });
}
