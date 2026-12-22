const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', middot: '·', bull: '•', rarr: '→', ndash: '–', mdash: '—' };

export const decode = s => String(s ?? '').replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (all, e) => {
  if (e[0] !== '#') return ENT[e.toLowerCase()] ?? all;
  const n = /^#x/i.test(e) ? parseInt(e.slice(2), 16) : Number(e.slice(1));
  return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : all;
});

// HTML → 줄 단위 글. 줄을 살려야 "자격요건 / 우대사항" 구역을 나눌 수 있다.
export const strip = html => decode(String(html ?? '')
  .replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, ' ')
  .replace(/<br\s*\/?>|<\/(p|div|li|h[1-6]|tr|ul|ol|section|dt|dd)>/gi, '\n')
  .replace(/<[^>]+>/g, ' '))
  .split('\n').map(l => l.replace(/\s+/g, ' ').trim()).filter(Boolean).join('\n');

export const normCompany = s => String(s ?? '').replace(/\(주\)|㈜|주식회사|\((재|유|사|의|합)\)|\s/g, '').toLowerCase();

export const nextData = html => {
  const m = html.match(/<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/);
  return m ? JSON.parse(m[1]) : null;
};

export const jobPosting = html => {
  for (const m of html.matchAll(/<script[^>]*ld\+json[^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      const hit = [JSON.parse(m[1])].flat().find(x => x['@type'] === 'JobPosting');
      if (hit) return hit;
    } catch { /* 깨진 JSON-LD는 건너뛴다 */ }
  }
  return null;
};
