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

键盘使用 WASD 行走、Shift 跑动、Space 跳跃，触屏设备使用左下摇杆和右下跳跃按钮。休息后选择“漫步”或按 WASD 即可从床边起身。客厢内按 C、点击布帘或底部的窗帘按钮可开合两侧窗帘，漫步到窗边也可按 E 操作。车厢采光和书桌上的光斑随窗帘开合变化，驾驶室前窗保持通透。

驾驶舱的双扇推拉门默认关闭。点击门扇或拉手、漫步至门边按 E，或使用“开舱门”与“关舱门”按钮操作。有人站在门口时会等人离开再关门。快捷切换视角经过驾驶舱时会临时让行。车尾窗帘和两侧窗帘一起开合，驾驶舱门与窗帘状态分别在双人房间中同步。驾驶时 W 牵引、S 制动，松开后列车惰行，A/D 转向会随速度变重，驾驶舱两侧操纵杆可以直接拖动。屏幕上的 ＋ / − 点按调整定速，长按同一按钮可牵引或制动。F 或“选点”打开近地测绘，停稳后可在附近空地选择落点。

## 在曙光王都散步

停靠圣辉王国后，从车门下车，按 M 或点“航图”查看王都街图。白色箭头随你的朝向转动。选中街区可查看介绍和直线距离，右上角可以切回世界航图。

从空港向西穿过日门，可以沿水果摊上坡走到日冕大教堂。出内城沿环路走，北面有花市和学士街，西面有铜匠坊和金穹宫，南面有丰收市和织锦街。白天走到柜台前按 E 和摊主交谈。夜里摊主收工，街上还有巡逻的卫兵。王宫开放前庭，建筑内部暂未开放。

## 观景厅和双人玩法

- 点击“音箱”或按 J 选曲，也可以在观景厅点击架上的音箱或按 E。支持循环播放、切歌、拖动进度和调节本机音量。
- 点击“联机”或按 G，留空房间号创建双人房间，复制邀请链接供第二位旅人打开。开发服务器默认使用本机地址，可在两个标签页中试用。跨设备时两人需要能访问同一站点及联机中继。
- 两人在车内时，可分别在“联机”面板点击“去观景厅”，分坐在沙发两侧。首次合听时，另一端需要在音箱面板点“加入合听”。双方都能控制播放和进度，音量互不影响。窗帘的开合状态也会同步。
- 在“联机”面板挥手、举杯，或靠近后发起击掌。旅伴可在 8 秒内点击邀请或按 G 回应。猜拳时各选一手，双方出拳后才揭晓结果。可以连续对局，旅伴离开时比分清零。

内置三首器乐曲。可选的《发如雪》录音位于 `apps/web/train/assets/snow.mp3`，已由 Git 忽略。构建时如果该文件存在，Vite 会将录音一并打包。对外发布前请确认音乐授权。

静态部署时单独启动联机中继 `pnpm relay`，再将 `/train-multiplayer` 反向代理到 `127.0.0.1:5199`。仓库的 `deploy/train/openresty.conf` 已包含 WebSocket 代理示例。

仓库包含列车阅读器依赖的客户端和样式。书库后端独立运行，开发代理默认转到 `http://127.0.0.1:3000`。如需连接已有书库，在启动 Vite 前将 `TRAIN_ORIGIN` 设为提供 `/digital-study/` 的站点源地址。

## 验证

```powershell
pnpm verify
```

### 阶段零世界基线

阶段零的世界契约位于 `apps/web/train/world-config.js`。它集中定义世界种子、生成器版本、坐标约定、区块尺寸、区块边界缓冲、LOD 距离和基础性能目标。`atlas.js`、地形 Worker、导航和调试采样共用这套世界身份。

启动列车后按 `F3` 打开世界基线面板，也可以使用 `?debug=1` 让面板在启动时打开。面板显示当前区块、区域混合状态、高程、坡度、水源距离、文明密度、选址评分和稳定实体 ID，并提供文明密度、坡度、水源三种采样图层。

阶段零的一致性检查可以单独运行。

```powershell
node scripts/verify-skybound-stage0.mjs
```

调试地图采样与运行时地形共用 `land.js` 的高程函数。任何生成器版本、区块尺寸或实体 ID 规则变更，都应先更新阶段零检查和对应的版本记录。

### 阶段一垂直样板区

`apps/web/train/vertical-slice.js` 将现有银镜湖高质量场景登记为第一块可扩展的文明样板区。样板区包含银镜湖东岸农庄、翡翠溪贸易镇、连接湖心亭与河畔城镇的主道路，以及圣镜湖心亭区域级地标。它复用 `mere/plan.js` 的建筑、桥梁、河道和道路资产，避免复制另一套视觉资产。

按 `F3` 打开世界基线面板后选择「阶段一」，可以查看样板区道路、聚落、地标、三种观察层级和生成指纹。阶段一检查会验证建筑数量、道路最大控制点间距、河道距离、地标数量和重复生成一致性。

```powershell
node scripts/verify-skybound-stage1.mjs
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

## 银镜湖 · 山野湖泊第一期

在列车内按 M，选择「圣辉王国」→「俯瞰银镜湖」。[同机位实景对比与性能数据](docs/silvermere/index.html) 可在本地浏览器离线查看。[场景规划、双人版本要求与重建步骤](docs/silvermere/README.md) 包含 Blender 工程及 GLB 链接。银镜湖首发联机版本为 `73a4b15e-2`。

第二阶段已完成银镜湖的 LOD、阴影预算和 WebP 贴图压缩。[查看第二阶段报告](docs/silvermere/phase2.md)。

## 霜冠峡谷与王国疆域

世界版本 `73a4b15e-4`。每个王国覆盖 5×5 个分区，边境混合相邻的地形、植被和天气。城址间距扩大，保留主城 ID 与港口相对位置。按 M 选择「凛冬王国」→「俯瞰霜冠峡谷」，按 L 在驿站附近尝试降落。双人游玩时双方都刷新到新版再使用原邀请码。

[模型变化、跨境航线和性能对比](docs/frostcrown/index.html) · [工程、资产、测试及构建步骤](docs/frostcrown/README.md)
