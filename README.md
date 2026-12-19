# Skybound

苍穹旅人是一个以私人列车为起点的开放世界阅读与飞行体验。玩家可以在车厢中阅读，驾驶列车飞往八个区域，在港口降落后步行探索王都、田野和浮岛。

## 本地运行

需要 Node.js 22+、Corepack 和 pnpm。

```powershell
corepack enable
pnpm install
pnpm dev
```

开发服务器默认运行在 `http://127.0.0.1:5188/train-3D-2/`。生产构建使用 `pnpm build`，输出到 `apps/web/dist-train`。

开发服务器已内置最多两人的联机房间。启动 `pnpm dev` 后点击右上角“联机”，创建房间并把地址栏中的 `#room=XXXXXX` 链接发给另一位玩家。两位玩家在车内和车外都可以看到对方的角色、行走、跑动和跳跃。键盘操作使用 WASD 行走、Shift 跑动、Space 跳跃，触屏设备使用左下摇杆和右下跳跃按钮。 走到侧窗附近按 E 或点击“窗帘”即可开关窗帘，状态会同步给房间内的另一位旅人。

静态部署时单独启动联机中继 `pnpm relay`，再将 `/train-multiplayer` 反向代理到 `127.0.0.1:5199`。仓库的 `deploy/train/openresty.conf` 已包含 WebSocket 代理示例。

仓库包含列车阅读器依赖的客户端和样式。书库后端独立运行，开发代理默认转到 `http://127.0.0.1:3000`。如需连接已有书库，在启动 Vite 前将 `TRAIN_ORIGIN` 设为提供 `/digital-study/` 的站点源地址。

## 验证

```powershell
pnpm verify
```

联机中继与运动检查可以单独运行。

```powershell
node scripts/verify-skybound-movement.mjs
node scripts/verify-skybound-multiplayer.mjs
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


## Blender 豪华车厢资产

- Blender 工程：`assets/luxury_private_carriage.blend`
- 网页可用 glTF：`apps/web/train/assets/luxury_private_carriage.glb`
- 预览渲染：`D:/3D-Study/luxury_private_train_hero.png`
- 窗帘开合预览：`D:/3D-Study/luxury_private_train_hero_curtains_open.png`

车厢采用单张 2.68m × 3.04m 双人床，床两侧保留通行空间。`RIG-Curtains` 下的四片窗帘是独立动画对象，帧 1 为合上，帧 30 为打开。
