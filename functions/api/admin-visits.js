// Admin saja: wajib header x-admin-token == env.ADMIN_TOKEN (secret Cloudflare, bukan di repo).
export async function onRequestGet({ request, env }) {
  if (!env.ADMIN_TOKEN || request.headers.get('x-admin-token') !== env.ADMIN_TOKEN) {
    return Response.json({ error: 'unauthorized' }, { status: 401 });
  }
  const kv = env.TRAFFIC;
  if (!kv) return Response.json({ error: 'kv-not-bound' }, { status: 503 });
  const list = await kv.list({ prefix: 'visit:', limit: 100 });
  const visits = [];
  for (const k of list.keys.slice(-100)) {
    const v = await kv.get(k.name);
    if (v) visits.push(JSON.parse(v));
  }
  visits.sort((a, b) => b.t.localeCompare(a.t));
  return Response.json({ total: parseInt((await kv.get('total')) || '0', 10), visits });
}
