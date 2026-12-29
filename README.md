# 重写地图 · RewriteAtlas

> 旧软件，新写法。把「谁替代了谁」整理成一张能查、能筛、能收藏的地图——只收开源、免费的替代方案。

一个零依赖、可离线打开的静态小站：收录 99 个用 Rust / Go / Zig / Swift 等语言重写经典软件的开源项目，以及对 WPS、DataGrip、Raycast、Lightroom、Photoshop、Xmind、WinSCP、鼠须管等日常工具的免费替代。

## 网站里有什么

- **替代目录**：卡片视图，99 个方案。按类别、编程语言、支持平台筛选，多关键词搜索（AND 匹配），按 Star 数 / 名称排序。
- **替代关系表**：一张表看完「被替代的软件 → 开源替代 → 语言 / 许可 / Stars」，支持表内搜索，点行看详情。
- **关于**：收录原则、数据口径、已知局限与补充方法，以及按语言 / 类别统计的分布图。
- **详情抽屉**：点任意卡片或表格行，右侧滑出详情（替谁、亮点、协议、平台、Star 快照、相关推荐、GitHub / 官网入口）。
- **我的清单**：点星标收藏，只存在浏览器本地（`localStorage`），可一键导出成 Markdown 表格。
- **其他**：深色 / 浅色主题、`?p=xxx` 深链分享、`/` 或 `Ctrl/⌘ + K` 快速搜索、手机端适配、`prefers-reduced-motion` 支持。

## 怎么打开

不用安装、不用构建：

- 直接双击 `index.html`（离线可用）；
- 或者起个本地静态服务（可选）：

```bash
# 在 rewrite-atlas 目录下
python -m http.server 8080
# 打开 http://localhost:8080
```

想分享给朋友，把整个 `rewrite-atlas/` 文件夹丢到任意静态托管（GitHub Pages、Cloudflare Pages、Vercel、对象存储）即可。

## 收录原则

- **只收开源、免费的项目**：源码完整公开、许可证为 OSI 认可的开源许可，且可以免费使用。
- **不收**：闭源软件（哪怕是免费版 / 免费 + Pro）、只开源了壳或许可受限的 fair-code 项目、以及核心组件未公开的项目。
- 许可证与免费政策可能随版本变化，迁移前请以各项目仓库的 LICENSE 与官网为准。

## 数据里有什么

| 项目 | 数量 |
| --- | --- |
| 开源免费的替代方案 | 99（全部为 `open`） |
| 编程语言 | 16 种（Rust 42、TypeScript 13、C++ 9、Swift 7、Go 6、Python 4、Java 4、C# 3、Dart 2、JavaScript 2、Clojure 2、Zig 1、C 1、GDScript 1、Vala 1、Pascal 1） |
| 类别 | 14 个（办公文档 16、文件与系统 14、命令行与底座 14、终端与远程 12、设计创意 10、图像影音 7、API 与网络 6、IDE 与编辑器 5、AI 与自动化 4、密码与同步 4…） |

Star 数是 **2026-12-29** 通过 GitHub 仓库页取得的快照，只用来反映社区热度，会过期。

## 目录结构

```
rewrite-atlas/
├─ index.html              # 唯一的页面：结构 + 内联 SVG 图标雪碧图
├─ assets/
│  ├─ css/style.css        # 全部样式（CSS 变量、浅色/深色主题、响应式）
│  └─ js/
│     ├─ data.js           # 全部数据：meta / categories / platforms / projects
│     └─ app.js            # 交互逻辑：筛选、搜索、视图切换、抽屉、收藏、导出
├─ scripts/check-data.js   # 数据校验脚本（改完 data.js 后跑一下，会强制检查收录原则）
└─ README.md
```

想改数据只需要动 `assets/js/data.js`；想改外观改 `style.css` 顶部的 token 即可。

## 如何补充或纠错

1. 打开 `assets/js/data.js`，照着任意一个条目往 `projects` 数组里加一项（**必须是开源免费项目**）：

```js
{
  id: 'my-tool',              // 唯一 id：字母、数字、连字符
  name: 'MyTool',             // 展示名
  tag: '一句话定位',
  cat: 'dev',                 // 必须是 categories 里的 id
  repl: ['VS Code'],          // 它替代的软件（可多个）
  lang: 'Rust',               // 语言 / 技术栈描述
  langKey: 'Rust',            // 主语言，用于配色：Rust / Go / Zig / Swift / TypeScript / JavaScript / C# / C++ / Java / Python / Dart / Clojure / C / GDScript / Vala / Pascal
  license: 'MIT',             // 开源许可证，写 SPDX 名
  open: 'open',               // 固定填 open；校验脚本会拒绝其他值
  stars: 1234,                // GitHub Star 快照，没有就填 0
  repo: 'owner/name',         // GitHub 仓库
  site: 'https://...',        // 官网 / 下载页，没有留空字符串
  platforms: ['mac', 'win', 'linux', 'web', 'ios', 'android'],
  desc: '两三句话说明它是什么、替代谁、有什么取舍。',
  hl: ['亮点一', '亮点二'],
  note: '需要特别说明的坑或背景（可选）'
}
```

2. 运行校验，确认没有字段缺失、重复 id、非法引用，也没有混入闭源 / 受限许可的项目：

```bash
node scripts/check-data.js
```

3. 刷新页面即可看到新条目。不需要构建步骤。

### URL 参数

页面状态会同步到地址栏，方便分享特定筛选结果：

`?view=grid|table|about`、`q=关键词`、`cat=类别id`、`lang=Rust`、`plat=mac`、`sort=stars|name`、`fav=1`、`tq=表内搜索`、`p=项目id`（直接打开某个详情抽屉）。

## 数据口径与已知局限

- **项目归类**由编辑判断：同一个项目只归入一个主类别（例如 Ghostty 在「终端与远程」），跨类别需求请用搜索。
- **Star、协议、平台**会随时间变化，以项目仓库为准；早期项目（OpenIDEA、Winc、Arke 等）仍在快速迭代，稳定性与文档请自行评估。
- 本站只在浏览器本地运行，不收集任何数据；收藏只存在当前浏览器。

## 致谢

- 所有被收录项目的作者与维护者；
- 本站与上述项目无隶属关系，仅作整理与索引；项目名称与商标归各自所有者。

欢迎直接改 `data.js` 补充新项目、修正过时信息。
