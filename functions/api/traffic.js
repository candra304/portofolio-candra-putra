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

// Versi OS asli dari User-Agent Client Hints. UA Chrome tereduksi membekukan
// Android di "Android 10"; platformVersion membawa versi aslinya
// (major 13 = Android 13, 12 = Android 12, dst). Di bawah 10 tidak ditebak.
function osAsliDari(uaData) {
  if (!uaData || !uaData.platform) return '';
  const pv = String(uaData.platformVersion || '');
  const major = parseInt(pv, 10);
  if (/android/i.test(uaData.platform)) {
    if (isFinite(major) && major >= 10 && major <= 30) return 'Android ' + major;
    return pv ? 'Android (platformVersion ' + pv + ')' : 'Android';
  }
  return pv ? uaData.platform + ' ' + pv : uaData.platform;
}

const str = (v, max = 60) => (typeof v === 'string' ? v.slice(0, max) : '');
const num = (v, max = 100000) => (typeof v === 'number' && isFinite(v) ? Math.min(Math.abs(v), max) : null);
const numSigned = (v, max = 100000) => (typeof v === 'number' && isFinite(v) ? Math.max(-max, Math.min(v, max)) : null);
const bool = (v) => (typeof v === 'boolean' ? v : null);
const arrStr = (v, maxItem = 8, maxLen = 40) =>
  Array.isArray(v) ? v.filter((x) => typeof x === 'string').slice(0, maxItem).map((x) => x.slice(0, maxLen)) : [];
const brands = (v) =>
  Array.isArray(v)
    ? v.slice(0, 8).map((b) => ({ brand: str(b && b.brand, 60), version: str(b && b.version, 40) })).filter((b) => b.brand)
    : [];
const adaPersen = (b) => typeof b.persen === 'number' && isFinite(b.persen);
const obj = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});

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
    if (body && body.length <= 16384) d = JSON.parse(body) || {};
  } catch { d = {}; }
  d = obj(d);
  const total = parseInt((await kv.get('total')) || '0', 10) + 1;
  await kv.put('total', String(total));
  const { device, os, browser } = parseUa(ua);
  const uaDataRaw = obj(d.uaData);
  const uaData = {
    mobile: bool(uaDataRaw.mobile),
    platform: str(uaDataRaw.platform, 40),
    platformVersion: str(uaDataRaw.platformVersion, 30),
    model: str(uaDataRaw.model, 80),
    architecture: str(uaDataRaw.architecture, 30),
    bitness: str(uaDataRaw.bitness, 10),
    wow64: bool(uaDataRaw.wow64),
    brands: brands(uaDataRaw.brands),
    fullVersionList: brands(uaDataRaw.fullVersionList),
  };
  const osAsli = osAsliDari(uaData);
  const koneksi = obj(d.koneksi);
  const baterai = obj(d.baterai);
  const locale = obj(d.locale);
  const penyimpanan = obj(d.penyimpanan);
  const gps = obj(d.gps);
  const detail = {
    t: now.toISOString(),
    // Jaringan & lokasi perkiraan IP (server/Cloudflare)
    ip,
    ipv4: ip.includes(':') ? '' : ip,
    ipv6: ip.includes(':') ? ip : '',
    kota: cf.city || '',
    wilayah: cf.region || '',
    kodeWilayah: cf.regionCode || '',
    country: cf.country || '',
    benua: cf.continent || '',
    kodePos: cf.postalCode || '',
    metroCode: cf.metroCode || '',
    latIp: str(cf.latitude, 30),
    longIp: str(cf.longitude, 30),
    isp: cf.asOrganization || '',
    asn: cf.asn ? 'AS' + cf.asn : '',
    zonaWaktuCf: cf.timezone || '',
    colo: cf.colo || '',
    protokolHttp: cf.httpProtocol || '',
    versiTls: cf.tlsVersion || '',
    cipherTls: cf.tlsCipher || '',
    // GPS presisi hanya bila pengunjung mengizinkan pop-up browser.
    gps: gps.status ? {
      status: str(gps.status, 30),
      lat: numSigned(gps.lat, 90),
      long: numSigned(gps.long, 180),
      akurasiMeter: num(gps.akurasiMeter, 1000000),
      ketinggian: numSigned(gps.ketinggian, 100000),
      akurasiKetinggian: num(gps.akurasiKetinggian, 100000),
      arahDerajat: num(gps.arahDerajat, 360),
      kecepatanMps: num(gps.kecepatanMps, 10000),
      waktu: str(gps.waktu, 40),
    } : null,
    // Device & OS
    device,
    os: osAsli || os,
    osUa: os,
    osAsli,
    model: uaData.model,
    platformNavigator: str(d.platformNavigator, 60),
    uaData,
    intiCpu: num(d.intiCpu, 256),
    ram: num(d.ram, 1024),
    gpuVendor: str(d.gpuVendor, 160),
    gpuRenderer: str(d.gpuRenderer, 200),
    sentuh: num(d.sentuh, 100),
    // Browser
    browser,
    vendor: str(d.vendor, 80),
    bahasa: str(d.bahasa, 20),
    daftarBahasa: arrStr(d.daftarBahasa),
    bahasaHeader: str(request.headers.get('accept-language') || '', 200),
    zonaWaktu: str(d.zonaWaktu, 60) || cf.timezone || '',
    offsetUtcMenit: numSigned(d.offsetUtcMenit, 2000),
    locale: {
      locale: str(locale.locale, 40),
      kalender: str(locale.kalender, 40),
      sistemAngka: str(locale.sistemAngka, 40),
      siklusJam: str(locale.siklusJam, 10),
    },
    cookieAktif: bool(d.cookieAktif),
    pdfViewer: bool(d.pdfViewer),
    javaAktif: bool(d.javaAktif),
    serviceWorker: bool(d.serviceWorker),
    online: bool(d.online),
    // Layar & jendela
    layar: str(d.layar, 20),
    layarTersedia: str(d.layarTersedia, 20),
    jendela: str(d.jendela, 20),
    dpr: num(d.dpr, 10),
    orientasi: str(d.orientasi, 40),
    sudutOrientasi: numSigned(d.sudutOrientasi, 360),
    kedalamanWarna: num(d.kedalamanWarna, 128),
    kedalamanPiksel: num(d.kedalamanPiksel, 128),
    pointer: str(d.pointer, 40),
    hover: str(d.hover, 20),
    tema: str(d.tema, 20),
    kurangiGerak: bool(d.kurangiGerak),
    kontras: str(d.kontras, 20),
    // Koneksi & baterai & penyimpanan
    koneksi: d.koneksi ? {
      tipe: str(koneksi.tipe, 10),
      mbps: num(koneksi.mbps, 10000),
      rttMs: num(koneksi.rttMs, 100000),
      hematData: bool(koneksi.hematData),
      jenis: str(koneksi.jenis, 30),
    } : null,
    baterai: d.baterai ? {
      status: str(baterai.status, 30) || (adaPersen(baterai) ? 'tersedia' : 'tidak tersedia'),
      persen: num(baterai.persen, 100),
      mengisi: bool(baterai.mengisi),
      waktuIsiDetik: num(baterai.waktuIsiDetik, 10000000),
      waktuKosongDetik: num(baterai.waktuKosongDetik, 10000000),
    } : null,
    penyimpanan: d.penyimpanan ? {
      kuotaByte: num(penyimpanan.kuotaByte, 1e15),
      terpakaiByte: num(penyimpanan.terpakaiByte, 1e15),
    } : null,
    referer: str(request.headers.get('referer') || '', 300),
    ua: str(ua, 500),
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
