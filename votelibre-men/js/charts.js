/* ==========================================================================
   charts.js — moteur de graphiques & statistiques (Chart.js)
   Reçoit des données du backend via VL.charts.update({labels, votes, history, participants})
   ========================================================================== */
(function () {
  const $ = VL.ui.$;
  const THEMES = {
    institutionnel: { colors: ['#1B5E20', '#C62828', '#D4AF37', '#4CAF50', '#0D3311'], grid: '#dbe5db', text: '#1a1a1a', bg: '#ffffff' },
    dore:           { colors: ['#D4AF37', '#8B1A1A', '#1B5E20', '#B8860B', '#5C4700'], grid: '#ecdfb8', text: '#3d2f00', bg: '#fffaf0' },
    contraste:      { colors: ['#4CAF50', '#EF5350', '#FFD54F', '#64B5F6', '#BA68C8'], grid: '#3a3a3a', text: '#f5f5f5', bg: '#1f1f1f' },
    pastel:         { colors: ['#81C784', '#EF9A9A', '#FFE082', '#90CAF9', '#CE93D8'], grid: '#eceeec', text: '#3a3a3a', bg: '#fdfdfb' }
  };
  let data = { labels: [], votes: [], history: [], participants: 1 };
  let themeName = 'institutionnel', type = 'bar', main = null, spark = null, demo = null;

  if (window.Chart) {
    if (window.ChartDataLabels) Chart.register(ChartDataLabels);
    Chart.defaults.font.family = "'Inter', sans-serif";
  }

  /** Palette effective : en mode sombre, texte clair et fond transparent (sauf thème "contraste") */
  function palette() {
    const t = Object.assign({}, THEMES[themeName]);
    if (VL.theme.isDark() && themeName !== 'contraste') { t.text = '#e5ece6'; t.grid = '#33423a'; t.bg = 'transparent'; }
    return t;
  }
  const total = () => data.votes.reduce((a, b) => a + b, 0);
  const pct = v => Math.round(v / (total() || 1) * 100);

  function render() {
    if (!window.Chart || !data.labels.length) return;
    const th = palette(), showLabels = $('#toggleLabels').checked, showPct = $('#togglePercent').checked, showGrid = $('#toggleGrid').checked;
    $('#chartWrap').style.background = th.bg;
    const labels = data.labels.map((l, i) => showPct ? l + ' (' + pct(data.votes[i]) + '%)' : l);
    const round = type === 'pie' || type === 'doughnut';
    const dl = { display: showLabels, color: round ? '#fff' : th.text, font: { weight: '700', size: 11 }, formatter: v => showPct ? pct(v) + '%' : v };
    const axes = { x: { ticks: { color: th.text }, grid: { display: false } }, y: { beginAtZero: true, ticks: { color: th.text, precision: 0 }, grid: { display: showGrid, color: th.grid } } };
    let cfg;
    if (type === 'trend') {
      cfg = { type: 'line', data: { labels: data.history.map((_, i) => 'T-' + (data.history.length - i - 1)),
        datasets: data.labels.map((l, i) => ({ label: l, data: data.history.map(h => h[i]), borderColor: th.colors[i % 5], backgroundColor: th.colors[i % 5] + '33', tension: .35, fill: true, pointRadius: 3 })) },
        options: { plugins: { legend: { position: 'bottom', labels: { color: th.text } }, datalabels: { display: false } }, scales: { x: { ticks: { color: th.text }, grid: { display: showGrid, color: th.grid } }, y: axes.y } } };
    } else if (type === 'radar') {
      cfg = { type: 'radar', data: { labels, datasets: [{ label: VL.t('chart.votes'), data: data.votes, backgroundColor: th.colors[0] + '44', borderColor: th.colors[0], pointBackgroundColor: th.colors }] },
        options: { plugins: { legend: { display: false }, datalabels: dl }, scales: { r: { ticks: { color: th.text, backdropColor: 'transparent', precision: 0 }, grid: { color: th.grid }, angleLines: { color: th.grid }, pointLabels: { color: th.text } } } } };
    } else if (type === 'bar') {
      cfg = { type: 'bar', data: { labels, datasets: [{ label: VL.t('chart.votes'), data: data.votes, backgroundColor: th.colors, borderRadius: 8, maxBarThickness: 70 }] },
        options: { plugins: { legend: { display: false }, datalabels: Object.assign({}, dl, { anchor: 'end', align: 'top', color: th.text }) }, scales: axes } };
    } else {
      cfg = { type, data: { labels, datasets: [{ data: data.votes, backgroundColor: th.colors, borderWidth: 2, borderColor: VL.theme.isDark() ? '#1b241f' : '#fff' }] },
        options: { plugins: { legend: { position: 'bottom', labels: { color: th.text } }, datalabels: dl } } };
    }
    cfg.options.responsive = true; cfg.options.maintainAspectRatio = false;
    if (main) main.destroy();
    main = new Chart($('#liveChart').getContext('2d'), cfg);
    stats(th);
  }

  function stats(th) {
    const tot = total(), rate = Math.min(100, Math.round(tot / (data.participants || 1) * 100)), q = VL.config.QUORUM;
    $('#gaugeRing').style.background = 'conic-gradient(' + th.colors[0] + ' 0% ' + rate + '%, ' + (VL.theme.isDark() ? '#33423a' : '#e6ebe6') + ' ' + rate + '% 100%)';
    $('#gaugeValue').textContent = $('#liveParticipation').textContent = rate + '%';
    $('#quorumBar').style.width = rate + '%';
    $('#quorumTxt').textContent = rate + '% ' + VL.t(rate >= q ? 'live.q.ok' : 'live.q.ko');
    $('#quorumNote').innerHTML = '<i class="fas fa-info-circle"></i> ' + VL.t(rate >= q ? 'live.q.ok_note' : 'live.q.ko_note');
    const mi = data.votes.indexOf(Math.max.apply(null, data.votes));
    $('#leaderChoice').textContent = tot ? data.labels[mi] : '—';
    $('#leaderPct').textContent = pct(data.votes[mi] || 0) + '%';
    $('#liveVotes').textContent = $('#liveVoters').textContent = tot;
    const totals = data.history.map(h => h.reduce((a, b) => a + b, 0));
    if (spark) spark.destroy();
    spark = new Chart($('#sparkline').getContext('2d'), { type: 'line',
      data: { labels: totals.map((_, i) => i), datasets: [{ data: totals, borderColor: th.colors[0], backgroundColor: th.colors[0] + '22', fill: true, tension: .4, pointRadius: 0, borderWidth: 2 }] },
      options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false }, tooltip: { enabled: false }, datalabels: { display: false } }, scales: { x: { display: false }, y: { display: false } } } });
  }

  /** Graphique de démonstration de la page d'accueil */
  function renderDemo(kind) {
    if (!window.Chart) return; kind = kind || 'bar';
    const dark = VL.theme.isDark(), txt = dark ? '#e5ece6' : '#1a1a1a';
    if (demo) demo.destroy();
    demo = new Chart($('#demoChart1').getContext('2d'), { type: kind,
      data: { labels: ['A', 'B', 'C'].map(x => VL.t('demo.option') + ' ' + x), datasets: [{ label: VL.t('chart.votes'), data: [45, 30, 25], backgroundColor: ['#0d5c2f', '#15803d', '#c41e3a'], borderRadius: 8, borderWidth: 0 }] },
      options: { responsive: true, maintainAspectRatio: false,
        plugins: { legend: { display: kind === 'doughnut', position: 'bottom', labels: { color: txt } }, datalabels: { color: kind === 'bar' ? txt : '#fff', anchor: kind === 'bar' ? 'end' : 'center', align: kind === 'bar' ? 'top' : 'center', font: { weight: '700' } } },
        scales: kind === 'bar' ? { y: { beginAtZero: true, grid: { display: false }, ticks: { color: txt } }, x: { grid: { display: false }, ticks: { color: txt } } } : {} } });
  }

  function init() {
    VL.ui.$$('.chart-tab[data-type]').forEach(b => b.addEventListener('click', () => {
      type = b.dataset.type; VL.ui.$$('.chart-tab[data-type]').forEach(t => t.classList.toggle('active', t === b)); render();
    }));
    VL.ui.$$('[data-chart-theme]').forEach(b => b.addEventListener('click', () => {
      themeName = b.dataset.chartTheme; VL.ui.$$('[data-chart-theme]').forEach(t => t.classList.toggle('active', t === b)); render();
    }));
    ['toggleLabels', 'togglePercent', 'toggleGrid'].forEach(id => $('#' + id).addEventListener('change', render));
    let demoKind = 'bar';
    VL.ui.$$('[data-demo-chart]').forEach(b => b.addEventListener('click', () => {
      demoKind = b.dataset.demoChart; VL.ui.$$('[data-demo-chart]').forEach(t => t.classList.toggle('active', t === b)); renderDemo(demoKind);
    }));
    renderDemo(demoKind);
    document.addEventListener('vl:themechange', () => { renderDemo(demoKind); if (data.labels.length) render(); });
    document.addEventListener('vl:langchange', () => { renderDemo(demoKind); if (data.labels.length) render(); });
  }

  VL.charts = { init, render, update(d) { data = d; render(); }, get data() { return data; } };
})();
