export async function onRequestGet({ request, env }) {
  const token = env.ANALYTICS_ADMIN_TOKEN;
  const auth = request.headers.get('Authorization') || '';
  if (!token || auth !== `Bearer ${token}`) {
    return Response.json({ error: 'unauthorized' }, { status: 401 });
  }
  if (!env.DB) return Response.json({ error: 'database_unavailable' }, { status: 503 });

  const totals = await env.DB.prepare(`
    SELECT COUNT(*) AS events, COUNT(DISTINCT visitor_id) AS uniqueVisitors
    FROM events
  `).first();
  const daily = await env.DB.prepare(`
    SELECT event_day AS day, COUNT(DISTINCT visitor_id) AS users
    FROM events GROUP BY event_day ORDER BY event_day DESC LIMIT 90
  `).all();
  const firstSeen = await env.DB.prepare(`
    SELECT visitor_id, MIN(event_day) AS first_day FROM events GROUP BY visitor_id
  `).all();
  const seen = await env.DB.prepare(`
    SELECT DISTINCT visitor_id, event_day FROM events
  `).all();
  const seenSet = new Set((seen.results || []).map(x => `${x.visitor_id}|${x.event_day}`));
  const latest = (daily.results || []).reduce((m, x) => x.day > m ? x.day : m, '');
  function retention(offset) {
    let cohort = 0, returned = 0;
    for (const v of firstSeen.results || []) {
      const d = new Date(`${v.first_day}T00:00:00Z`);
      d.setUTCDate(d.getUTCDate() + offset);
      const target = d.toISOString().slice(0, 10);
      if (target <= latest) {
        cohort++;
        if (seenSet.has(`${v.visitor_id}|${target}`)) returned++;
      }
    }
    return cohort ? { cohort, returned, rate: Math.round(returned / cohort * 1000) / 10 } : null;
  }
  return Response.json({
    events: totals?.events ?? 0,
    uniqueVisitors: totals?.uniqueVisitors ?? 0,
    dailyActive: daily.results || [],
    retention: { d1: retention(1), d7: retention(7) }
  }, { headers: { 'Cache-Control': 'no-store' } });
}
