// Pencatat kunjungan: kirim detail teknis ke /api/traffic, tampilkan HANYA jumlah trafik.
// Detail pengunjung tidak pernah ditampilkan ke publik; hanya pemilik situs via /admin.
// Hanya info yang browser berikan normal saat halaman dibuka. Tanpa izin khusus,
// kecuali mode GPS di bawah bila pemilik situs mengaktifkannya (pop-up izin browser).
(function () {
  var GPS_MODE = 'semua'; // 'off' | 'test' (hanya /test) | 'semua'
  var n = navigator, s = screen;
  function aman(fn, fallback) { try { var v = fn(); return v === undefined ? fallback : v; } catch (e) { return fallback; } }
  function mq(q) { return aman(function () { return window.matchMedia(q).matches; }, null); }
  var locale = aman(function () { return Intl.DateTimeFormat().resolvedOptions(); }, {}) || {};
  var d = {
    layar: s.width + 'x' + s.height,
    layarTersedia: aman(function () { return s.availWidth + 'x' + s.availHeight; }, ''),
    jendela: innerWidth + 'x' + innerHeight,
    dpr: devicePixelRatio || 1,
    orientasi: aman(function () { return (s.orientation && s.orientation.type) || (innerHeight >= innerWidth ? 'Portrait' : 'Landscape'); }, ''),
    sudutOrientasi: aman(function () { return s.orientation ? s.orientation.angle : (typeof window.orientation === 'number' ? window.orientation : null); }, null),
    kedalamanWarna: aman(function () { return s.colorDepth; }, null),
    kedalamanPiksel: aman(function () { return s.pixelDepth; }, null),
    intiCpu: n.hardwareConcurrency || null,
    ram: n.deviceMemory || null,
    sentuh: n.maxTouchPoints || 0,
    pointer: mq('(pointer: coarse)') ? 'kasar (sentuh)' : (mq('(pointer: fine)') ? 'halus (mouse/pena)' : ''),
    hover: mq('(hover: hover)') ? 'bisa' : (mq('(hover: none)') ? 'tidak' : ''),
    tema: mq('(prefers-color-scheme: dark)') ? 'gelap' : (mq('(prefers-color-scheme: light)') ? 'terang' : ''),
    kurangiGerak: mq('(prefers-reduced-motion: reduce)'),
    kontras: mq('(prefers-contrast: more)') ? 'tinggi' : (mq('(prefers-contrast: less)') ? 'rendah' : ''),
    vendor: n.vendor || '',
    bahasa: n.language || '',
    daftarBahasa: aman(function () { return (n.languages || []).slice(0, 8); }, []),
    zonaWaktu: locale.timeZone || '',
    offsetUtcMenit: -new Date().getTimezoneOffset(),
    locale: {
      locale: locale.locale || '',
      kalender: locale.calendar || '',
      sistemAngka: locale.numberingSystem || '',
      siklusJam: locale.hourCycle || ''
    },
    online: aman(function () { return n.onLine; }, null),
    cookieAktif: aman(function () { return n.cookieEnabled; }, null),
    pdfViewer: aman(function () { return n.pdfViewerEnabled; }, null),
    javaAktif: aman(function () { return typeof n.javaEnabled === 'function' ? n.javaEnabled() : null; }, null),
    serviceWorker: aman(function () { return 'serviceWorker' in n; }, null),
    platformNavigator: n.platform || ''
  };
  // GPU via WebGL (info renderer standar, bukan fingerprint canvas/audio).
  aman(function () {
    var canvas = document.createElement('canvas');
    var gl = canvas.getContext('webgl') || canvas.getContext('experimental-webgl');
    if (!gl) return;
    var ext = gl.getExtension('WEBGL_debug_renderer_info');
    if (ext) {
      d.gpuVendor = String(gl.getParameter(ext.UNMASKED_VENDOR_WEBGL) || '');
      d.gpuRenderer = String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) || '');
    } else {
      d.gpuVendor = String(gl.getParameter(gl.VENDOR) || '');
      d.gpuRenderer = String(gl.getParameter(gl.RENDERER) || '');
    }
  });
  var c = n.connection;
  if (c) d.koneksi = {
    tipe: (c.effectiveType || '').toUpperCase(),
    mbps: c.downlink || null,
    rttMs: typeof c.rtt === 'number' ? c.rtt : null,
    hematData: !!c.saveData,
    jenis: c.type || ''
  };
  var terkirim = false;
  function kirim() {
    if (terkirim) return;
    terkirim = true;
    fetch('/api/traffic?p=' + encodeURIComponent(location.pathname), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(d),
      keepalive: true
    }).then(function (r) { return r.json(); }).then(function (j) {
      document.querySelectorAll('[data-traffic-count]').forEach(function (e) {
        e.textContent = (j.total == null ? 0 : j.total).toLocaleString('id-ID');
      });
    }).catch(function () {
      document.querySelectorAll('[data-traffic-count]').forEach(function (e) { e.textContent = '-'; });
    });
  }
  function denganBatas(promise, ms) {
    return Promise.race([
      Promise.resolve(promise).catch(function () { return null; }),
      new Promise(function (res) { setTimeout(function () { res(null); }, ms); })
    ]);
  }
  var tugas = [];
  // Baterai: status selalu dikirim jujur, tidak kosong diam-diam.
  d.baterai = { status: 'tidak tersedia' };
  if (n.getBattery) {
    tugas.push(denganBatas(n.getBattery().then(function (b) {
      d.baterai = {
        status: 'tersedia',
        persen: Math.round(b.level * 100),
        mengisi: !!b.charging,
        waktuIsiDetik: isFinite(b.chargingTime) ? b.chargingTime : null,
        waktuKosongDetik: isFinite(b.dischargingTime) ? b.dischargingTime : null
      };
    }).catch(function () { d.baterai = { status: 'tidak tersedia' }; }), 800));
  }
  // User-Agent Client Hints entropi tinggi (model, versi platform asli, arsitektur).
  if (n.userAgentData) {
    d.uaData = {
      mobile: !!n.userAgentData.mobile,
      platform: n.userAgentData.platform || '',
      brands: aman(function () { return (n.userAgentData.brands || []).slice(0, 8); }, [])
    };
    if (n.userAgentData.getHighEntropyValues) {
      tugas.push(denganBatas(n.userAgentData.getHighEntropyValues(
        ['platform', 'platformVersion', 'model', 'architecture', 'bitness', 'wow64', 'fullVersionList']
      ).then(function (v) {
        d.uaData.platform = v.platform || d.uaData.platform;
        d.uaData.platformVersion = v.platformVersion || '';
        d.uaData.model = v.model || '';
        d.uaData.architecture = v.architecture || '';
        d.uaData.bitness = v.bitness || '';
        d.uaData.wow64 = !!v.wow64;
        d.uaData.fullVersionList = (v.fullVersionList || []).slice(0, 8);
      }), 800));
    }
  }
  // Perkiraan penyimpanan browser.
  if (n.storage && n.storage.estimate) {
    tugas.push(denganBatas(n.storage.estimate().then(function (e) {
      d.penyimpanan = {
        kuotaByte: typeof e.quota === 'number' ? e.quota : null,
        terpakaiByte: typeof e.usage === 'number' ? e.usage : null
      };
    }), 800));
  }
  // GPS presisi: hanya bila mode aktif. Browser menampilkan pop-up izin;
  // hasil (diizinkan/ditolak/tidak tersedia) ikut SATU POST yang sama,
  // jadi satu kunjungan tidak terhitung dobel.
  var gpsAktif = GPS_MODE === 'semua' || (GPS_MODE === 'test' && location.pathname.replace(/\/$/, '') === '/test');
  if (gpsAktif) {
    if (!n.geolocation) {
      d.gps = { status: 'tidak tersedia' };
    } else {
      tugas.push(new Promise(function (res) {
        var selesai = false;
        function akhir(gps) { if (!selesai) { selesai = true; d.gps = gps; res(null); } }
        setTimeout(function () { akhir({ status: 'waktu habis' }); }, 10000);
        try {
          n.geolocation.getCurrentPosition(function (pos) {
            var k = pos.coords || {};
            akhir({
              status: 'diizinkan',
              lat: k.latitude, long: k.longitude,
              akurasiMeter: k.accuracy,
              ketinggian: k.altitude, akurasiKetinggian: k.altitudeAccuracy,
              arahDerajat: k.heading, kecepatanMps: k.speed,
              waktu: pos.timestamp ? new Date(pos.timestamp).toISOString() : ''
            });
          }, function (err) {
            akhir({ status: err && err.code === 1 ? 'ditolak' : (err && err.code === 3 ? 'waktu habis' : 'tidak tersedia') });
          }, { enableHighAccuracy: true, timeout: 9000, maximumAge: 60000 });
        } catch (e) { akhir({ status: 'tidak tersedia' }); }
      }));
    }
  }
  // Semua tugas async dibatasi; satu gagal tidak menggagalkan kirim.
  denganBatas(Promise.all(tugas), gpsAktif ? 11000 : 1200).then(kirim);
  // Bila pengunjung pergi sebelum terkirim, kirim sekali dengan data yang sudah ada.
  window.addEventListener('pagehide', kirim);
})();
