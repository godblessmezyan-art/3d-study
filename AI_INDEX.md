# 苍穹旅人 · 3d-study 代码定位索引

户外按 Z 召唤或收起魔导摩托、巨像机甲，按 K 换乘。见[户外载具](docs/pack.md#户外载具)。选择与数值查 `adventure/fleet.js`，移动和碰撞查 `movement.js`，第三人称与联机显示查 `vehicle/ground-view.js` 和 `snapshots.js`。验证用 `pack`、`pack-browser`、`cabin-browser`。

V13.1 圣辉王国生物、商队与遗迹见[复苏路线、素材与验证](docs/revival.md)。生成查 `ecology/frontier.js`、`ecology/habitat.js`，观察动物与鸟鱼查 `ecology/dawn.js`、`ecology/field.js`，讨伐沿用 59–63，复测用 `revival`、`revival-browser`。

V12.1 地形美术沿用 `main` 的世界和玩法。圣辉王国验收机位、素材授权和离线烘焙见 [地表与自然资产](docs/terrain-v12.1.md) 和 83–85。

V6 八国纷争沿用 main 工作区的 V5。收起武器按 N 或打开航图 → 军情。第一场从圣辉边境要塞南门开始。见 [八国纷争开发记录](docs/nations.md) 和 76–82。

V5 空战已接入 main 工作区的网页和中继。见 [载具战斗开发记录](docs/vehicle-combat.md) 和 70–75。列车内 Y 或 K → 空战机库。原有第二格锁定图鉴与出航机型分开。

先用玩家描述、地标或报错定位到表中的一行。读首个函数和相邻调用点，再按第三列复现。每条路径列出相关的回归检查。

| 扫描基线 · 2026-12-24 | 范围 | 使用位置 |
|---|---|---|
| main · 基于 `a300944` 的 V12.1 工作区 | 地表、浅水、岩石和草地，八国共用渲染 | 83–85 |
| main · 基于 `3def4c7` 的 V5、V6 工作区 | `vehicle/` 与 `war/`，原八国、12 处边境和 8 座王城外卫 | 01–82，见[独立飞行](docs/vehicle-combat.md)与[八国纷争](docs/nations.md) |
| main · 基于 `cda6cb8` 的魔法纪元工作区 | 复用战斗与生态，新增 `apps/web/train/magic/`、学院 GLB 与房间成长存档 | 01–69，见[魔法纪元](docs/magic.md) |
| main · 基于 `171cb79` 的战斗工作区 | 沿用联机、背包和开放世界，新增 `apps/web/train/combat/` 与 `ecology/` | 01–63，见[比武](docs/combat.md)和[世界觉醒与双人讨伐](docs/ecology.md) |
| codex/train · 联机生活、背包与载具，基于 `9c2be7a` 工作区 | 366 个文件，228 个文本文件，173 个 JS/MJS，117 个 JS 可从网页入口静态到达 | 01–54，另见[双端验证](docs/cabin-life.md)和[背包与载具](docs/pack.md) |
| [main · 3800e69](https://github.com/godblessmezyan-art/3d-study/tree/3800e6906ab37fcdd1418649d170e68c6e04a352) | 历史快照，141 个文件，104 个文本文件，76 个 JS/MJS | 文末 M 系列，仅供旧版对照 |

当前 main 已包含 train 的联机生活与背包。保留旧版 main 对照快照。合并过开发分支的 main 也可能命中 train。入口文档及 .ai 自身不计入代码图。先运行 `git branch --show-current` 和 `git rev-parse --short HEAD`。若是派生分支，按实际文件和导入关系确认基线。行号只对对应快照有效，变动后以函数名和本地源码为准。

**路径约定**　简写相对于 `apps/web/train/`，以 `apps/`、`scripts/`、`deploy/`、`.github/` 开头的路径相对于仓库根目录。箭头表示排查先后，可能跨越异步边界或数据来源。回归列中 `stage2` 表示运行 `node scripts/verify-skybound-stage2.mjs`，其余缩写见下方“如何验证”。

**快速检索**　首次使用请看 [AGENTS.md](AGENTS.md)。在仓库根目录可运行 `node .ai/find.mjs --train "山野只有树没有村庄"`、`node .ai/find.mjs --train scene.js:254`、`node .ai/find.mjs refs land.js`。只有本文件时直接搜索中文或函数名即可。

## 首先判别故障所在层

1. **页面没启动**　检查 `apps/web/vite.train.config.js` 的 root、base 和资源 404。入口为 `index.html:12` → `main.js:855 boot` 动态导入 `scene.js:96 createScene`。若只剩书架，先找控制台首个异常。多种错误都会落到同一条 WebGL 2 提示。
2. **启动后没画面**　`main.js:821 tick` 驱动飞行、冒险时钟和 `scene.js:207 draw`。只有达到本次绘制间隔且地形 ready 才走 `film.render()`。首帧成功后才调用 `drive.update(dt)`。星图停留时优先看 Worker 和地形队列。
3. **特定位置出错**　记录世界 ID、世界坐标 x/z、高度、视角、画质、时段和靠近方向。城区、勘测规划区域、通用地形分别有独立的生成与可见性判定。同一处先对比近景和远景，再对比低画质和高画质。
4. **功能存在但点不动**　键盘 E 和底部按钮经过 `main.js` 的临近判断与动作分发，点击画布经过 `scene.js` 的射线检测。先比较两种操作。房间、书架、冒险面板和车厢使用不同状态。
5. **只在线上或双人时出现**　分别确认静态页面版本、WebSocket 中继版本、书库 API。仓库里有静态发布流程，实际服务器配置需另核对。

**容易走错的文件**　入口依赖图指向 `coach.js`、`navigation.js`、`ambience.js`、`heritage/dawn.js`。从本次网页入口未追到 `carriage.js`、`flight.js`、`flight-clouds.js`、`railway.js`、`track.js`、`capital.js`、`sailing.js`、`sky-life.js`、`sound.js`。这些文件仍可有其他用途。`multiplayer-server.js` 是服务端入口的一部分，从 Vite 插件与中继脚本追踪。

## 启动、帧率和画面

| 现象或改动 | 优先查这些位置 | 如何缩小范围 | 回归入口 |
|---|---|---|---|
| 01 白屏、黑屏、WebGL 2 提示、星图卡住 | `main.js:855 boot` → `main.js:805 fallback` → `scene.js:96 createScene` → `terrain.js:76 install` | 先看最早异常与 Network。若 ready 为 false，核对 620 米内所有需要的块是否已装入。若 context lost，检查 main.js:874 和 main.js:879 的丢失与恢复事件。 | `build` `browser` |
| 02 Terrain worker failed、地形队列不动 | `terrain.js:124 startWorker` → `terrain.js:104 pump` → `terrain-worker.js:46 generate` → `terrain.js:117 fail` | Worker 入口为 terrain-worker.js:370。追踪请求 key、seams、coverLod 和过期响应。failed 会被主循环转成通用错误。 | `lod` `stage5` |
| 03 卡顿、掉帧、手机画质模糊、自动降级、FPS | `main.js:821 tick` → `scene.js:193 resize` → `world-debug.js:184 update` → `scene.js:392 stats` | 对齐相机和画质，记录 P95、calls、triangles、pending。阅读聚焦时按 180 ms 限帧，低档 39 ms，常规 16 ms。auto 还会受设备内存和慢帧影响。 | `flight` `browser` |
| 04 画面发灰、泛光、曝光、阴影、HDR、Shader | `scene.js:96 createScene` → `film.js:172 createFilm` → `film.js:233 resize` → `film.js:240 render` | 对比 EXT_color_buffer_float 和 low。两项决定是否启用后处理。主光源和王都局部照明分别看 sky.js 与 heritage/daylight.js。 | `frames` `browser` |
| 05 水面穿帮、倒影、反射、岸线 | `water.js:37 createWater` → `water.js:213 visibleWater` → `water.js:259 reflect` → `terrain.js:30 terrainMesh` | 先区分地面几何穿水与反射相机异常。对照主街、城门、湖面机位，记录相机高度和 HDR 支持。 | `lod` `browser` |
| 06 昼夜、云雾、雨雪、天气突变、跨境色差 | `atlas.js:90 territory` → `sky.js:268 update` → `weather.js:5 climateAt` → `weather.js:105 update` | 同一坐标固定 hour 和 weather。核对 region.kind、混合 weights、车内遮蔽和 rooms.room。 | `territories` `stage5` |
| 07 飞远后抖动、模型错位、相机跳动 | `scene.js:207 draw` → `movement.js:304 location` → `terrain.js:69 offset` | draw 按 256 米取整生成 ox/oz。比对世界坐标与渲染坐标，检查新模型或粒子有无漏减或重复减偏移。 | `flight` `train-3d` |
| 08 切换区域内存增长、资源未释放、恢复画面 | `scene.js:333 dispose` → `terrain.js:63 release` → `terrain.js:294 dispose` → `film.js:263 dispose` | 区分离开区域时移除、远离后释放、pagehide 以及 WebGL 上下文丢失。固定往返路线，观察几何体和纹理数是否趋稳。 | `mere-browser` `手测` |

## 生成世界、地貌、村庄与王国

| 现象或改动 | 优先查这些位置 | 如何缩小范围 | 回归入口 |
|---|---|---|---|
| 09 世界种子、地图不一致、区块 ID、版本迁移 | `world-config.js:5 WORLD_CONFIG` → `world-config.js:73 stableEntityId` → `atlas.js:8 WORLD_ID` → `saints/journal.js:13 createJournal` | 当前世界 73a4b15e-7。版本参与稳定 ID、巡礼和冒险键及联机握手。对照三份 survey.json 与旧记录迁移，先保留用户存档。 | `stage0` `stage3` `stage4` `companions` |
| 10 高程、噪声、山脉、悬崖、地形太平 | `land.js:98 bedrock` → `land.js:188 naturalHeight` → `land.js:210 ground` → `terrain-worker.js:46 generate` | naturalGround 给勘测使用，ground 还叠加河谷、巡礼、东境整地。步行与网格共用两米三角插值。先分清基础山形与整地变形。 | `stage0` `stage2` `lod` |
| 11 地形裂缝、区块接缝、LOD 跳变、突然冒出 | `terrain.js:152 survey` → `terrain.js:191 plan` → `geology/seams.js:3 seamMask` → `terrain-worker.js:46 generate` | 区分几何 lod 与植被 coverLod。检查相邻区块接缝、局部强制精细区和滞回。实际距离阈值在 survey 内，单看 WORLD_CONFIG.lodRings 会漏掉规则。 | `lod` `stage5` |
| 12 树木穿路、树林密度、植被挡住建筑、石头 | `terrain-worker.js:11 reserved` → `terrain-worker.js:46 generate` → `flora.js:155 createFlora` → `terrain.js:260 blocked` | 先看预留区域和树种散布，再查实例显隐与碰撞。地块的 reserved、blocked、rooftop 分别影响散布、通行和净空。 | `lod` `stage5` |
| 13 主城周围都是山和树、山野只有树、没有村庄、野外空旷、人文景观、聚落选址 | `world-baseline.js:44 sampleTerrain` → `valley/regions.js:29 suitability` → `scripts/plan-skybound-valley.mjs:122 planValley` → `valley/plan.js:11 settlements` | F3 文明密度是采样指标。先看 survey.json 有没有目标坐标，再查 plan 的结构清单与实际装配。仅调密度不会在所有区块自动生成村子。 | `stage1` `stage2` `valley-browser` |
| 14 翡翠河谷、金穗村、南岭驿站、翡翠溪贸易镇房屋消失 | `valley/plan.js:17 structures` → `mere/district.js:40 install` → `valley/scenery.js:139 createValley` | 村镇的房屋复用了银镜湖模型，检查 stats().mere 与批次距离。谷物、集市和渡船另由 scenery 绘制。 | `stage2` `mere` `valley-browser` |
| 15 王都太小、曙光王都城墙、街区、金穹宫、建筑轮廓 | `civilization.js:95 city` → `city-plan.js:60 layoutCity` → `heritage/dawn.js:14 buildDawn` → `heritage/plan.js:91 cityPlan` → `heritage/borough.js:254 buildWards` | 先核对 s.kind 和 s.id。kind 0 走 buildDawn，原王都另有 0,0 特例。客户端行走和自由对战共用 city-plan.js 的碰撞网格。远近模型切换查 civilization.js:187 的 update，下城区另看 heritage/wards.js。 | `cities` `frames` |
| 16 王都材质、建模渲染粗糙、窗户、屋顶、铺路、近景精细度 | `heritage/atelier.js:116 kit` → `heritage/atelier.js:349 paints` → `heritage/quarter.js:30 townhouse` → `civilization.js:187 update` | 区分几何、贴图和远近裁剪。城内橱窗看 heritage/windows.js，其他地区共用 district-materials.js。 | `cities` `browser` |
| 17 其他王国、疆域和气候边界、主城分布 | `atlas.js:35 site` → `atlas.js:59 nearby` → `atlas.js:90 territory` → `city-plan.js:119 legacyDistricts` | 分开核对城址、区域归属及混合。kind 非 0 走另一套城区生成，圣辉特有资产不能代表全部王国。 | `territories` `cities` |
| 18 空岛、浮岛、天空岛踩空或穿透 | `airspace.js:40 islands` → `airspace.js:51 islandHeight` → `levitation.js:95 createIslands` → `airspace.js:65 surface` | life.js 负责创建可见岛体。把相同 x/z 输入解析高度和可行走表面，核对边缘三角形与可见轮廓。 | `train-3d` |
| 19 路径断开、道路、石桥、渡船、导航绕路 | `valley/network.js:13 createNetwork` → `valley/network.js:76 route` → `valley/plan.js:161 deck` → `movement.js:55 embark` | 核对路段端点是否真的相连、是否允许 ferry。桥面高度由 airspace.surface 汇总，船只显示与移动分别在 valley/scenery.js 和 movement.js。 | `stage2` `stage4` `valley-browser` |
| 20 圣辉巡礼、修道院、黄金圣树、观测台、圣殿、风车 | `saints/plan.js:17 landmarks` → `saints/district.js:53 createSaints` → `saints/journal.js:13 createJournal` | 对照 saints/survey.json、模型加载状态 saints 和发现范围。手记还合并东行驿道目的地。 | `stage3` `saints-browser` |
| 21 东行驿道、曦门城、松阶村、要塞、天空港、女神巨像、空中花园 | `marches/plan.js:20 destinations` → `marches/district.js:18 createMarches` → `marches/district.js:38 install` → `mere/district.js:40 install` | 核对东境批次、绘制距离与 borrowed 房屋。单看 eastroad.glb 可能漏掉银镜湖复用件。 | `stage4` `saints-browser` |
| 22 湖心亭、天穹长桥不显示、crossings | `marches/district.js:18 createMarches` → `marches/district.js:121 update` → `marches/district.js:150` | 两者共用 crossings.glb。模型到达后还要核对 skybridge 依赖 saints、lotus 依赖 mere 的 ready 条件，以及低档可见距离。 | `stage4` `saints-browser` |
| 23 银镜湖、湖畔村落、瀑布、silvermere.jpg 加载失败 | `mere/plan.js:46 parts` → `mere/district.js:33 createMere` → `mere/district.js:148` | 该 jpg 是兼容历史部署的 GLB 容器。先核对加载响应、Meshopt、批次距离和 stats().mere。瀑布细节看 mere/cascade.js。 | `mere` `mere-browser` |
| 24 霜冠峡谷、雪桥、凛冬雪山模型加载失败 | `frost/plan.js:36 parts` → `frost/district.js:107 createFrost` → `frost/district.js:193` | 走动态 ?url&inline 导入。检查 stats().frost、雪面与桥面高度。浏览器脚本附加 frost 参数。 | `frost` `mere-browser` |

## 列车驾驶、交互与角色移动

| 现象或改动 | 优先查这些位置 | 如何缩小范围 | 回归入口 |
|---|---|---|---|
| 25 驾驶、转向、自动巡航、速度、刹车、倒车 | `main.js:595 keyboard` → `navigation.js:129 step` → `traction.js:17 createTraction` → `airspace.js:74 clearance` | 区分按键和拖杆输入、目标速度、实际速度、巡航阶段与前方净空。flight-engine.js 负责模型表现。 | `train-3d` `flight` |
| 26 无法降落、无法着陆、地面有障碍、车门外不平、选点失败 | `main.js:164 rebuildSurvey` → `navigation.js:113 land` → `navigation.js:75 guideLanding` → `landing.js:30 surveySite` | 传入同一 x/z 和 yaw，读返回的 issue。核对落脚点、坡度、岸边、屋顶和 scene.blocked，再看自动搜索范围。 | `train-3d` `stage2` `stage4` |
| 27 下车、上车、按 E 没反应、点击无效、互动错误 | `main.js:295 near` → `main.js:384 act` → `main.js:449 interact` → `scene.js:296 hit` | 先看 mode、busy、pendingExit、landed、crossing 与距离。分别测试 E、底部按钮和射线，观察是否被更高优先级动作截走。 | `train-3d` `browser` |
| 28 穿墙、卡住、行走、跳跃、台阶、地板、陷入地面 | `movement.js:159 walk` → `movement.js:171 canStand` → `scene.js:124 blocked` → `airspace.js:65 surface` | 角色局部坐标先转世界坐标。核对 rooms.floor、桥面、空岛和 ground 的顺序。rooms.blocked 返回 false 与 undefined 会走不同分支。 | `train-3d` `stage9` |
| 29 触屏、手机摇杆、拖动、视角、键盘卡键 | `main.js:751 moveStick` → `main.js:664 releaseInput` → `movement.js:134 drag` → `movement.js:203 update` | 检查 pointer capture、失焦清键、模式切换、指针取消和弹窗占用。移动端附加 --mobile。 | `browser` `train-3d` |
| 30 车厢重建、空中列车外观、车头、引擎、Blender 车模无变化 | `scene.js:96 createScene` → `coach.js:787 createCoach` → `flight-engine.js:203 flightEngine` → `coach.js:755 distantCoach` | 当前列车由程序组装。未在网页入口依赖中追到 luxury_private_carriage.glb。远景简模与近景车厢分别检查。 | `frames` `browser` |
| 31 驾驶舱门、卧室门、卧铺隔门、窗帘、床头灯、双人开关不同步 | `coach.js:450 createPartitionDoor` → `movement.js:203 update` → `scene.js:296 hit` → `cabin-life.js:26 applyFixtures` | 车内 Z 为 −6.074 和 4.045。检查开关意图、门扇实际 gap、另一人占道以及预设路线临时让行。床头灯检查独立发光材质及点光源。 | `cabin` `cabin-browser` `browser` |
| 32 室内进不去、南岭酒馆、曦门商会、住宿、门开了仍有墙 | `rooms/plan.js:50 createEntrance` → `rooms/district.js:123 load` → `rooms/district.js:170 hitDoor` → `scene.js:124 blocked` | 可进入建筑由 rooms/plan.js 的 venues 决定。看 rooms 状态、激活距离、门扇、家具占地和外壳显隐。靠近酒馆与商会分别验证。 | `stage9` `rooms-browser` |
| 33 航图、街图、引路、定位箭头、目的地 | `chart.js:7 createChart` → `heritage/street-map.js:45 streetMap` → `saints/journal.js:97 guideTo` → `valley/network.js:92 walkGuide` | 区分世界航图、王都平面图和手记引路。看传给地图的是列车还是步行位置，核对道路锚点。 | `saints-browser` `valley-browser` |

## 居民、冒险和经济

| 现象或改动 | 优先查这些位置 | 如何缩小范围 | 回归入口 |
|---|---|---|---|
| 34 NPC、商贩不见、居民、巡逻、商队、对话 | `life.js:560 createLife` → `valley/daily.js:103 createDailyLife` → `life.js:639 near` → `heritage/routines.js:22 routines` | 原王都居民与河谷商队分开排查。先核对游戏小时、距离、市场营业状态，再看实例分配和 near 的候选。 | `stage6` `daily-browser` |
| 35 金穗牧场、羊群、放牧、农民作息 | `valley/workday.js:92 workday` → `valley/workday.js:70 grazing` → `valley/sheep.js:95 createFlock` → `life.js:661 update` | 核对时段、牧场围栏、实例数量和房间访客分流。 | `stage10` `workday-browser` |
| 36 鲸、飞鸟、生物、猎鹰动画 | `life.js:82 leviathan` → `wildlife/whale.js:44 whaleSkin` → `wildlife/falcon.js:28 sunfalcon` → `life.js:560 createLife` | 先确认生成位置、可见性和 update，网格数据另见 wildlife/sunfalcon.js。用同一时段和相机重复观察。 | `手测` |
| 37 任务卡住、第一桶春蜜、青梨、遗迹、交付、护送 | `adventure/book.js:31 context` → `adventure/ledger.js:35 quests` → `adventure/ledger.js:145 act` → `adventure/ledger.js:123 tick` | 核对任务 key、阶段、可用时段、步行半径和 escort 里程。冒险面板打开时传给任务 tick 的 dt 为零。 | `stage7` `adventure-browser` |
| 38 商会订单、动态物价、交易、行囊、库存、货运 | `adventure/ledger.js:161 trade` → `adventure/economy.js:66 quote` → `adventure/economy.js:128 contract` → `adventure/economy.js:195 advance` | 核对 expectedPrice、市场、声望容量、补货和时间。adventure/relay.js 是货运模拟，联机消息看 multiplayer-server.js。 | `stage8` `guild-browser` |
| 39 奇遇、节庆、动态事件、刷不出、重复领取 | `adventure/encounters.js:73 createEncounters` → `adventure/encounters.js:105 act` → `adventure/scenery.js:204 createEncounterScenery` → `adventure/events-page.js:8 renderEvents` | 奇遇轮次用 economy.data.elapsed，营业时间用 hour。调天空时间只改变部分条件，另查 token、距离和跨轮记录。 | `stage11` `encounters-browser` |
| 40 刷新丢档、进度丢失、背包清空、任务存档 | `adventure/ledger.js:15 saveKey` → `adventure/ledger.js:75 createAdventure` → `adventure/ledger.js:104 save` → `saints/journal.js:13 createJournal` | 先核对 origin、WORLD_ID、存储可用性、版本和容量校验。巡礼与冒险分键，书籍进度另查阅读模块。复现时保留原记录。 | `stage7` `stage8` `stage11` |

## 双人联机、音频、书架和发布

| 现象或改动 | 优先查这些位置 | 如何缩小范围 | 回归入口 |
|---|---|---|---|
| 41 联机失败、版本不兼容、WebSocket 断线重连、刷新丢失座位 | `multiplayer.js:74 connect` → `multiplayer-server.js:143 attachMultiplayer` → `cabin-life.js:106 handle` | 协议 skybound-v2，核对 WORLD_ID、子协议转发、welcome.resumed、房间与原标签页。意外断开保留 30 秒，主动离开立即释放。 | `companions` `multiplayer` `cabin` `cabin-browser` |
| 42 队友漂移、远端抖动、同车不同步、人物瞬移、转身抽动 | `snapshots.js:50 playerSnapshot` → `multiplayer-server.js:256 sanitizeState` → `snapshots.js:6 snapshotBuffer` → `scene.js:144 drawPeer` | 车内直接发送列车局部姿态并挂到 car，field 发世界坐标。检查上次到包时间、跨 ±π、跨 256 米原点、距离和 view 显隐。列车驾驶权见 51。 | `cabin` `cabin-browser` |
| 43 挥手、击掌、猜拳、互动超时、动作不同步 | `online.js:57 onAction` → `multiplayer-server.js:46 gesture` → `companions.js:11 withinReach` → `multiplayer-server.js:25 playRound` | 两边检查动作距离、姿态、邀请时间和出拳顺序。动画显示追到 traveler.js 的 trigger。 | `companions` `手测` |
| 44 音箱、音乐、合听、没有声音、环境音、snow.mp3 | `music.js:101 sync` → `music.js:159 receive` → `multiplayer-server.js:78 receive` → `ambience.js:257 createAmbience` | 音乐同步与环境音分开。先核对用户手势、加入合听、标签页可见性和本机音量。snow.mp3 为可选本地录音，Git 已忽略。 | `companions` `手测` |
| 45 书架为空、登录、书库接口 404、跨域 | `reader.js:26 loadBooks` → `apps/web/js/book-catalog.js:76 refreshCatalogBooks` → `apps/web/js/runtime-paths.js:26 withAppBase` → `apps/web/vite.train.config.js:29` | 看 /digital-study/ 代理与 TRAIN_ORIGIN。后端独立运行。区分游客与登录用户，样例书只验证客户端交互。 | `browser` `手测` |
| 46 EPUB 打不开、阅读进度、滚动、切换书籍、笔记 | `reader.js:492 renderEdition` → `reader.js:146 openEpub` → `apps/web/js/epub-reader.js:914 createEpubReaderPage` → `reader.js:87 trackPosition` | 分清 EPUB 与普通文本路径。对照 epub-reader-storage.js、book-resources-client.js 的 updateResourceProgress 和 notebook.js。真实 EPUB 需实际书源。 | `browser` `手测` |
| 47 构建报错、静态资源 404、部署路径、线上版本错误 | `apps/web/vite.train.config.js:8` → `.github/workflows/train.yml:27` → `deploy/train/receive.py:29 verify` → `deploy/train/openresty.conf:1` | 对照下文发布差异。先确认产物、版本文件、接收器和路由的对应关系。检查流程不需要推送或发布。 | `build` `py` |
| 48 F3 调试面板、文明密度、性能数据、地图采样 | `world-debug.js:26 createWorldDebugPanel` → `world-debug.js:46 renderMap` → `world-debug.js:184 update` → `world-baseline.js:120 inspect` | 确认面板是否打开。帧间隔按成功绘制计，地图采样有额外开销。追踪 density 和 siteScore 时保留世界坐标。 | `stage0` `stage1` |
| 49 交互提示、抢座、座椅占用、双人床、触屏坐下、家具状态校验 | `cabin.js:49 nearby` → `cabin-life.js:92 visit` → `cabin.js:132 interactCabin` → `multiplayer-server.js:78 receive` | 先比较朝向、距离和隔墙，再查 people[].place。测试两端同时面向同一座按 E 和点提示。快捷移动会先到过道再请求占用。 | `cabin` `cabin-browser` |
| 50 单人睡眠、双人睡眠、快速休息、唤醒请求、天亮、黑屏 | `cabin.js:84 advanceClock` → `multiplayer-server.js:69 advance` → `cabin-life.js:41 restChanged` → `cabin-life.js:163 update` | 区分躺下与入睡，所有房间成员在线且 rest 为 sleep 才会加速。检查 remaining、eyelids、pose.quiet。酒馆入口看 venueAction。 | `cabin` `cabin-browser` `rooms-browser` |
| 51 列车运动、接管驾驶、飞行不同步、旅伴下车 | `cabin-life.js:22 sendState` → `multiplayer-server.js:78 receive` → `navigation.js:220 adopt` → `cabin-life.js:163 update` | 只有 pilot 推进本地飞行控制器，跟随端按服务端时间插值。接管从末个有效飞行帧开始。有人在户外时锁定起飞。 | `train-3d` `cabin-browser` |
| 52 睡姿、坐姿、动作、脚步声、呼吸声、空间音效 | `scene.js:144 drawPeer` → `traveler.js:121 update` → `ambience.js:145 update` | 区分停包、隐身、动作和骨骼朝向。先由用户手势开启环境音，再对比车内、户外和睡眠。音乐单独衰减。 | `cabin-browser` `手测` |
| 53 背包、行囊、物品、启程补给、提灯、远望镜、青梨、春茶、印记 | `adventure/pack.js:87 createPack` → `adventure/inventory.js:22 createInventory` → `adventure/ledger.js:75 createAdventure` → `movement.js:159 walk` → `scene.js:207 draw` | 按 I。市集与消耗共用 state.bag，装备与委托物不占货格。核对 inventory.data、world.gear() 和世界存档。 | `pack` `pack-browser` |
| 54 载具收藏、切换载具、航程积累、涂装、车身变色、UFO、解锁 | `adventure/pack.js:56 fleetPage` → `adventure/fleet.js:13 createFleet` → `adventure/fleet.js:46 record` → `snapshots.js:38 flightSnapshot` → `scene.js:207 draw` | 按 K。累计 odometer 增量，排查换房和换驾驶员的基线。区分个人选择、房间涂装与插画预览。UFO 只有锁定图鉴。 | `pack` `pack-browser` `cabin-browser` |
| 55 PVP、和平、自由对战、车内攻击、野外决斗、邀请、倒计时、认输、断线恢复 | `main.js createCombatClient` → `combat/client.js command` → `multiplayer-server.js receive` → `combat/server.js toggleFree、beginFree、intent、advance、join、leave` | 步行 V 拔出，按 P 切换个人攻击伤害，关闭者仍可被击中。查 `journey.combat.state` 的 mode、space、match 和 fighters[].free。车内用 `cabin.js cabinClear` 与局部坐标，户外含城镇用 `combat/world-server.js`。邀约比赛保留野外 1–12 米和竞技场金圈规则。 | `combat` `combat-browser` |
| 56 近战、格挡、闪避、隔墙、硬直、重复扣血、魔力、箭、战败 | `combat/armory.js skill` → `combat/server.js move、release、flight、strike` → `combat/world-server.js battlefield` → `combat/collision.js` | 服务端检查动作序号、装备、朝向、射程、资源和路径。位移纠正看 revision，世界坐标眼高是地面加 1.65 米。 | `combat` `combat-browser` |
| 57 骑士称号、累计胜场、拔剑、武器切换、双刃、手臂挥击、拖尾、锁定、手机长按连击 | `combat/honors.js record` → `adventure/inventory.js equip` → `combat/client.js handle、repeatAttack、update` → `combat/view.js rig` → `combat/arms.js createArmMotion` → `traveler.js` | I 选武器，V 展开，1–7 换装。触控布局在 `combat/hud.css`，连击等中继回执。用 `journey.world.battle.stats()` 的 arm 和 peerArm 核对双方肩、肘及手腕。武器见 `combat/regalia.glb` 及 `scripts/forge-skybound.py`。 | `pack` `combat` `combat-browser` |
| 58 日冕骑士竞技场、南门、拱廊、竞技边界 | `chart.js arena-view` → `combat/grounds.js arena、gradeArena、arenaBlocked` → `combat/arena.js build` → `combat/zones.js zone` | 航图选圣辉王国，俯瞰南门后降落。停靠点 (156.25,82)，往北进入半径 15 米的场心。地面、飞行净空及植被分别查 land、airspace、terrain-worker。 | `combat` `combat-browser` |
| 59 生物、雪山、遗迹、刷怪、领地、安全区、跨区块 | `ecology/registry.js register` → `ecology/habitat.js habitat、births、sanctuary` → `ecology/simulation.js refresh、update` | 查出生块而非当前坐标。检查种子、气候、小时、地面、碰撞、视距与 fallen。4 处地面整形和停靠点见 `ecology/sites.js`。 | `ecology` |
| 60 金枝原鹿、霜原巨狼、远古树灵、遗迹禁卫、泰坦岩魔、熔焰古龙、苍穹云鲸 | `ecology/simulation.js wander、fight、steer、warn` → `ecology/path.js detour` → `combat/world-server.js clear` | 查仇恨、集群、预警落点、缠根、反击和半血转阶段。云鲸随迁徙取景看 `movement.js frameLandmark`。 | `ecology` `wildlife-browser` |
| 61 PVE、合作讨伐、首领、倒地救援、撤离、掉线、伤害同步 | `combat/client.js command` → `combat/server.js intent、ecology、strike、finish` → `multiplayer-server.js forget` | G 同房，B 讨伐，下车 V。首次讨伐按钮等武器和目标模型就绪。查 `journey.combat.state` 的 mode、targets、members、paused 及各自的 receipts。房间同一时刻只进行一场战斗。 | `pve-browser` `combat-browser` |
| 62 首杀、讨伐委托、掉落、辉币、神器碎片、头饰 | `ecology/journal.js renderHunts` → `combat/server.js award` → `ecology/rewards.js grant` → `adventure/ledger.js` | 伤害或救援贡献决定资格，出生 ID 和结算时间去重。查本机存档 hunts 与 bag。累计 2 杀自动结委托，6 片可合成群星之冕。 | `ecology` `pack-browser` |
| 63 生物建模、骨骼、模型 LOD、池、特效、空间音效 | `scripts/awaken-skybound.py` → `ecology/models/*.glb` → `ecology/view.js borrow、draw、discharge` → `ambience.js` | 开发环境查看 `journey.world.wild.stats()`，区分原有景观动物（36）和有稳定身份的实体。 | `wildlife-browser` `pve-browser` |

## 魔法纪元 · 六系、成长与学院

| 现象或改动 | 优先查这些位置 | 如何缩小范围 | 回归入口 |
|---|---|---|---|
| 64 施法、典籍、魔力、冷却、法术没命中 | `magic/spells.js` → `magic/book.js createSpellBook` → `combat/client.js send` → `combat/server.js intent、release、flight、strike` | G 建房，下车 V，U 配置 Z/C/N/Y。检查 match、seq、grounded、姿态、魔力、ready、cd 和视线。 | `magic` `magic-browser` |
| 65 附着、双人合击、融解、超载、重复控制、治疗复活 | `magic/reactions.js attach、control` → `magic/server.js hit、release、resist` → `combat/server.js strike、award` | 对同一存活目标 4.8 秒内接续不同系，检查 mark、reaction.owners、rootUntil、receipts。 | `magic` `ecology` |
| 66 职业、属性、天赋、技能树、亲和、熟练度、换房丢进度 | `magic/growth.js study、resolve` → `magic/profiles.js createProfiles` → `multiplayer-server.js`、`multiplayer.js` | 核对中继持久目录、浏览器来源与世界，切勿贴出角色票据。高级技能在导师或图书馆学习，专精在研究室选。 | `magic` `magic-browser` |
| 67 冰桥、御风、照明、刻锚、归锚、守护阵、跨块消失 | `magic/entities.js manifest、bridgeFloor、lift` → `magic/server.js prune、travel` → `movement.js`、`combat/world-server.js` | 比较房间 magic、所有者、起止时间、cells、地面高度与 revision。 | `magic` `magic-browser` |
| 68 苍穹魔法学院、导师、训练、试炼、传送大厅 | `chart.js academy-view` → `magic/campus.js stationAt、campusWall` → `magic/server.js lesson、practice` → `magic/view.js campus` | 南岸停车 (496.25,−439)，朝北入门，西南练习，东南试炼。校对场景、空域、碰撞和植被避让。 | `magic` `magic-browser` |
| 69 法阵、冰晶、分支闪电、空间扭曲、魔法性能与声音 | `magic/view.js effect、construct、draw` → `film.js`、`ambience.js` | `journey.world.magic.stats()` 看模型加载、特效槽、粒子、临时实体和灯光。固定机位比较渲染帧间隔。 | `magic-browser` |

## 苍穹战争 · 独立飞行、协作与天空委托

| 现象或改动 | 优先查这些位置 | 如何缩小范围 | 回归入口 |
|---|---|---|---|
| 70 机库、出航、切换、撤离、列车悬停 | `adventure/pack.js fleetPage` → `main.js keyboard` → `vehicle/client.js open、send` → `multiplayer-server.js airIntent` | 列车内按 Y。检查武器、休息、房间连接、房间首次 flight、rider.vehicleId。离线也走 createAirRoom。 | vehicle、pack-browser |
| 71 独立驾驶、预测、漂移、移动舰体、舱门碰撞 | `vehicle/flight.js steer、stride` → `vehicle/simulation.js input、move` → `vehicle/view.js prepare、draw` → `scene.js draw` | 比较 `journey.air.ship.position` 世界米与 crew 的局部 x、z，检查 500 ms 输入超时、视角、父节点和 256 米浮动原点。 | vehicle、vehicle-browser |
| 72 岗位、交接、靠近、停泊、转移、断线恢复 | `vehicle/room.js intent、transfer、leave` → `multiplayer-server.js sendAir、remove` → `cabin-life.js handle` | 舰长先悬停，第二人在机库登舰。检查 owner、pilot、crew、docked、paused 和原标签页重连票据。 | vehicle、vehicle-browser、cabin-browser |
| 73 空战决斗、和平、锁定、炮弹、护盾、损伤、维修 | `vehicle/room.js intent` → `vehicle/simulation.js launch、fly、impact、repair` → `magic/reactions.js attach` | T 切换，舰务邀请，双方确认。对照时钟 at、cooldown、energy、damage、shots 和 result。 | vehicle、vehicle-browser |
| 74 天空海盗、商船、巨龙、幽灵船、风暴、竞速 | `vehicle/events.js area、think、objective` → `ecology/habitat.js habitat` → `combat/server.js sortie` | 舰长按 M。看 `journey.air.state` 的 region、job、storm 和 ships。离线演练不写联机经验。 | vehicle、vehicle-browser |
| 75 Blender 舰模、舰内设施、弹道、引擎、触控和帧耗 | `scripts/forge-skybound-fleet.py` → `vehicle/models/*.glb` → `vehicle/view.js`、`vehicle/client.js`、`vehicle/style.css`、`ambience.js` | 使用 C 和拖动切换视角，`journey.world.air.stats()` 查看已加载模型、旅伴与粒子。 | vehicle-browser、build |

## 八国纷争 · 阵营、边境与中继

| 现象或改动 | 优先查这些位置 | 如何缩小范围 | 回归入口 |
|---|---|---|---|
| 76 国界、村镇、桥梁、驻地穿模、飞行净空 | `war/atlas.js district、sites` → `war/outposts.js` → `combat/collision.js`、`airspace.js`、`terrain-worker.js` | 晨星大陆的国名与主城取自 atlas.capitals。政治归属保存在 lands，气候、种子与地貌仍按原版。 | war、stage2、country |
| 77 结盟、宣战、停战、补给、王城防御与收复 | `war/strategy.js chooseFront、diplomacy` → `war/campaign.js declare、tick、settle` | 检查同一房间的 time、war、last、relations 和军团士气。先区分主动集结、自动开战和外交冷却。 | war |
| 78 军团反击、编队、离场回写、技能误伤 | `war/field.js createField` → `ecology/simulation.js fight、steer` → `combat/server.js ecology、strike` | 以 force 区分军团，side 是寻路转向。145 米内才实体化。近战和魔法需通过 Combat 校验。 | war、combat-browser、pve-browser、magic-browser |
| 79 加入国家、军衔、通缉、委托、军情地图 | `war/client.js createWarClient` → `chart.js update` → `war/campaign.js order`、`war/strategy.js mission` | 收起武器按 N。军旗 15 米内运送补给。核对 `journey.war.me`、`journey.war.state`。 | war-browser |
| 80 空中舰队战、护送、海盗与贡献 | `war/server.js fleet、complete` → `vehicle/room.js intent` → `vehicle/events.js start、think`、`vehicle/simulation.js canAttack` | 应征后从列车 Y 出航，前线 420 米内按 M。核对战役号、舰长与乘员所属国。 | vehicle、war、war-browser --fleet |
| 81 双端归属、重启丢档、重复勋章 | `multiplayer-server.js attachMultiplayer` → `war/server.js restore、publish、flush` → `multiplayer.js`、`online.js` | 复用原房间号与私有角色凭据。只对本人下发 me。查看 profiles 目录下的 campaigns，不能把凭据写入日志。 | war-relay、cabin-browser |
| 82 军旗、驻军换色、商队、占领后对话、战场负载 | `scripts/forge-skybound-legions.py` → `war/view.js createWarView`、`war/client.js trade、dialogue` → `adventure/economy.js` | 开发版查看 `journey.world.war.stats()` 和 `journey.war.units`。比对地面镜头和车内裁剪。 | war-browser、build |

### V12.1 地表与自然资产

| 现象或改动 | 优先查这些位置 | 如何缩小范围 | 回归入口 |
|---|---|---|---|
| 83 地表材质、岩层、山脉积雪、PBR 高度混合 | `terrain.js:48 createTerrain` → `geology/surface.js:23 createSurface` → `geology/surface.glsl:42 surfaceAt` → `geology/surface.glsl:23 heightWeight` | 比对 range 和 prairie，检查地形原点跨 4096 米、纹理加载、坡度和雪线。海拔与碰撞查 10。 | `stage5` `lod` `landforms-browser` |
| 84 湖岸卵石、浅水、湿润带、扫描岩石 | `water.js:37 createWater` → `flora.js:20 boulder` → `flora.js:68 stoneMaterial` | 对照 gravel 和 boulder。岸上与水下共用 riverColor，模型见 geology/boulders.js，实例位置和碰撞沿用 Worker。 | `lod` `stage5` `build` |
| 85 草丛、草地风向、草根悬空、自然资产授权 | `wildlife/canopy.js:7 canopyMaterial` → `wildlife/canopy.js:66 canopy` → `flora.js:192 plant` | 对照 pasture 和 valley。草簇用图集第 4 号格，原始授权见 geology/terrain-licenses.txt，烘焙命令见 V12.1 文档。 | `stage5` `landforms-browser` |

## 复现点与观测方法

以下是 `codex/train` 世界 `73a4b15e-7` 的定位参考。Y 向上，北为 −Z，单位为米。地标中心、主城中心、俯瞰点与安全停靠点有区别。用 M 航图前往，落地仍由 `surveySite` 校验。道路数组常用 `[x,z,y]`，勿按 Three.js 的 `[x,y,z]` 解读。

| 地点 | 规划键或城址 ID | 世界 X | 世界 Z | 查表 |
|---|---|---:|---:|---|
| 圣辉王国 · 曙光王都 | `0,0` | -395 | -48 | 15 |
| 苍穹魔法学院 | `academy` | 500 | -480 | 68 |
| 日冕骑士竞技场 | `arena` | 160 | 44 | 58 |
| 圣辉王国 · 西陲石脊 | `den-titan` | -806 | -344 | 59–61 |
| 凛冬王国 · 霜牙雪岭 | `den-wolf` | -9087 | -9495 | 59–61 |
| 永恒之森 · 翠冠林 | `den-elder` | -9144 | -250 | 59–61 |
| 圣辉王国 · 失落圣殿禁卫 | `den-guard` | 712 | -207 | 59–61 |
| 熔火之域 · 赤焰火口 | `den-dragon` | 8548 | 9126 | 59–61 |
| 苍穹之境 · 逐风云海 | `den-whale` | -1160 | -9320 | 60、63 |
| 苍穹之境 · 云上庭 | `0,-1` | -519 | -9431 | 18 |
| 永恒之森 · 翡翠树庭 | `-1,0` | -9811 | -208 | 17 |
| 凛冬王国 · 霜冠堡 | `-1,-1` | -9609 | -9219 | 17 |
| 黄金帝国 · 琥珀城 | `1,0` | 8889 | -37 | 17 |
| 熔火之域 · 烬都 | `1,1` | 8891 | 9281 | 17 |
| 蔚蓝海境 · 潮汐城 | `0,1` | -323 | 9219 | 17 |
| 失落之地 · 遗忘神都 | `-1,1` | -9462 | 9271 | 17 |
| 翡翠溪贸易镇 | `town` | 336 | 364 | 14 |
| 金穗村 | `village` | 616 | 268 | 14 |
| 南岭驿站 | `post` | 216 | 304 | 14 |
| 云巅修道院 | `abbey` | 1162 | 34 | 20 |
| 星辰观测台 | `orrery` | 568 | 830 | 20 |
| 黄金圣树 | `tree` | 253 | 708 | 20 |
| 英灵纪念谷 | `memorial` | 1056 | 429 | 20 |
| 失落圣殿 | `temple` | 710 | -223 | 20 |
| 黄金风车原野 | `mill` | 804 | 357 | 20 |
| 圣辉天穹长桥 | `skybridge` | 1144 | 186 | 22 |
| 皇家空中花园 | `garden` | 1474 | -52 | 21 |
| 圣辉天空港 | `port` | 1826 | -126 | 21 |
| 圣辉女神巨像 | `goddess` | 2152 | -80 | 21 |
| 圣辉边境要塞 | `fort` | 3544 | 142 | 21 |
| 圣镜湖心亭 | `lotus` | 6 | -104 | 22 |
| 曦门城 | `city` | 1826 | -8 | 21 |
| 松阶村 | `mount` | 2756 | -84 | 21 |
| 银镜湖俯瞰点 | `mere` | -45 | -2 | 23 |
| 霜冠峡谷俯瞰点 | `frost` | -9540 | -9561 | 24 |

坐标来自 atlas.capitals、valley/plan.settlements、saints/plan.landmarks、marches/plan.destinations 和 mere、frost 的 overlook。选址调整后应重新读取这几处数据。

开发服务器用 [本地调试页](http://127.0.0.1:5188/train-3D-2/?debug=1) 或按 F3。页面初始化完成后，以下只读探针可在开发版浏览器控制台执行。生产构建未暴露 `window.journey`。若画面已回退，先从控制台原始异常判断，旧的调试引用可能已经失效。

```js
const j = window.journey
if (j) {
  const p = j.motion.location()
  console.log({mode: j.motion.body.mode, player: p, low: j.world.low,
    quality: j.settings.quality, train: {x:j.train.x, y:j.train.y, z:j.train.z}})
  console.table(j.world.stats())
  console.log(j.world.debug.inspect(p.x, p.z))
}
```

- 看地形是否进入 `ready`，以及 `pending` 是否持续累积。观察 `tiles`、`preloaded`、`calls`、`triangles`。地图展开会带来额外开销。拍性能对比时固定路线、分辨率、画质和面板状态。
- 看局部资产的 `mere`、`frost`、`saints`、`crossings`、`marches`、`rooms`。远离时可能正常处于 unloaded。靠近后若 failed 查资源请求与解析异常，若 ready 但不可见查批次裁剪、跨区域依赖和偏移。
- **金穗村有麦田却没房子**　先在 (616, 268) 附近看 `j.world.stats().mere`，再对照 `valley/plan.js` 中的 structures 和 `mere/district.js:51` 的 lots。若规划里已有房屋，继续排查装配和可见距离。此时重复调整选址噪声很难解释症状。

## 修改前需要一起看的模块

| 变更 | 需要一起核对的内容 |
|---|---|
| 地形、道路、聚落 | 勘测用 `land.naturalGround`，整地后网格用 `land.ground`。查看 `plan.js` 的 shape、reserved、blocked、deck、roof 或 rooftop，随后核对散布、碰撞、净空、道路与模型。 |
| 重算三份勘测文件 | 依次检查 `scripts/plan-skybound-valley.mjs`、`scripts/plan-skybound-saints.mjs`、`scripts/plan-skybound-marches.mjs`。直接执行会写入对应的 survey.json。只排查时先跑 stage2、stage3、stage4 比对，确认要更新世界后再重算并审查差异。 |
| 世界身份、多人房间 | `world-config.js` → `atlas.WORLD_ID` → `multiplayer.js`、`multiplayer-server.js`、`saints/journal.js` 和 `adventure/ledger.js`。巡礼有从 6 到 7 的特定迁移，不能假设冒险也有相同迁移。 |
| 角色与列车位置 | `movement.body` 和 `motion.location()` 所在坐标系不同。`playerSnapshot` 只在户外发送世界坐标。车内直接发送局部坐标，渲染由 `car` 继承俯仰、横滚与转向。镜头在 view 时另有自己的位置。 |
| 页面持久化 | 偏好 `train2.*`、房间 `skybound.room`、会话票据 `sessionStorage.skybound.ticket.<WORLD_ID>.<room>`、巡礼 `skybound.saints.<WORLD_ID>`、冒险 `skybound.adventure.<WORLD_ID>`、阅读 `train:<用户或@guest>:*`。不同域或端口的 localStorage 独立。 |
| 发布、预览与书库 | Vite 和 Actions 的目标均为 `/train-3D-2/`。仓库的 `deploy/train/receive.py` 仍写有 Digital-Study 与 `/train/`，`openresty.conf` 也示例了旧静态路径。另有 `publish-3d2.py` 处理 tar 包，工作流打包为 ZIP。区分实际服务器安装版本和仓库样例，不能据此断言线上故障。 |

### 模型从哪里来

下表中的 .blend 位于根目录 `assets/`，烘焙脚本位于 `scripts/`，运行资源以 `apps/web/train/` 为根。模型装配还受节点命名、Meshopt 解码、共享材质和切换距离影响。完整工序见根 README 的阶段段落及 `docs/silvermere/README.md`、`docs/frostcrown/README.md`。

| 区域 | 工程与制作脚本 | 实际资源与加载入口 |
|---|---|---|
| 银镜湖及复用房屋 | Silvermere.blend · bake-skybound-mere.py | `mere/silvermere.jpg` → `mere/district.js:148` |
| 霜冠峡谷 | Frostcrown.blend · bake-skybound-frost.py | `frost/frostcrown.glb` → `frost/district.js:193` |
| 圣辉巡礼 | Saintlight.blend · bake-skybound-saints.py | `saints/saintlight.glb` → `saints/district.js:182` |
| 东境及两座跨区地标 | Eastroad.blend · bake-skybound-marches.py | `marches/eastroad.glb`、`marches/crossings.glb` → `marches/district.js:23` 附近 |
| 酒馆与商会 | Hearths.blend · bake-skybound-rooms.py | `rooms/hearths.glb` → `rooms/district.js:126` |
| 苍穹魔法学院、导师与法器 | forge-skybound-academy.py · Blender 后台 | `magic/academy.glb` → `magic/view.js campus` |
| 军团、武器、战旗、要塞与巡航艇 | forge-skybound-legions.py · Blender 后台 | `war/legions.glb` → `war/view.js createWarView` |
| 车厢资产 | luxury_private_carriage.blend | 仓库有 `assets/luxury_private_carriage.glb`，改当前画面先读 `coach.js`。 |

## 如何验证

V6 用 `pnpm verify:war` 运行规则和临时双端中继。启动 Vite 后分别跑 `node scripts/verify-skybound-war-browser.mjs` 和加 `--fleet` 的版本，见 [军情验证](docs/nations.md)。

V5 运行 `pnpm verify:vehicle` 和 `node scripts/verify-skybound-vehicle-browser.mjs`。后者需要 Vite 与两个独立浏览器上下文，包含触摸长按、延迟与输入丢失、断线后恢复和实际提交帧间隔统计。环境与已知边界见 [载具战斗](docs/vehicle-combat.md)。

从仓库根目录运行。根项目声明 Node ≥22，当前工作流用 Node 24、pnpm 11.19.0。应用依赖 Three.js 0.180.0、Vite 7.1.5、ws 8.18.0。按需要执行 `pnpm install`、`pnpm dev`。默认地址为 `http://127.0.0.1:5188/train-3D-2/`，端口冲突时以终端打印的地址为准。

| 表中写法 | 命令及前提 |
|---|---|
| stage0 到 stage11、cities、lod、companions、mere、frost、territories | `node scripts/verify-skybound-名称.mjs`，例如 `node scripts/verify-skybound-stage8.mjs`。companions 自建临时中继。 |
| train-3d、build、verify | `node scripts/verify-train-3d.mjs`、`pnpm build`、`pnpm verify`。后者在当前 main 串行运行 29 个脚本，未包含所有浏览器检查。 |
| browser、各类 *-browser | 同样替换名称，例如 `node scripts/verify-skybound-rooms-browser.mjs`。需要开发服务器和可用的 Playwright、Chromium。主浏览器脚本未指定 URL 时默认端口为 5194，建议显式设置。 |
| cabin、cabin-browser | `node scripts/verify-skybound-cabin.mjs` 已加入 verify。另跑 `node scripts/verify-skybound-cabin-browser.mjs`，需要 Vite 和 Playwright，两个独立上下文共享真实中继，详见[交接](docs/cabin-life.md)。 |
| pack、pack-browser | `node scripts/verify-skybound-pack.mjs` 验证存档、计时与收藏规则。另跑 `node scripts/verify-skybound-pack-browser.mjs` 覆盖键盘和触屏。联机外观及背包隔离由 cabin-browser 覆盖。 |
| combat、combat-browser | `node scripts/verify-skybound-combat.mjs` 已接入 verify。双端另跑 `node scripts/verify-skybound-combat-browser.mjs`，见[战斗文档](docs/combat.md)。 |
| ecology、pve-browser、wildlife-browser | `node scripts/verify-skybound-ecology.mjs` 已接入 verify。另跑 `node scripts/verify-skybound-pve-browser.mjs` 和 `node scripts/verify-skybound-wildlife-browser.mjs`。设置 `SKYBOUND_BOSS=dragon` 测古龙。详见[生态开发文档](docs/ecology.md)。 |
| magic、magic-browser | `node scripts/verify-skybound-magic.mjs` 已加入 verify。另跑 `node scripts/verify-skybound-magic-browser.mjs` 检查双端、换房与帧间隔，详见[魔法纪元](docs/magic.md)。 |
| multiplayer | `node scripts/verify-skybound-multiplayer.mjs`，需要 Vite 中继或已启动的独立中继。默认 5188，独立 `pnpm relay` 默认 5199 并需设置 `SKYBOUND_PORT`。 |
| flight、frames | `node scripts/skybound-flight.mjs high --photos --cruise` 和 `node scripts/skybound-frames.mjs capital street lake aerial grove night`。使用浏览器环境，另看 `docs/flight/stage5.md`。 |
| py、手测 | `python -m unittest discover -s deploy/train` 检查仓库接收器，需 PyJWT 和 cryptography。手测按上表场景复现，保留位置、模式和控制台证据。 |

在 PowerShell 的第二个终端设置浏览器回归环境。若已有真实书库，省略样例书变量。仅在本机使用样例书。

```powershell
$env:SKYBOUND_URL = 'http://127.0.0.1:5188/train-3D-2/'
$env:SKYBOUND_FIXTURE = '1'
node scripts/verify-skybound-browser.mjs --mobile
```

**发布注意**　`.github/workflows/train.yml` 声明向 codex/train 推送会触发构建和发布流程。它单独调用 build:train，未执行完整 pnpm verify。运行本地检查无需推送。

## 默认分支 main 的单独入口

| 现象或改动 | 优先查这些位置 | 如何缩小范围 | 回归入口 |
|---|---|---|---|
| M1 启动黑屏、首帧、WebGL、画质 | `main.js:423 boot` → `main.js:395 tick` → `scene.js:45 createScene` → `scene.js:84 draw` | 先定位原始异常，调画质看 scene.resize 与 film.createFilm。 | `build` `browser` |
| M2 地形、区块、LOD、树、山脉 | `terrain.js:136 plan` → `terrain-worker.js:18 generate` → `land.js:153 ground` → `flora.js:148 createFlora` | 地面函数和地形规划与 codex/train 的实现有差别。 | `lod` |
| M3 城镇、主城、王都、街区 | `atlas.js:26 site` → `civilization.js:105 city` → `heritage/dawn.js:13 buildDawn` → `heritage/plan.js:90 cityPlan` | 主要查王都规划及周围农田。此快照没有独立的 valley、saints、marches 目录。 | `cities` |
| M4 驾驶、降落、空岛、移动、碰撞 | `navigation.js:86 createFlightControl` → `navigation.js:60 surface` → `movement.js:77 walk` | 飞行表面在 navigation.js 中，未单列 airspace.js。 | `train-3d` |
| M5 列车、车厢、阅读、书架、EPUB | `coach.js:642 createCoach` → `reader.js:208 createReader` → `reader.js:146 openEpub` | 书库代理配置见 apps/web/vite.train.config.js。 | `browser` |
| M6 找不到联机、冒险、室内、奇遇、商会功能 | `main.js:423 boot` → `scene.js:45 createScene` | 这个提交没有对应模块。检查用户实际运行的分支、提交和部署版本，再决定是否参考 codex/train。 | `手测` |

main 的 `pnpm verify` 只串行运行 train-3d、cities 和 lod。需要新分支的 World ID、F3、勘测和联机命令时先确认文件存在。

## 给 AI 的最短工作说明

> 先确认所在分支、提交和工作区改动。按索引选出最相关的一行，只打开首要函数、直接调用者和对应测试。用可复现的证据区分数据、渲染、交互与同步问题。指出最可能的文件和函数、判断依据、最小改动范围、已执行及未执行的验证。索引和本地源码有差异时，以当前源码为准。

仓库内的 `.ai/find.mjs` 用本地快照查询。传入 `--main` 或 `--train` 可明确选择分支。可用 `node .ai/find.mjs check` 比对工作区，用 `node --expose-internals .ai/find.mjs refresh` 从本地 Git 工作区生成 `.ai/local.json`，保留两份原快照。更新会重建文件、符号和引用图。人工写的故障表、复现坐标和解释仍需按改动复核。用 `node .ai/find.mjs --train near 616 268` 查最近的三个已收录地点。加 `--json` 可供其他工具读取，用 `node .ai/find.mjs help` 查看更多示例。

**本次核对**　验证结果、复现环境及局限见[联机生活](docs/cabin-life.md)和[背包与载具](docs/pack.md)。旧版 main 的 M 系列用于历史对照。

**扫描边界**　依据 train 工作区和旧版 main 快照做静态分析。train 文本按 LF 归一化后计算摘要，JS/MJS 用语法树提取，Python 用定义行提取。依赖图覆盖静态导入、再导出、字面量动态导入、Worker、常见 URL 与 glob。动态拼接、运行时回调、服务器实装配置和二进制内部结构需另行核验。回归列是建议入口，不能据此推断每项已通过。
