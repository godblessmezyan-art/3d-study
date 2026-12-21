# Skybound

苍穹旅人是一个以私人列车为起点的开放世界阅读与飞行体验。玩家可以在车厢中阅读，驾驶列车飞往八个区域，在港口降落后步行探索王都、田野和浮岛。

## 新电脑与 AI 开发入口

[给 AI 的项目说明](AGENTS.md) · [按症状排查](AI_INDEX.md) · [本地检索工具](.ai/find.mjs)

首次克隆后，从仓库根目录打开项目。默认分支 `main` 的排查表为 M1–M6。开发分支 [`codex/train`](https://github.com/godblessmezyan-art/3d-study/tree/codex/train) 的 01–48 覆盖世界生成、驾驶、联机与冒险。新电脑要开发这些功能，可用 `git clone -b codex/train https://github.com/godblessmezyan-art/3d-study.git`。

检索只需 Node.js 22+，无需安装游戏依赖。以下命令分别检查索引、按症状定位、查看引用关系。

```sh
node .ai/find.mjs check
node .ai/find.mjs "王都"
node .ai/find.mjs refs scene.js
```

如果工具未自动读取仓库指令，可直接告诉它「先读根目录的 AGENTS.md，按 AI_INDEX.md 和当前分支定位问题」。源码变动后的更新方法见 [AGENTS.md](AGENTS.md)。

## 本地运行

需要 Node.js 22+、Corepack 和 pnpm。

```powershell
corepack enable
pnpm install
pnpm dev
```

开发服务器默认运行在 `http://127.0.0.1:5188/train-3D-2/`。生产构建使用 `pnpm build`，输出到 `apps/web/dist-train`。

仓库包含列车阅读器依赖的客户端和样式。书库后端独立运行，开发代理默认转到 `http://127.0.0.1:3000`。如需连接已有书库，在启动 Vite 前将 `TRAIN_ORIGIN` 设为提供 `/digital-study/` 的站点源地址。

## 验证

```powershell
pnpm verify
```

浏览器回归测试需要设置 `SKYBOUND_URL`，Blender 网格检查需要本地 Blender 和 `BLENDER_BIN`。

在可解析 Playwright 的环境中启动开发服务器，再开一个 PowerShell 窗口运行以下命令。没有书库时，`SKYBOUND_FIXTURE=1` 只为本机测试浏览器提供一本示例书。连接真实书库时取消该变量。可用 `CHROMIUM_PATH` 指定 Edge 或 Chromium。

```powershell
$env:SKYBOUND_URL='http://127.0.0.1:5188/train-3D-2/'
$env:SKYBOUND_FIXTURE='1'
$env:SKYBOUND_GPU='1'
node scripts/verify-skybound-browser.mjs --cold --arcades
node scripts/verify-skybound-browser.mjs --mobile
node scripts/verify-skybound-browser.mjs --realms
$env:FRAME_WIDTH='1920'
$env:FRAME_APPROACH='1'
$env:FRAME_SAMPLES='80'
node scripts/skybound-frames.mjs capital street lake aerial grove night
```

截图与性能记录写入 `.shots/dawn/capital/`。精细档且支持浮点颜色缓冲时，测试会检查主街和城门的水面遮挡，以及湖畔的平面反射。

## 目录

- `apps/web/train` 运行时场景、列车、地形、城市和阅读器
- `deploy/train` 独立静态发布与回滚脚本
- `scripts/verify-skybound-*.mjs` 几何、城市、LOD 和浏览器检查
- `docs/SKYBOUND.md` 设计说明、验收记录和发布记录
