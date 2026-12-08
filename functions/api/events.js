const ALLOWED = new Set([
  'app_open', 'daily_open', 'game_complete', 'invite_click',
  'pwa_install', 'pwa_install_dismiss', 'pwa_installed', 'analytics_consent'
]);

export async function onRequestPost({ request, env }) {
  if (!env.DB) return Response.json({ error: 'analytics_unavailable' }, { status: 503 });
  let p;
  try {
    const raw = await request.text();
    if (raw.length > 4096) return Response.json({ error: 'payload_too_large' }, { status: 413 });
    p = JSON.parse(raw);
  } catch {
    return Response.json({ error: 'invalid_json' }, { status: 400 });
  }
  const validId = typeof p?.id === 'string' && /^[a-zA-Z0-9_-]{8,80}$/.test(p.id);
  const validDay = typeof p?.day === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(p.day)
    && !Number.isNaN(Date.parse(`${p.day}T00:00:00Z`))
    && new Date(`${p.day}T00:00:00Z`).toISOString().slice(0, 10) === p.day;
  if (!validId || !ALLOWED.has(p.event) || !validDay || !['uk', 'en'].includes(p.lang)) {
    return Response.json({ error: 'invalid_event' }, { status: 400 });
  }

  // Per-browser daily cap: protects the free database quota from accidental loops.
  const count = await env.DB.prepare(
    'SELECT COUNT(*) AS n FROM events WHERE visitor_id = ? AND event_day = ?'
  ).bind(p.id, p.day).first();
  if ((count?.n ?? 0) >= 60) return Response.json({ accepted: false, reason: 'daily_limit' }, { status: 429 });

  let mode = null, result = null, guesses = null;
  if (p.event === 'game_complete'
      && ['daily', 'challenge', 'training'].includes(p.mode)
      && ['won', 'lost'].includes(p.result)
      && Number.isInteger(p.guesses) && p.guesses >= 0 && p.guesses <= 8) {
    mode = p.mode; result = p.result; guesses = p.guesses;
  }
  await env.DB.prepare(`
    INSERT INTO events (visitor_id, event_name, event_day, language, event_time, mode, result, guesses)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).bind(p.id, p.event, p.day, p.lang, new Date().toISOString(), mode, result, guesses).run();
  return Response.json({ accepted: true }, { status: 202 });
}

export async function onRequest({ request }) {
  if (request.method !== 'POST') return new Response('Method Not Allowed', { status: 405, headers: { Allow: 'POST' } });
}
