#!/usr/bin/env node
/* ==========================================================================
   RewriteAtlas · 数据校验脚本
   用法：在 rewrite-atlas 目录下执行  node scripts/check-data.js
   作用：读取 assets/js/data.js，检查字段是否完整、引用是否合法、有没有重复 id，
         并强制「只收录开源免费项目」的收录原则（open 必须是 open、许可证不能是闭源/受限许可）。
         没有任何依赖，Node 14+ 即可运行。校验不通过时退出码为 1。
   ========================================================================== */
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..');
const DATA_FILE = path.join(ROOT, 'assets', 'js', 'data.js');

function loadData() {
  const code = fs.readFileSync(DATA_FILE, 'utf8');
  const sandbox = { window: {} };
  vm.createContext(sandbox);
  vm.runInContext(code, sandbox, { filename: 'data.js' });
  return sandbox.window.ATLAS_DATA;
}

const errors = [];
const warnings = [];
const err = (msg) => errors.push(msg);
const warn = (msg) => warnings.push(msg);

function isNonEmptyString(v) { return typeof v === 'string' && v.trim().length > 0; }
function isStringArray(v) { return Array.isArray(v) && v.every((x) => typeof x === 'string'); }
function isHttpUrl(v) { return typeof v === 'string' && /^https?:\/\/\S+$/.test(v); }

let data;
try {
  data = loadData();
} catch (e) {
  console.error('✗ 无法读取或解析 assets/js/data.js：', e.message);
  process.exit(1);
}
if (!data || typeof data !== 'object') {
  console.error('✗ data.js 没有导出 window.ATLAS_DATA');
  process.exit(1);
}

/* ---------- meta ---------- */
const meta = data.meta || {};
if (!isNonEmptyString(meta.name)) err('meta.name 缺失');
if (!isNonEmptyString(meta.tagline)) err('meta.tagline 缺失');
if (!/^\d{4}-\d{2}-\d{2}$/.test(meta.dataDate || '')) err('meta.dataDate 需要是 YYYY-MM-DD 格式');

/* ---------- categories / platforms ---------- */
const cats = Array.isArray(data.categories) ? data.categories : [];
const catIds = new Set();
if (!cats.length) err('categories 为空');
cats.forEach((c, i) => {
  if (!isNonEmptyString(c.id)) err(`categories[${i}] 缺少 id`);
  else if (catIds.has(c.id)) err(`categories 里 id 重复：${c.id}`);
  else catIds.add(c.id);
  if (!isNonEmptyString(c.name)) err(`categories[${i}] 缺少 name`);
  if (!isNonEmptyString(c.icon)) warn(`categories[${i}]（${c.id}）没有 icon，将使用默认图标`);
});
const platforms = data.platforms || {};
const platKeys = Object.keys(platforms);
if (!platKeys.length) err('platforms 为空');

/* ---------- projects ---------- */
const projects = Array.isArray(data.projects) ? data.projects : [];
if (!projects.length) err('projects 为空');
const seenIds = new Set();
const seenRepos = new Map();
const OPEN_VALUES = ['open'];
const LANG_KEYS = ['Rust', 'Go', 'Zig', 'Swift', 'TypeScript', 'JavaScript', 'C#', 'C++', 'Java', 'Python', 'Dart', 'Clojure', 'C', 'GDScript', 'Vala', 'Pascal'];

