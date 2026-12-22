// robots.txt 해석기. 가장 긴 규칙이 이기고, 길이가 같으면 allow가 이긴다(RFC 9309).

export function parseRobots(text, agent = 'job-agent') {
  const groups = [];
  let cur = null;
  let lastWasAgent = false;
  const sitemaps = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.replace(/#.*/, '').trim();
    const m = line.match(/^([a-z-]+)\s*:\s*(.*)$/i);
    if (!m) continue;
    const key = m[1].toLowerCase();
    const val = m[2].trim();
    if (key === 'sitemap') { sitemaps.push(val); continue; }
    if (key === 'user-agent') {
      if (!lastWasAgent) { cur = { agents: [], rules: [], delay: 0 }; groups.push(cur); }
      cur.agents.push(val.toLowerCase());
      lastWasAgent = true;
      continue;
    }
    lastWasAgent = false;
    if (!cur) continue;
    if ((key === 'allow' || key === 'disallow') && val) cur.rules.push({ allow: key === 'allow', path: val });
    if (key === 'crawl-delay') cur.delay = Number(val) || 0;
  }
  const mine = groups.filter(g => g.agents.some(a => a !== '*' && agent.toLowerCase().includes(a)));
  const use = mine.length ? mine : groups.filter(g => g.agents.includes('*'));
  return { rules: use.flatMap(g => g.rules), delay: Math.max(0, ...use.map(g => g.delay)), sitemaps };
}

const toRe = p => new RegExp('^' + p.replace(/[.+?^{}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\$(?!$)/g, '\\$'));

export function allowed(robots, pathAndQuery) {
  let best = { len: -1, allow: true };
  for (const r of robots.rules) {
    if (!toRe(r.path).test(pathAndQuery)) continue;
    if (r.path.length > best.len || (r.path.length === best.len && r.allow)) best = { len: r.path.length, allow: r.allow };
  }
  return best.allow;
}
