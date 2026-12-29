/* ==========================================================================
   RewriteAtlas · 重写地图 — 交互逻辑
   纯原生 JS，无依赖、无构建。数据来自 assets/js/data.js（window.ATLAS_DATA）
   ========================================================================== */
(function () {
  'use strict';

  var D = window.ATLAS_DATA;
  var PROJECTS = D.projects;
  var CATS = D.categories;
  var CAT_MAP = {};
  CATS.forEach(function (c) { CAT_MAP[c.id] = c; });
  var BY_ID = {};
  PROJECTS.forEach(function (p) { BY_ID[p.id] = p; });

  var LANG_COLORS = {
    'Rust': '#d9612f', 'Go': '#12a5c4', 'Zig': '#e8a020', 'Swift': '#f05138',
    'TypeScript': '#3b82c4', 'JavaScript': '#d7a52b', 'C#': '#8b5cc7', 'C++': '#4f7fd6',
    'Java': '#d9822b', 'Python': '#4b8bbe', 'Dart': '#12b3c6', 'Clojure': '#5a7bd8',
    'C': '#6a7f96', 'GDScript': '#3f8fb8', 'Vala': '#5f8d7a', 'Pascal': '#7f8f3a'
  };
  var PLATFORM_ORDER = ['mac', 'win', 'linux', 'web', 'ios', 'android'];
  var FAV_KEY = 'rewrite-atlas:favs';
  var THEME_KEY = 'rewrite-atlas:theme';

  /* ---------- 小工具 ---------- */
  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function icon(name, cls) { return '<svg class="ic ' + (cls || '') + '" aria-hidden="true"><use href="#i-' + name + '"/></svg>'; }
  function langColor(l) { return LANG_COLORS[l] || '#8b8398'; }
  function fmtStars(n) {
    if (!n) return '—';
    if (n >= 1000) return (n / 1000).toFixed(n >= 10000 ? 1 : 2).replace(/\.0+$/, '') + 'k';
    return String(n);
  }
  function platformNames(p) {
    return (p.platforms || []).map(function (k) { return D.platforms[k] || k; }).join(' / ');
  }

  /* ---------- 状态 ---------- */
  var state = {
    view: 'grid', q: '', cat: 'all', lang: 'all', plat: 'all',
    sort: 'stars', favOnly: false, tableQ: '', p: null
  };
  var favs = [];
  try { favs = JSON.parse(localStorage.getItem(FAV_KEY) || '[]') || []; } catch (e) { favs = []; }
  function isFav(id) { return favs.indexOf(id) !== -1; }
  function saveFavs() { try { localStorage.setItem(FAV_KEY, JSON.stringify(favs)); } catch (e) {} }

  /* ---------- 主题 ---------- */
  var themeBtn = $('#themeToggle');
  var metaTheme = $('#metaTheme');
  function applyTheme(t) {
    document.documentElement.setAttribute('data-theme', t);
    if (metaTheme) metaTheme.setAttribute('content', t === 'dark' ? '#100d16' : '#f4f2f8');
    try { localStorage.setItem(THEME_KEY, t); } catch (e) {}
  }
  (function initTheme() {
    var saved = null;
    try { saved = localStorage.getItem(THEME_KEY); } catch (e) {}
    applyTheme(saved === 'dark' || saved === 'light' ? saved : (document.documentElement.getAttribute('data-theme') || 'light'));
  })();
  if (themeBtn) themeBtn.addEventListener('click', function () {
    applyTheme(document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark');
  });

  /* ---------- Toast ---------- */
  var toastEl = $('#toast');
  var toastTimer = null;
  function toast(msg) {
    if (!toastEl) return;
    toastEl.textContent = msg;
    toastEl.classList.add('is-show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.classList.remove('is-show'); }, 2200);
  }

  /* ---------- Hero：统计 / 快捷搜索 / 滚轮 ---------- */
  function renderStats() {
    var el = $('#stats');
    if (!el) return;
    var langs = {}, cats = {};
    PROJECTS.forEach(function (p) { langs[p.langKey] = 1; cats[p.cat] = 1; });
    var openPct = Math.round(PROJECTS.filter(function (p) { return p.open === 'open'; }).length / PROJECTS.length * 100);
    var items = [
      { n: PROJECTS.length, unit: '个', label: '开源替代方案' },
      { n: openPct, unit: '%', label: '开源免费 · 逐条核对' },
      { n: Object.keys(langs).length, unit: '种', label: '编程语言 / 技术栈' },
      { n: Object.keys(cats).length, unit: '类', label: '软件使用场景' }
    ];
    el.innerHTML = items.map(function (it) {
      return '<div class="stat"><b>' + it.n + '<i>' + it.unit + '</i></b><span>' + esc(it.label) + '</span></div>';
    }).join('');
  }

  function renderHeroQuick() {
    var el = $('#heroQuick');
    if (!el) return;
    var terms = ['WPS', 'DataGrip', 'VS Code', 'Raycast', 'iTerm2', 'Lightroom', 'Clash Verge', '鼠须管', 'CleanShot X', 'Docker Desktop', 'Photoshop', 'Xmind', 'WinSCP', 'Notion'];
    el.innerHTML = '<span class="qlabel">试试搜</span>' + terms.map(function (t) {
      return '<button class="quick-chip" type="button" data-q="' + esc(t) + '">' + esc(t) + '</button>';
    }).join('');
    el.addEventListener('click', function (e) {
      var b = e.target.closest('.quick-chip');
      if (!b) return;
      setQuery(b.getAttribute('data-q'));
      switchView('grid', true);
      scrollToCatalog();
    });
  }

  function initTicker() {
    var pairs = [
      ['wordcraft', 'WPS 文字'], ['dbx', 'DataGrip'], ['winc', 'Zed'], ['ghostty', 'iTerm2'],
      ['gimp', 'Photoshop'], ['krita', 'Photoshop'], ['freeplane', 'Xmind'], ['tabby', 'WinSCP'],
      ['rapidraw', 'Lightroom'], ['immich', 'Google Photos'], ['qingjian', '鼠须管'], ['openidea', 'IntelliJ IDEA'],
      ['cantabox', 'Clash Verge'], ['macshot', 'CleanShot X'], ['arke', '资源管理器'], ['tinycast', 'Raycast']
    ];
    var fromTrack = $('#tickFrom .ticker-track');
    var toTrack = $('#tickTo .ticker-track');
    if (!fromTrack || !toTrack) return;
    var fromHtml = '', toHtml = '';
    pairs.forEach(function (pair) {
      var p = BY_ID[pair[0]];
      if (!p) return;
      var item = '<div class="t-item"><span>' + esc(pair[1]) + '</span></div>';
      var itemTo = '<div class="t-item"><i style="background:' + langColor(p.langKey) + '"></i>' + esc(p.name) + '</div>';
      fromHtml += item;
      toHtml += itemTo;
    });
    fromTrack.innerHTML = fromHtml + fromHtml;
    toTrack.innerHTML = toHtml + toHtml;
  }

  /* ---------- 筛选数据 ---------- */
  function baseFiltered() {
    var q = state.q.trim().toLowerCase();
    var terms = q ? q.split(/\s+/) : [];
    return PROJECTS.filter(function (p) {
      if (state.cat !== 'all' && p.cat !== state.cat) return false;
      if (state.lang !== 'all' && p.langKey !== state.lang) return false;
      if (state.plat !== 'all' && (p.platforms || []).indexOf(state.plat) === -1) return false;
      if (state.favOnly && !isFav(p.id)) return false;
      if (terms.length) {
        var hay = [p.name, p.tag, p.desc, p.lang, p.langKey, p.license, p.repo, p.site,
          (p.repl || []).join(' '), (p.hl || []).join(' '), (CAT_MAP[p.cat] || {}).name].join(' ').toLowerCase();
        for (var i = 0; i < terms.length; i++) {
          if (hay.indexOf(terms[i]) === -1) return false;
        }
      }
      return true;
    });
  }

  function sortProjects(list) {
    var arr = list.slice();
    if (state.sort === 'name') {
      arr.sort(function (a, b) { return a.name.localeCompare(b.name, 'zh-Hans-CN'); });
    } else if (state.sort === 'stars') {
      arr.sort(function (a, b) { return (b.stars || 0) - (a.stars || 0); });
    } else {
      arr.sort(function (a, b) { return (b.stars || 0) - (a.stars || 0); });
    }
    return arr;
  }

  /* ---------- 筛选 UI ---------- */
  function renderChips() {
    var el = $('#catChips');
    if (!el) return;
    var counts = { all: PROJECTS.length };
    CATS.forEach(function (c) { counts[c.id] = 0; });
    PROJECTS.forEach(function (p) { counts[p.cat] = (counts[p.cat] || 0) + 1; });
    var html = '<button class="chip' + (state.cat === 'all' ? ' is-active' : '') + '" type="button" data-cat="all">' + icon('spark') + '全部<span class="n">' + counts.all + '</span></button>';
    CATS.forEach(function (c) {
      html += '<button class="chip' + (state.cat === c.id ? ' is-active' : '') + '" type="button" data-cat="' + c.id + '">' +
        icon(c.icon) + esc(c.name) + '<span class="n">' + (counts[c.id] || 0) + '</span></button>';
    });
    el.innerHTML = html;
  }

  function populateSelects() {
    var langSel = $('#selLang');
    var platSel = $('#selPlatform');
    if (langSel) {
      var langCount = {};
      PROJECTS.forEach(function (p) { langCount[p.langKey] = (langCount[p.langKey] || 0) + 1; });
      var langs = Object.keys(langCount).sort(function (a, b) { return langCount[b] - langCount[a]; });
      langSel.innerHTML = '<option value="all">全部语言</option>' + langs.map(function (l) {
        return '<option value="' + esc(l) + '">' + esc(l) + ' (' + langCount[l] + ')</option>';
      }).join('');
    }
    if (platSel) {
      platSel.innerHTML = '<option value="all">全部平台</option>' + PLATFORM_ORDER.filter(function (k) {
        return PROJECTS.some(function (p) { return (p.platforms || []).indexOf(k) !== -1; });
      }).map(function (k) {
        return '<option value="' + k + '">' + esc(D.platforms[k]) + '</option>';
      }).join('');
    }
  }

  function syncControls() {
    $$('#catChips .chip').forEach(function (c) {
      c.classList.toggle('is-active', c.getAttribute('data-cat') === state.cat);
    });
    if ($('#selLang')) $('#selLang').value = state.lang;
    if ($('#selPlatform')) $('#selPlatform').value = state.plat;
    if ($('#selSort')) $('#selSort').value = state.sort;
    if ($('#tgFav')) $('#tgFav').setAttribute('aria-pressed', String(state.favOnly));
    if ($('#heroSearch') && $('#heroSearch').value !== state.q) $('#heroSearch').value = state.q;
    if ($('#filterSearch') && $('#filterSearch').value !== state.q) $('#filterSearch').value = state.q;
  }

  /* ---------- 卡片 ---------- */
  function cardHTML(p, idx) {
    var closed = p.open === 'closed';
    var lc = langColor(p.langKey);
    var repl = (p.repl || []).slice(0, 3).map(function (r) {
      return '<span class="from-chip">' + esc(r) + '</span>';
    }).join('');
    if ((p.repl || []).length > 3) repl += '<span class="from-chip">+' + (p.repl.length - 3) + '</span>';
    return '' +
      '<article class="card' + (isFav(p.id) ? ' is-fav' : '') + '" style="--lang-c:' + lc + ';--lc:' + lc + ';--d:' + (idx % 12) + '" data-id="' + p.id + '">' +
        '<div class="card-top">' +
          '<span class="cat-tag">' + icon((CAT_MAP[p.cat] || {}).icon || 'spark') + esc((CAT_MAP[p.cat] || {}).name || '') + '</span>' +
          '<span class="card-stars">' + icon('star') + fmtStars(p.stars) + '</span>' +
        '</div>' +
        '<h3><button class="card-open" type="button" data-open="' + p.id + '">' + esc(p.name) + '</button></h3>' +
        '<p class="card-tagline">' + esc(p.tag) + '</p>' +
        '<div class="card-repl"><span class="repl-label">替代</span>' + repl + '</div>' +
        '<p class="card-desc">' + esc(p.desc) + '</p>' +
        '<div class="card-foot">' +
          '<span class="lang-pill"><i></i>' + esc(p.langKey) + '</span>' +
          '<span class="lic' + (closed ? ' is-closed' : '') + '" title="' + esc(p.license) + '">' + esc(p.license) + '</span>' +
          '<button class="fav-btn' + (isFav(p.id) ? ' is-fav' : '') + '" type="button" data-fav="' + p.id + '" aria-label="' + (isFav(p.id) ? '取消收藏 ' : '收藏 ') + esc(p.name) + '" aria-pressed="' + isFav(p.id) + '">' + icon('star') + '</button>' +
        '</div>' +
      '</article>';
  }

  function summaryHTML(count) {
    var parts = ['显示 <strong>' + count + '</strong> / ' + PROJECTS.length + ' 个方案'];
    if (state.q.trim()) parts.push('搜索 <q>' + esc(state.q.trim()) + '</q>');
    if (state.cat !== 'all') parts.push('类别「' + esc((CAT_MAP[state.cat] || {}).name || '') + '」');
    if (state.lang !== 'all') parts.push('语言 ' + esc(state.lang));
    if (state.plat !== 'all') parts.push('平台 ' + esc(D.platforms[state.plat] || state.plat));
    if (state.favOnly) parts.push('我的清单');
    return parts.join(' · ');
  }

  function renderGrid() {
    var grid = $('#cardGrid');
    var empty = $('#emptyState');
    if (!grid) return;
    var list = sortProjects(baseFiltered());
    grid.innerHTML = list.map(cardHTML).join('');
    grid.hidden = list.length === 0;
    if (empty) empty.hidden = list.length !== 0;
    if ($('#resultSummary')) $('#resultSummary').innerHTML = summaryHTML(list.length);
    if ($('#countGrid')) $('#countGrid').textContent = String(list.length);
    var favCount = $('#favCount');
    if (favCount) favCount.textContent = String(favs.length);
    var exportBtn = $('#exportBtn');
    if (exportBtn) exportBtn.hidden = !(state.favOnly && favs.length > 0);
    syncURL();
  }

  /* ---------- 关系表 ---------- */
  var tableBody, relTable;
  function tableRowHTML(p) {
    var lc = langColor(p.langKey);
    var from = (p.repl || []).map(function (r) { return '<span>' + esc(r) + '</span>'; }).join('');
    return '<tr data-open="' + p.id + '" tabindex="0" style="--lc:' + lc + '">' +
      '<td><div class="t-from">' + from + '</div></td>' +
      '<td><div class="t-to"><i></i>' + esc(p.name) + '</div></td>' +
      '<td class="t-lang">' + esc(p.langKey) + '</td>' +
      '<td class="t-lic">' + esc(p.license) + '</td>' +
      '<td class="num">' + fmtStars(p.stars) + '</td>' +
    '</tr>';
  }
  function renderTable() {
    if (!tableBody) return;
    var q = state.tableQ.trim().toLowerCase();
    var terms = q ? q.split(/\s+/) : [];
    var list = PROJECTS.filter(function (p) {
      if (!terms.length) return true;
      var hay = [p.name, p.tag, p.lang, p.langKey, p.license, (p.repl || []).join(' '), (CAT_MAP[p.cat] || {}).name, p.desc].join(' ').toLowerCase();
      return terms.every(function (t) { return hay.indexOf(t) !== -1; });
    }).sort(function (a, b) { return (b.stars || 0) - (a.stars || 0); });
    if (!list.length) {
      tableBody.innerHTML = '<tr class="table-empty"><td colspan="5">没有匹配「' + esc(state.tableQ) + '」的替换关系，换个关键词试试。</td></tr>';
    } else {
      tableBody.innerHTML = list.map(tableRowHTML).join('');
    }
  }


  /* ---------- 关于：分布图 ---------- */
  function barsHTML(rows, colorFn) {
    var max = 0;
    rows.forEach(function (r) { if (r.count > max) max = r.count; });
    return rows.map(function (r) {
      var pct = max ? Math.round((r.count / max) * 100) : 0;
      var c = colorFn ? colorFn(r.key) : 'var(--accent)';
      return '<div class="bar-row" style="--lc:' + c + '">' +
        '<span class="bar-name"><i></i>' + esc(r.label) + '</span>' +
        '<div class="bar-track"><div class="bar-fill" style="width:' + Math.max(pct, 4) + '%"></div></div>' +
        '<span class="bar-val">' + r.count + '</span>' +
      '</div>';
    }).join('');
  }
  function renderAbout() {
    var langBox = $('#langBars');
    var catBox = $('#catBars');
    if (langBox) {
      var lc = {};
      PROJECTS.forEach(function (p) { lc[p.langKey] = (lc[p.langKey] || 0) + 1; });
      var rows = Object.keys(lc).map(function (k) { return { key: k, label: k, count: lc[k] }; })
        .sort(function (a, b) { return b.count - a.count; });
      langBox.innerHTML = barsHTML(rows, function (k) { return langColor(k); });
    }
    if (catBox) {
      var cc = {};
      PROJECTS.forEach(function (p) { cc[p.cat] = (cc[p.cat] || 0) + 1; });
      var rows2 = CATS.map(function (c) { return { key: c.id, label: c.name, count: cc[c.id] || 0 }; })
        .filter(function (r) { return r.count > 0; })
        .sort(function (a, b) { return b.count - a.count; });
      catBox.innerHTML = barsHTML(rows2, function () { return 'var(--accent)'; });
    }
    if ($('#distTotal')) $('#distTotal').textContent = String(PROJECTS.length);
  }

  /* ---------- 视图切换 ---------- */
  function switchView(view, silent) {
    if (!view) view = 'grid';
    state.view = view;
    $$('.view').forEach(function (v) { v.hidden = v.id !== 'view-' + view; });
    $$('.tab[data-view]').forEach(function (t) {
      var on = t.getAttribute('data-view') === view;
      t.classList.toggle('is-active', on);
      t.setAttribute('aria-selected', String(on));
    });
    var map = { grid: 'grid', table: 'table', about: 'about' };
    $$('.topnav-link').forEach(function (l) {
      l.classList.toggle('is-active', l.getAttribute('data-goto') === map[view]);
    });
    if (view === 'since') { /* noop */ }
    if (!silent) syncURL();
  }
  function gView(view) {
    var v = view === 'grid' ? 'grid' : view;
    switchView(v);
    scrollToCatalog();
  }
  function scrollToCatalog() {
    var bar = $('#viewbar');
    if (!bar) return;
    var top = bar.getBoundingClientRect().top + window.pageYOffset - (parseInt(getComputedStyle(document.documentElement).getPropertyValue('--topbar-h'), 10) || 64);
    if (window.pageYOffset > top - 4 || window.pageYOffset < top - 400) {
      window.scrollTo({ top: Math.max(top, 0), behavior: 'smooth' });
    }
  }

  /* ---------- 搜索 ---------- */
  var debounceTimer = null;
  function setQuery(q, from) {
    state.q = q || '';
    if (state.view !== 'grid') switchView('grid');
    if (from !== 'hero' && $('#heroSearch')) $('#heroSearch').value = state.q;
    if (from !== 'filter' && $('#filterSearch')) $('#filterSearch').value = state.q;
    clearTimeout(debounceTimer);
    debounceTimer = setTimeout(function () { state.p = null; renderGrid(); }, 90);
  }

  /* ---------- 收藏 ---------- */
  function syncFavUI() {
    var c = $('#favCount');
    if (c) c.textContent = String(favs.length);
    $$('[data-fav]').forEach(function (b) {
      var id = b.getAttribute('data-fav');
      var on = isFav(id);
      b.classList.toggle('is-fav', on);
      b.setAttribute('aria-pressed', String(on));
      if (b.classList.contains('fav-btn')) {
        var p = BY_ID[id];
        b.setAttribute('aria-label', (on ? '取消收藏 ' : '收藏 ') + (p ? p.name : ''));
      }
      if (b.closest('.card')) b.closest('.card').classList.toggle('is-fav', on);
    });
  }
  function toggleFav(id) {
    var i = favs.indexOf(id);
    var p = BY_ID[id];
    if (i === -1) { favs.push(id); toast('已收藏 ' + (p ? p.name : '') + ' · 共 ' + favs.length + ' 个'); }
    else { favs.splice(i, 1); toast('已取消收藏 ' + (p ? p.name : '')); }
    saveFavs();
    syncFavUI();
    if (state.favOnly) {
      renderGrid();
      if ($('#exportBtn')) $('#exportBtn').hidden = !favs.length;
      if (!$('#drawer').hidden && state.p === id) closeDrawer();
    }
  }

  /* ---------- 导出 Markdown ---------- */
  function exportMarkdown() {
    var list = PROJECTS.filter(function (p) { return isFav(p.id); });
    if (!list.length) { toast('还没有收藏任何方案'); return; }
    var lines = [];
    lines.push('# 我的替换清单 · 重写地图 RewriteAtlas');
    lines.push('');
    lines.push('> 导出于 ' + new Date().toLocaleString('zh-CN') + ' ｜ 共 ' + list.length + ' 项 ｜ 数据快照 ' + D.meta.dataDate);
    lines.push('');
    lines.push('| 想换掉 | 改用 | 语言 | 许可 | 链接 |');
    lines.push('| --- | --- | --- | --- | --- |');
    list.forEach(function (p) {
      var link = p.repo ? 'https://github.com/' + p.repo : (p.site || '');
      lines.push('| ' + (p.repl || []).join(' / ') + ' | ' + p.name + ' | ' + p.lang + ' | ' + p.license + ' | ' + link + ' |');
    });
    lines.push('');
    lines.push('整理自「重写地图 · RewriteAtlas」· 数据快照 ' + D.meta.dataDate);
    var md = lines.join('\n');
    try {
      var blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
      var a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'rewrite-atlas-我的替换清单.md';
      document.body.appendChild(a);
      a.click();
      setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
      toast('已导出 ' + list.length + ' 项到 Markdown 文件');
    } catch (e) { toast('导出失败，请检查浏览器权限'); }
  }

  /* ---------- 详情抽屉 ---------- */
  var drawer = $('#drawer');
  var scrim = $('#scrim');
  var lastFocus = null;
  var drawerOpen = false;

  function relatedFor(p) {
    var tokens = (p.repl || []).map(function (r) { return r.toLowerCase(); });
    function sharesRepl(o) {
      var r2 = (o.repl || []).map(function (r) { return r.toLowerCase(); });
      return tokens.some(function (t) {
        return r2.some(function (u) { return u === t || u.indexOf(t) !== -1 || t.indexOf(u) !== -1; });
      });
    }
    var scored = PROJECTS.filter(function (o) { return o.id !== p.id; }).map(function (o) {
      var s = 0;
      if (sharesRepl(o)) s += 100;
      if (o.cat === p.cat) s += 20;
      if (o.langKey === p.langKey) s += 5;
      s += Math.log10((o.stars || 0) + 1);
      if (o.open !== 'open' && p.open === 'open') s -= 15;
      return { o: o, s: s };
    }).sort(function (a, b) { return b.s - a.s; });
    return scored.slice(0, 4).map(function (x) { return x.o; });
  }

  function drawerHTML(p) {
    var closed = p.open === 'closed';
    var cat = CAT_MAP[p.cat] || { name: '', icon: 'spark' };
    var lc = langColor(p.langKey);
    var kicker = '<span class="cat-tag">' + icon(cat.icon) + esc(cat.name) + '</span>';
    var flow = '<div class="d-flow" style="--lc:' + lc + '">' +
      '<div class="d-flow-line"><span class="lbl">替代</span><div class="chips">' +
        (p.repl || []).map(function (r) { return '<span class="from-chip">' + esc(r) + '</span>'; }).join('') +
      '</div></div>' +
      '<div class="d-flow-arrow">' + icon('arrow') + '</div>' +
      '<div class="d-flow-line"><span class="lbl">现在</span><span class="to-name">' + esc(p.name) + '</span></div>' +
    '</div>';
    var hl = (p.hl && p.hl.length) ? '<ul class="d-hl">' + p.hl.map(function (h) {
      return '<li>' + icon('check') + '<span>' + esc(h) + '</span></li>';
    }).join('') + '</ul>' : '';
    var meta = '<div class="d-meta">' +
      '<div><span class="k">语言 / 技术栈</span><span class="v">' + esc(p.lang) + '</span></div>' +
      '<div><span class="k">开源协议</span><span class="v' + (closed ? ' closed' : '') + '">' + esc(p.license) + '</span></div>' +
      '<div><span class="k">GitHub Stars</span><span class="v">' + (p.stars ? fmtStars(p.stars) + '（' + D.meta.dataDate + ' 快照）' : '—') + '</span></div>' +
      '<div><span class="k">支持平台</span><span class="v">' + esc(platformNames(p)) + '</span></div>' +
      '<div><span class="k">定位</span><span class="v">' + esc(p.tag) + '</span></div>' +
    '</div>';
    var note = p.note ? '<div class="d-note">' + icon('info') + '<div>' + esc(p.note) + '</div></div>' : '';
    var fav = isFav(p.id);
    var actions = '<div class="d-actions">' +
      (p.repo ? '<a class="btn-primary" href="https://github.com/' + esc(p.repo) + '" target="_blank" rel="noopener">' + icon('repo') + 'GitHub 仓库</a>' : '') +
      (p.site ? '<a class="btn-outline" href="' + esc(p.site) + '" target="_blank" rel="noopener">' + icon('ext') + '官网 / 下载</a>' : '') +
      '<button class="btn-outline' + (fav ? ' is-fav' : '') + '" type="button" data-fav="' + p.id + '">' + icon('star') + (fav ? '已收藏' : '收藏') + '</button>' +
      '<button class="btn-outline" type="button" data-copy="' + p.id + '">' + icon('link') + '复制链接</button>' +
    '</div>';
    var rel = relatedFor(p);
    var related = rel.length ? '<div class="d-related"><h4>可以一起看</h4><div class="rel-list">' + rel.map(function (o) {
      var ol = langColor(o.langKey);
      return '<button class="rel-item" type="button" data-related="' + o.id + '" style="--lc:' + ol + '">' +
        '<i class="r-dot"></i><span class="r-main"><span class="r-name">' + esc(o.name) + '</span><span class="r-desc">' + esc(o.tag) + ' · 替代 ' + esc((o.repl || [])[0] || '') + '</span></span>' + icon('chev') +
      '</button>';
    }).join('') + '</div></div>' : '';
    return {
      kicker: kicker,
      body: '<h2 class="d-title" id="drawerTitle">' + esc(p.name) + '</h2>' +
        '<p class="d-tagline">' + esc(p.tag) + '</p>' +
        flow +
        '<p class="d-desc">' + esc(p.desc) + '</p>' +
        hl + meta + note + actions + related
    };
  }

  function openDrawer(id) {
    var p = BY_ID[id];
    if (!p) return;
    state.p = id;
    var html = drawerHTML(p);
    $('#drawerKicker').innerHTML = html.kicker;
    $('#drawerBody').innerHTML = html.body;
    if (!drawerOpen) lastFocus = document.activeElement;
    drawerOpen = true;
    drawer.hidden = false;
    scrim.hidden = false;
    document.body.classList.add('no-scroll');
    // 强制回流后再加 class，触发过渡
    void drawer.offsetWidth;
    drawer.classList.add('is-open');
    scrim.classList.add('is-open');
    var inner = drawer.querySelector('.drawer-inner');
    if (inner) inner.scrollTop = 0;
    var closeBtn = $('#drawerClose');
    if (closeBtn) closeBtn.focus({ preventScroll: true });
    syncURL();
  }
  function closeDrawer() {
    if (!drawerOpen) return;
    drawerOpen = false;
    drawer.classList.remove('is-open');
    scrim.classList.remove('is-open');
    document.body.classList.remove('no-scroll');
    state.p = null;
    setTimeout(function () {
      if (!drawerOpen) { drawer.hidden = true; scrim.hidden = true; }
    }, 380);
    if (lastFocus && typeof lastFocus.focus === 'function') {
      try { lastFocus.focus({ preventScroll: true }); } catch (e) {}
    }
    syncURL();
  }
  function copyLink(id) {
    var base = location.href.split('#')[0].split('?')[0];
    var url = base + '?p=' + encodeURIComponent(id);
    function fallback() {
      var ta = document.createElement('textarea');
      ta.value = url; ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select();
      try { document.execCommand('copy'); toast('链接已复制，发给朋友看看吧'); } catch (e) { toast('复制失败，请手动复制地址栏链接'); }
      ta.remove();
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(url).then(function () { toast('链接已复制，发给朋友看看吧'); }, fallback);
    } else fallback();
  }

  /* ---------- URL 同步 ---------- */
  function parseURL() {
    var p = new URLSearchParams(location.search);
    var v = p.get('view');
    state.view = ['grid', 'table', 'about'].indexOf(v) !== -1 ? v : 'grid';
    state.q = p.get('q') || '';
    var cat = p.get('cat'); state.cat = (cat && CAT_MAP[cat]) ? cat : 'all';
    state.lang = p.get('lang') || 'all';
    state.plat = p.get('plat') || 'all';
    state.sort = (['stars', 'name'].indexOf(p.get('sort')) !== -1) ? p.get('sort') : 'stars';
    state.favOnly = p.get('fav') === '1';
    state.tableQ = p.get('tq') || '';
    var pid = p.get('p');
    state.p = (pid && BY_ID[pid]) ? pid : null;
    // 清理不存在的语言 / 平台
    if (state.lang !== 'all' && !PROJECTS.some(function (x) { return x.langKey === state.lang; })) state.lang = 'all';
    if (state.plat !== 'all' && !PROJECTS.some(function (x) { return (x.platforms || []).indexOf(state.plat) !== -1; })) state.plat = 'all';
  }
  function syncURL() {
    var p = new URLSearchParams();
    if (state.view !== 'grid') p.set('view', state.view);
    if (state.q) p.set('q', state.q);
    if (state.cat !== 'all') p.set('cat', state.cat);
    if (state.lang !== 'all') p.set('lang', state.lang);
    if (state.plat !== 'all') p.set('plat', state.plat);
    if (state.sort !== 'stars') p.set('sort', state.sort);
    if (state.favOnly) p.set('fav', '1');
    if (state.tableQ) p.set('tq', state.tableQ);
    if (state.p) p.set('p', state.p);
    var qs = p.toString();
    try { history.replaceState(null, '', qs ? '?' + qs : location.pathname + location.hash); } catch (e) {}
  }

  /* ---------- 事件绑定 ---------- */
  function bind() {
    // 主题、导航
    $$('[data-goto]').forEach(function (b) {
      b.addEventListener('click', function () { gView(b.getAttribute('data-goto')); });
    });
    var brand = $('#brandHome');
    if (brand) brand.addEventListener('click', function (e) { e.preventDefault(); switchView('grid'); window.scrollTo({ top: 0, behavior: 'smooth' }); });

    // tabs
    $$('.tab[data-view]').forEach(function (t) {
      t.addEventListener('click', function () { switchView(t.getAttribute('data-view')); });
    });
    var lucky = $('#luckyBtn');
    if (lucky) lucky.addEventListener('click', function () {
      var pool = baseFiltered();
      if (!pool.length) pool = PROJECTS;
      var pick = pool[Math.floor(Math.random() * pool.length)];
      if (pick) openDrawer(pick.id);
    });

    // 搜索框
    var heroSearch = $('#heroSearch');
    var filterSearch = $('#filterSearch');
    var tableSearch = $('#tableSearch');
    if (heroSearch) heroSearch.addEventListener('input', function () { setQuery(heroSearch.value, 'hero'); });
    if (filterSearch) filterSearch.addEventListener('input', function () { setQuery(filterSearch.value, 'filter'); });
    if (tableSearch) {
      tableSearch.value = state.tableQ;
      tableSearch.addEventListener('input', function () {
        state.tableQ = tableSearch.value; renderTable(); syncURL();
      });
    }
    if (heroSearch) heroSearch.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { switchView('grid'); scrollToCatalog(); }
    });

    // 类别 chips
    var chips = $('#catChips');
    if (chips) chips.addEventListener('click', function (e) {
      var c = e.target.closest('.chip');
      if (!c) return;
      state.cat = c.getAttribute('data-cat');
      state.p = null;
      syncControls(); renderGrid();
    });
    // 下拉
    function bindSelect(sel, key) {
      var el = $(sel);
      if (!el) return;
      el.addEventListener('change', function () {
        state[key] = el.value; state.p = null; renderGrid();
      });
    }
    bindSelect('#selLang', 'lang');
    bindSelect('#selPlatform', 'plat');
    bindSelect('#selSort', 'sort');
    // 开关
    var tgFav = $('#tgFav');
    if (tgFav) tgFav.addEventListener('click', function () {
      state.favOnly = !state.favOnly; state.p = null; syncControls(); renderGrid();
    });
    function resetAll() {
      state.q = ''; state.cat = 'all'; state.lang = 'all'; state.plat = 'all';
      state.sort = 'stars'; state.favOnly = false; state.p = null; state.tableQ = '';
      if (tableSearch) tableSearch.value = '';
      syncControls(); renderGrid();
    }
    var clearBtn = $('#clearFilters'); if (clearBtn) clearBtn.addEventListener('click', resetAll);
    var emptyReset = $('#emptyReset'); if (emptyReset) emptyReset.addEventListener('click', resetAll);
    var exportBtn = $('#exportBtn'); if (exportBtn) exportBtn.addEventListener('click', exportMarkdown);

    // 卡片 / 表格 / 收藏（事件委托）
    document.addEventListener('click', function (e) {
      var favBtn = e.target.closest('[data-fav]');
      if (favBtn) {
        e.preventDefault(); e.stopPropagation();
        toggleFav(favBtn.getAttribute('data-fav'));
        return;
      }
      var copyBtn = e.target.closest('[data-copy]');
      if (copyBtn) { copyLink(copyBtn.getAttribute('data-copy')); return; }
      var relBtn = e.target.closest('[data-related]');
      if (relBtn) { openDrawer(relBtn.getAttribute('data-related')); return; }
      var openEl = e.target.closest('[data-open]');
      if (openEl) { openDrawer(openEl.getAttribute('data-open')); return; }
    });
    // 表格行键盘打开
    if (relTable) relTable.addEventListener('keydown', function (e) {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      var tr = e.target.closest('tr[data-open]');
      if (tr) { e.preventDefault(); openDrawer(tr.getAttribute('data-open')); }
    });

    // 抽屉
    if ($('#drawerClose')) $('#drawerClose').addEventListener('click', closeDrawer);
    if (scrim) scrim.addEventListener('click', closeDrawer);

    // 键盘快捷键
    document.addEventListener('keydown', function (e) {
      var tag = (e.target && e.target.tagName) || '';
      var typing = /INPUT|TEXTAREA|SELECT/.test(tag) || (e.target && e.target.isContentEditable);
      if (e.key === 'Escape') {
        if (drawerOpen) { closeDrawer(); return; }
        if (typing && e.target.value) { e.target.value = ''; if (e.target === heroSearch || e.target === filterSearch) setQuery('', 'x'); }
        return;
      }
      if (drawerOpen) {
        if (e.key === 'Tab') {
          // 简单焦点循环，避免 Tab 跑到抽屉外
          var focusables = $$('a[href], button:not([disabled]), input, select, [tabindex]:not([tabindex="-1"])', drawer).filter(function (el) { return el.offsetParent !== null; });
          if (!focusables.length) return;
          var first = focusables[0], last = focusables[focusables.length - 1];
          if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
          else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
        }
        return;
      }
      if (e.key === '/' && !typing) {
        e.preventDefault();
        var target = state.view === 'grid' ? (window.pageYOffset > 520 ? filterSearch : heroSearch) : heroSearch;
        if (target) target.focus();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (heroSearch) { heroSearch.focus(); heroSearch.select(); }
      }
    });

    // 滚动阴影
    window.addEventListener('scroll', function () {
      var tb = $('#topbar');
      if (tb) tb.classList.toggle('is-scrolled', window.pageYOffset > 8);
    }, { passive: true });

    // 浏览器前进后退
    window.addEventListener('popstate', function () {
      parseURL();
      syncControls();
      switchView(state.view, true);
      renderGrid(); renderTable();
      if (tableSearch) tableSearch.value = state.tableQ;
      if (state.p) openDrawer(state.p); else if (drawerOpen) closeDrawer();
    });
  }

  /* ---------- 启动 ---------- */
  function init() {
    parseURL();
    renderStats();
    renderHeroQuick();
    initTicker();
    renderChips();
    populateSelects();
    renderAbout();
    tableBody = $('#relBody');
    relTable = $('#relTable');
    state.tableQ = state.tableQ || '';
    syncControls();
    bind();
    switchView(state.view, true);
    renderGrid();
    renderTable();
    var favCount = $('#favCount'); if (favCount) favCount.textContent = String(favs.length);
    document.documentElement.classList.add('is-ready');
    if (state.p) {
      // 等首帧渲染完成后再开抽屉
      setTimeout(function () { openDrawer(state.p); }, 60);
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