projects.forEach((p, i) => {
  const at = `projects[${i}]${p && p.id ? `（${p.id}）` : ''}`;

  if (!isNonEmptyString(p.id)) err(`${at} 缺少 id`);
  else if (!/^[A-Za-z0-9][A-Za-z0-9-]*$/.test(p.id)) err(`${at} 的 id 只能用字母、数字和连字符`);
  else if (seenIds.has(p.id)) err(`${at} 的 id 重复`);
  else seenIds.add(p.id);

  ['name', 'tag', 'cat', 'lang', 'langKey', 'license', 'open', 'desc'].forEach((k) => {
    if (!isNonEmptyString(p[k])) err(`${at} 缺少字段 ${k}`);
  });

  if (isNonEmptyString(p.cat) && !catIds.has(p.cat)) err(`${at} 的 cat「${p.cat}」不在 categories 里`);
  if (isNonEmptyString(p.langKey) && !LANG_KEYS.includes(p.langKey)) {
    warn(`${at} 的 langKey「${p.langKey}」不在内置配色表里（${LANG_KEYS.join(' / ')}），会退回灰色圆点`);
  }
  if (isNonEmptyString(p.open) && !OPEN_VALUES.includes(p.open)) err(`${at} 的 open 只能是 open：本站只收录开源免费项目`);
  if (isNonEmptyString(p.license) && /闭源|未开源|fair-code|proprietary|source[- ]available|freeware|试用|买断/i.test(p.license)) {
    err(`${at} 的 license「${p.license}」看起来不是开源许可，本站只收录开源免费项目`);
  }

  if (!Array.isArray(p.repl) || !p.repl.length) err(`${at} 的 repl（被替代的软件）至少要有一项`);
  else if (!isStringArray(p.repl)) err(`${at} 的 repl 需要是字符串数组`);
  else if (p.repl.some((r) => r.trim().length <= 1)) warn(`${at} 的 repl 里有看起来过短的名字：${JSON.stringify(p.repl)}`);

  if (!isStringArray(p.hl)) err(`${at} 的 hl（亮点）需要是字符串数组`);

  if (!Array.isArray(p.platforms) || !p.platforms.length) err(`${at} 的 platforms 至少要有一项`);
  else p.platforms.forEach((k) => { if (!platKeys.includes(k)) err(`${at} 的 platforms 里有未知平台「${k}」`); });

  if (typeof p.stars !== 'number' || !isFinite(p.stars) || p.stars < 0) err(`${at} 的 stars 需要是 ≥ 0 的数字`);

  if (p.repo) {
    if (!/^[\w.-]+\/[\w.-]+$/.test(p.repo)) err(`${at} 的 repo 需要是 owner/name 格式，当前为「${p.repo}」`);
    else {
      const key = p.repo.toLowerCase();
      if (seenRepos.has(key)) err(`${at} 的 repo「${p.repo}」与 ${seenRepos.get(key)} 重复`);
      else seenRepos.set(key, p.id);
    }
  }
  if (!p.repo && !p.site) warn(`${at} 既没有 repo 也没有 site 链接`);
  if (p.repo && p.stars === 0) warn(`${at} 有 repo 但 stars 为 0，可能还没填实时 Star 数`);
  if (p.site && !isHttpUrl(p.site)) err(`${at} 的 site 需要是 http(s) 链接，当前为「${p.site}」`);

  if (p.desc && p.desc.length < 12) warn(`${at} 的 desc 偏短（${p.desc.length} 字）`);
  if (p.note !== undefined && !isNonEmptyString(p.note)) err(`${at} 的 note 需要是非空字符串`);

  // 已移除的旧字段，避免误加回来
  ['src', 'floors', 'quote'].forEach((k) => {
    if (k in p) warn(`${at} 含有已废弃字段 ${k}，页面不会展示，可以删掉`);
  });
});

const ids = new Set(projects.map((p) => p.id));
// 同一软件被多个方案替代时提醒一下（不是错误，只是方便交叉检查）
const replIndex = new Map();
projects.forEach((p) => (p.repl || []).forEach((r) => {
  const k = r.toLowerCase();
  if (!replIndex.has(k)) replIndex.set(k, []);
  replIndex.get(k).push(p.id);
}));

/* ---------- 统计报告 ---------- */
const by = (fn) => projects.reduce((m, p) => { const k = fn(p); m[k] = (m[k] || 0) + 1; return m; }, {});
const byCat = by((p) => p.cat);
const byLang = by((p) => p.langKey);
const sortedObj = (o) => Object.fromEntries(Object.entries(o).sort((a, b) => b[1] - a[1]));

console.log('RewriteAtlas 数据校验');
console.log('  文件：      ' + path.relative(ROOT, DATA_FILE));
console.log('  数据快照：  ' + (meta.dataDate || '?'));
console.log('  项目：      ' + projects.length + ' 个（全部为开源免费项目）');
console.log('  类别分布：  ' + JSON.stringify(byCat));
console.log('  语言分布：  ' + JSON.stringify(sortedObj(byLang)));
const emptyCats = [...catIds].filter((c) => !byCat[c]);
if (emptyCats.length) console.log('  空类别：    ' + emptyCats.join('、') + '（该分类下暂时没有条目）');
const dupRepl = [...replIndex.entries()].filter(([, v]) => v.length > 1);
if (dupRepl.length) {
  console.log('  同一软件有多个替代方案：');
  dupRepl.forEach(([r, v]) => console.log(`    · ${r} → ${v.join(' / ')}`));
}

if (warnings.length) {
  console.log('\n提醒（' + warnings.length + ' 条，不影响使用）：');
  warnings.forEach((w) => console.log('  ! ' + w));
}
if (errors.length) {
  console.log('\n错误（' + errors.length + ' 条）：');
  errors.forEach((e) => console.log('  ✗ ' + e));
  console.log('\n校验未通过，请修正上面的错误后重新运行。');
  process.exit(1);
}
console.log('\n✓ 校验通过：' + projects.length + ' 个开源免费项目，字段完整、引用合法。');
