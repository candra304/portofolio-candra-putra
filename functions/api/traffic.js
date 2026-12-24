// Publik: POST mencatat kunjungan + mengembalikan HANYA jumlah trafik.
// Detail (IP/device) tidak pernah dikembalikan ke publik.
export async function onRequestPost({ request, env }) {
  const kv = env.TRAFFIC;
  if (!kv) return Response.json({ total: 0, error: 'kv-not-bound' }, { status: 503 });
  const now = new Date();
  const ip = request.headers.get('cf-connecting-ip') || '';
  const ua = request.headers.get('user-agent') || '';
  const country = request.cf?.country || '';
  const path = new URL(request.url).searchParams.get('p') || '/';
  // hitungan total (perkiraan, KV eventual consistency)
  const total = parseInt((await kv.get('total')) || '0', 10) + 1;
  await kv.put('total', String(total));
  // detail hanya untuk admin, retensi 30 hari
  const key = `visit:${now.toISOString()}:${crypto.randomUUID()}`;
  await kv.put(key, JSON.stringify({ t: now.toISOString(), ip, ua, country, path }), { expirationTtl: 60 * 60 * 24 * 30 });
  return Response.json({ total });
}
export async function onRequestGet({ env }) {
  const kv = env.TRAFFIC;
  if (!kv) return Response.json({ total: 0, error: 'kv-not-bound' }, { status: 503 });
  return Response.json({ total: parseInt((await kv.get('total')) || '0', 10) });
}
