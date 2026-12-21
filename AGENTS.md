# 3d-study · 苍穹旅人项目导航

新会话先确认 `git branch --show-current`、`git rev-parse --short HEAD` 和工作区改动。以当前源码为准。项目索引在 [AI_INDEX.md](AI_INDEX.md)，网页入口为 `apps/web/train/index.html` → `main.js` → `scene.js`。

- `codex/train` 用 01–54。`main` 合入开发代码后也可能有联机模块，先看实际文件。M1–M6 仅供旧版 main 对照。
- 如果当前分支缺少目标功能，先用 `node .ai/find.mjs --train "队友漂移"` 等查询对照开发分支。跨分支查询只读快照，改动前确认实际目标分支。
- 普通检索只需 Node.js 22+，不依赖 pnpm、网络、用户目录或聊天历史。不能运行命令时，直接在索引中按症状、地标或函数名查表。

## 联机与生活系统

先看 [第一阶段交接](docs/cabin-life.md) 和索引 31、41、42、49–52。WebSocket 中继和页面需要配套更新。车内状态使用列车局部坐标，户外使用世界坐标。新增家具先在 `cabin.js` 注册，核对移动、渲染、服务端校验和触控入口。共享座位与时间只能由房间确认。

`pnpm verify` 包含离线规则和中继测试。联机改动还要运行 `node scripts/verify-skybound-cabin-browser.mjs`，它需要已启动的 Vite、Playwright 和 Chromium，在两个独立浏览器上下文中检查桌面与触控端。

## 背包与载具

按 I 打开背包，按 K 查看载具收藏。先看 [背包与载具交接](docs/pack.md) 和索引 53、54。物资数量沿用 `adventure/ledger.js` 的 `state.bag`，装备与限时效果在 `inventory.js`，收藏与累计航程在 `fleet.js`。个人进度使用当前世界本机存档，联机只同步驾驶员的列车涂装。UFO 是锁定的第二张收藏图鉴，保持解锁条件隐藏。

改动后可运行 `node scripts/verify-skybound-pack.mjs` 和 `node scripts/verify-skybound-pack-browser.mjs`。外观联机还用上方双端脚本检查。

## 定位步骤

1. 首次接手或切换分支后，在仓库根目录运行 `node .ai/find.mjs check`。若源码已变化，可用 `node --expose-internals .ai/find.mjs refresh` 生成被 Git 忽略的 `.ai/local.json`，再按符号复核。手写说明和坐标不会自动改写。
2. 按问题选一条命令，优先阅读最相关的函数、直接引用者和对应测试。查询末尾可加 `--json`。不用整份加载 `.ai/*.json`。
3. 说明证据、复现条件、影响范围和实际验证结果。区分已验证的原因与推测。推送 `codex/train` 通常会触发站点发布，本地排查无需推送。

| 想找什么 | 仓库根目录命令 |
|---|---|
| 两个分支都有的功能 | `node .ai/find.mjs "王都"` |
| 堆栈所在函数 | `node .ai/find.mjs main.js:100` |
| 文件依赖、引用者与测试 | `node .ai/find.mjs refs scene.js` |
| 车厢生活 | `node .ai/find.mjs "卧室门"`、`node .ai/find.mjs "双人睡眠"`、`node .ai/find.mjs refs cabin.js` |
| 开发分支的聚落 | `node .ai/find.mjs --train "主城周围都是山和树"` |
| 开发分支的世界坐标 X、Z | `node .ai/find.mjs --train near 616 268` |
