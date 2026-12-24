// Pencatat kunjungan: kirim detail device ke /api/traffic, tampilkan HANYA jumlah trafik.
// Detail pengunjung tidak pernah ditampilkan ke publik; hanya pemilik situs via /admin.
(function () {
  var n = navigator, s = screen;
  var d = {
    layar: s.width + 'x' + s.height,
    jendela: innerWidth + 'x' + innerHeight,
    dpr: devicePixelRatio || 1,
    orientasi: innerHeight >= innerWidth ? 'Portrait' : 'Landscape',
    intiCpu: n.hardwareConcurrency || null,
    ram: n.deviceMemory || null,
    sentuh: n.maxTouchPoints || 0,
    bahasa: n.language || '',
    zonaWaktu: (Intl.DateTimeFormat().resolvedOptions().timeZone) || ''
  };
  var c = n.connection;
  if (c) d.koneksi = { tipe: (c.effectiveType || '').toUpperCase(), mbps: c.downlink || null };
  function kirim() {
    fetch('/api/traffic?p=' + encodeURIComponent(location.pathname), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(d)
    }).then(function (r) { return r.json(); }).then(function (j) {
      document.querySelectorAll('[data-traffic-count]').forEach(function (e) {
        e.textContent = (j.total == null ? 0 : j.total).toLocaleString('id-ID');
      });
    }).catch(function () {
      document.querySelectorAll('[data-traffic-count]').forEach(function (e) { e.textContent = '-'; });
    });
  }
  if (n.getBattery) {
    var selesai = false;
    var batas = setTimeout(function () { if (!selesai) { selesai = true; kirim(); } }, 800);
    n.getBattery().then(function (b) {
      d.baterai = { persen: Math.round(b.level * 100), mengisi: !!b.charging };
      if (!selesai) { selesai = true; clearTimeout(batas); kirim(); }
    }).catch(function () { if (!selesai) { selesai = true; clearTimeout(batas); kirim(); } });
  } else {
    kirim();
  }
})();
