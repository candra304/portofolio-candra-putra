// Publik: POST mencatat kunjungan + mengembalikan HANYA jumlah trafik.
// Detail (IP/device/lokasi) tidak pernah dikembalikan ke publik;
// hanya bisa dibaca pemilik situs lewat /api/admin-visits dengan token admin.

function parseUa(ua) {
  const device = /iPad|Tablet/i.test(ua) ? 'Tablet' : /Mobi|Android|iPhone/i.test(ua) ? 'HP' : 'Desktop';
  let os = 'Tidak diketahui';
  let m;
  if ((m = ua.match(/Android ([\d.]+)/))) os = 'Android ' + m[1];
  else if ((m = ua.match(/(?:iPhone|iPad).*OS ([\d_]+)/))) os = 'iOS ' + m[1].replace(/_/g, '.');
  else if (/Windows NT 10/.test(ua)) os = 'Windows 10/11';
  else if (/Windows/.test(ua)) os = 'Windows';
  else if (/Mac OS X/.test(ua)) os = 'macOS';
  else if (/Linux/.test(ua)) os = 'Linux';
  let browser = 'Tidak diketahui';
  if ((m = ua.match(/Edg\/(\d+)/))) browser = 'Edge ' + m[1];
  else if ((m = ua.match(/OPR\/(\d+)/))) browser = 'Opera ' + m[1];
  else if ((m = ua.match(/Chrome\/(\d+)/))) browser = 'Chrome ' + m[1];
  else if ((m = ua.match(/Firefox\/(\d+)/))) browser = 'Firefox ' + m[1];
  else if ((m = ua.match(/Version\/([\d.]+).*Safari/))) browser = 'Safari ' + m[1];
  return { device, os, browser };
}

const str = (v, max = 60) => (typeof v === 'string' ? v.slice(0, max) : '');
const num = (v, max = 100000) => (typeof v === 'number' && isFinite(v) ? Math.min(Math.abs(v), max) : null);

export async function onRequestPost({ request, env }) {
  const kv = env.TRAFFIC;
  if (!kv) return Response.json({ total: 0, error: 'kv-not-bound' }, { status: 503 });
  const now = new Date();
  const ip = request.headers.get('cf-connecting-ip') || '';
  const ua = request.headers.get('user-agent') || '';
  const cf = request.cf || {};
  const path = new URL(request.url).searchParams.get('p') || '/';
  let d = {};
  try {
    const body = await request.text();
    if (body && body.length <= 4096) d = JSON.parse(body) || {};
  } catch { d = {}; }
  const total = parseInt((await kv.get('total')) || '0', 10) + 1;
  await kv.put('total', String(total));
  const { device, os, browser } = parseUa(ua);
  const detail = {
    t: now.toISOString(),
    ip,
    ipv4: ip.includes(':') ? '' : ip,
    ipv6: ip.includes(':') ? ip : '',
    kota: cf.city || '',
    wilayah: cf.region || '',
    country: cf.country || '',
    isp: cf.asOrganization || '',
    asn: cf.asn ? 'AS' + cf.asn : '',
    device,
    os,
    browser,
    layar: str(d.layar, 20),
    jendela: str(d.jendela, 20),
    dpr: num(d.dpr, 10),
    orientasi: str(d.orientasi, 20),
    intiCpu: num(d.intiCpu, 256),
    ram: num(d.ram, 1024),
    sentuh: num(d.sentuh, 100),
    koneksi: d.koneksi ? { tipe: str(d.koneksi.tipe, 10), mbps: num(d.koneksi.mbps, 10000) } : null,
    baterai: d.baterai ? { persen: num(d.baterai.persen, 100), mengisi: !!d.baterai.mengisi } : null,
    bahasa: str(d.bahasa, 20),
    zonaWaktu: str(d.zonaWaktu, 60) || cf.timezone || '',
    ua,
    path: str(path, 200),
  };
  const key = `visit:${now.toISOString()}:${crypto.randomUUID()}`;
  await kv.put(key, JSON.stringify(detail), { expirationTtl: 60 * 60 * 24 * 30 });
  return Response.json({ total });
}

export async function onRequestGet({ env }) {
  const kv = env.TRAFFIC;
  if (!kv) return Response.json({ total: 0, error: 'kv-not-bound' }, { status: 503 });
  return Response.json({ total: parseInt((await kv.get('total')) || '0', 10) });
}
