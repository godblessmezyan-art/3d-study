# 苍穹旅人

独立仓库使用 `pnpm dev` 启动，`pnpm verify` 检查飞行、城市和地形，`pnpm build` 构建到 `apps/web/dist-train`，对应站点路径 `/train-3D-2/`。将环境变量 `TRAIN_ORIGIN` 指向书库站点即可联调同源阅读器。浏览器测试与截图命令见 [README](../README.md#验证)。

## 2026-12-19 曙光王都街市与远景

主街两侧有六个水果摊。白天从车站沿主街走到柜台前，使用「交谈」或按 E 可以看到各摊主的问候。摊主占用原有的六个居民名额，夜间离开。城内行人沿路线转身，行走速度控制脚步频率，坡道上的双脚分别采样地面高度。

住宅窗户按观察方向计算视线与虚拟房间的交点，显示不同深度的帘布、木梁和墙面。窗内空间仅用于渲染。远处的窗格只保留玻璃和灯光。花箱只在精细画质近景显示，旗帜和花箱不写入阴影或水面倒影。精细画质支持 HDR 时，265 米以外的谷底雾气随视线高度和天气变化。

用 [README](../README.md#验证) 中的浏览器命令复查。机位 `fruit` 可检查柜台与摊主，`produce` 和 `nightmarket` 对照同一摊位的昼夜光照，`streetfront` 和 `lamplight` 对照同一处窗景，`foothills` 检查山谷层次。

本轮在 Edge、Radeon 780M、1920 × 1080 精细画质下复测。相对 `86c408e`，主街每帧绘制调用从 378 增至 389，提交三角形从 1,440,442 增至 1,499,432。最后一轮主街平均 59.96 FPS，飞近路线的 480 帧平均 59.46 FPS，最长帧 35.8 ms。湖畔帧率在多轮测试中有明显波动，单轮成绩仅供参考。

## 2026-12-19 曙光王都光照与性能

城墙或建筑挡住全部水面时，渲染器根据异步遮挡查询结果跳过平面反射。湖畔机位保留倒影。步行时收紧阴影覆盖范围。首次加载时预先上传车厢纹理并绘制近景模型，减少飞近王都时的停顿。这会把一部分工作移到启动阶段，尚未单独测量启动耗时。

精细画质下，王都附近的金属和玻璃使用随日照、夜色和风暴变化的环境反射。主街加入星纹铺装、窗扇和灯罩细节，近处草地和湖岸增加花丛、碎石。花丛和碎石只在近景高画质下绘制，不参与阴影和镜面反射。列车内饰由各区域共用。

本机 Edge、Radeon 780M、1920 × 1080 精细画质的同机位记录如下。三角形数是各渲染阶段每帧提交的总量。飞近路线采样 480 帧，最长帧会受机器负载影响。基线使用阅读器占位模块，优化后使用真实阅读器和本地示例书，两次均未连接线上书库。

| 指标 | 优化前 | 优化后 |
| --- | ---: | ---: |
| 主街绘制调用 | 630 | 378 |
| 主街三角形数 | 2,152,623 | 1,440,442 |
| 城门三角形数 | 2,338,419 | 1,465,748 |
| 城门平均帧率 | 53.52 | 59.92 |
| 飞近第 95 百分位帧时间 | 20.2 ms | 19.9 ms |
| 飞近最长帧时间 | 87.5 ms | 38.9 ms |

## 操作

- 点击书本打开原阅读器。看窗外时保留阅读会话，返回继续阅读。1 回书桌、2 起身、3 驾驶、4 休息、V 车外、H 隐藏界面。
- 在驾驶室或车外，W 牵引、S 制动，松开后列车按惯性惰行，A、D 转向，Z、X 横移，Q 上升、E 下降，空格制动至悬停，L 起降。速度越高转向越重，驾驶舱两侧操纵杆也可直接拖动；屏幕上的 ＋ / − 点按调整定速，长按同一按钮牵引或制动。F 或屏幕上的“选点”可以打开近地测绘，选择附近平坦落点。降落前会检查地势，水面和过陡的地面不能着陆。
- 按 M 打开航图。“自动巡航入港”会飞过途经的地形并在目的地停靠。也可以用“跃迁至上空”快速抵达，点击飞行进度条可取消巡航。
- 从车门可在地面下车，也可在空中按 E 跳下。WASD 或摇杆控制方向，空格或右下角按钮切换缓降。高速落地会损失生命。跳下后列车会悬停，落地后选“返回列车”即可回到车厢。
- WASD 行走，按住 Shift 或将摇杆拖出外圈奔跑，E 与附近居民或车门互动。奔跑消耗精力，停跑后精力恢复。生命恢复得较慢。
- 航图可向四周翻页。每座港口的坐标由大陆格与世界种子决定。固定的初始大陆便于找回八种区域。航图中的地标记录保存在本机浏览器。
- 画质自动模式会根据帧耗时缩短视距，关闭近景动态阴影并降低像素预算。可手选精细。设置中可调整时刻、天气、昼夜速度和镜头过渡。

## 生成与扩展

`apps/web/train/atlas.js` 的世界种子、区域模板与港口坐标由地形 Worker、地图、文明和导航共享。新增地区时保持编号稳定，同步更新地貌配色、城市布局、居民话语和环境。地图坐标以米为单位，北为 -Z。浏览器直接加载随版本发布的几何数据、材质和贴图，重建金翎天隼和三拱凉廊时才需要 Blender。移动原点时相机、地形、船体与生物统一偏移，角色在舱内使用列车局部坐标。

`navigation.js` 执行起飞、转向、加减速、地形净空检查和进港。地面探索共用 `surface()`，空岛顶面来自同一组参数。地形与建筑采用各自的资源生命周期，常驻的可复用实例与逐块回收的几何体分开管理。WebGL 上下文丢失时保留书架。

## 对照的实现

- [ProceduralTerrains 调度器](https://github.com/jorgefsb/proceduralterrains/blob/3289c4b792c9e9890dc151c69054123d5c99e20f/src/engine/terrain/ChunkStreamScheduler.js) 与[侵蚀模拟](https://github.com/jorgefsb/proceduralterrains/blob/3289c4b792c9e9890dc151c69054123d5c99e20f/src/engine/terrain/erosion/erosionSim.js)提供了近处任务优先、移动后替换过期请求和分离侵蚀计算的参照。本项目采用固定 Worker 数量与按距离重新排队。
- [AskAlice 世界生成](https://askalice.github.io/threejs-worldgen/)的[散布规则](https://github.com/AskAlice/threejs-worldgen/blob/625146fb58354c77fe884b4553c6bb0583c331ad/packages/scatter/src/placement.ts)和[LOD](https://github.com/AskAlice/threejs-worldgen/blob/625146fb58354c77fe884b4553c6bb0583c331ad/packages/biomes/src/lod.ts)用于对照地物间隔、坡度限制和视距随高度变化的策略。
- [侵蚀模拟器](https://github.com/xiaokekeq/threejs-terrain-erosion-simulator/blob/a821519e52081de020444c6e5db311dccbf26184/src/simulation/SimulationEngine.ts)将降水、通量、泥沙、平流和热风化拆为连续计算步骤。这里的地貌根据坐标确定，避免离开区域后需要保留整张地图的逐帧水文状态。
- [SimonDev](https://simondev.io/projects) 的[分块 Worker](https://github.com/simondevyoutube/ProceduralTerrain_Part10/blob/09448f7cf6fa98a624cb50999109cafd378295a8/src/terrain-builder-threaded-worker.js)和[四叉树](https://github.com/simondevyoutube/ProceduralTerrain_Part10/blob/09448f7cf6fa98a624cb50999109cafd378295a8/src/quadtree.js)用于检查邻块在多个采样步长下的接边。本项目保留平面分块索引与共享采样坐标，避免引入球面投影。

## 发布与回退

通过 `deploy/train/publish-3d2.py` 仅发布构建产物的 index.html 和 assets。脚本检查网关、文件哈希和链接状态，先备份，再原子切换 current。回滚时执行对应时间戳目录中的 `python3 -IB rollback.py --rollback`。后续发布改变了目标链接或配置时脚本会拒绝覆盖。主站、旧版 /train/、/train-3D/、书库和 API 都不参与替换。


## 2026-12-17 曙光王都与日冕大教堂

开放世界在 `codex/skybound`。本轮以原生产版 `37f0e12` 为基准，工作树 `codex/train-3D-2` 和远端 `codex/train` 指向较早的 `e8ed09a`。本轮没有合并主分支。

### 范围与取舍

- 原先住宅沿四圈等距排布，中心 230 米范围整体压平，立面依赖着色器，屋顶缺少瓦片法线。现在空港标高不变，主街向教堂抬升 10.6 米。地块从 259 处增加到 303 处，增加港区街巷、近景实体窗饰、阳台、屋脊、赤瓦和切石 PBR 材质。仅初始王都启用新规划。
- 两座三拱凉廊共用 Blender 构建的 19,632 个三角面的网格，底层可从正面和侧面穿行。教堂西侧补上后殿与扶壁，东侧增加门廊石雕和玫瑰窗彩玻璃。住宅和教堂未开放室内。详见[建筑与田野](../apps/web/train/heritage/README.md)。
- 南坡增加石灰岩台地、成片的伞松和林间空地。七片葡萄园有 62 行实体藤架。王都附近按视角与高度调整空气透视，复用阴影图估算日光散射。首次绘制前预编译王都、列车和居民材质。进出王都时复用近远模型，离开区域后一起释放。冷启动先显示材质平均色和中性法线，优先请求树冠图集。

### 网页实测

用 RX 580 2048SP、Edge 无头浏览器和 1280 × 720 视口对照原版与性能修复版 `1d974ef`。四个固定机位各预热 25 帧、采样 200 帧。另用 480 帧从城东 705 米连续飞到 145 米，计入地形加载及模型切换耗时。按浏览器刷新节奏直接调用渲染器，未计入页面初次加载，也未套用正式页面的限帧。节能档在正式页面上两次绘制至少间隔 39 毫秒。

| 指标 | 精细原版 | 精细升级 | 节能原版 | 节能升级 |
| --- | ---: | ---: | ---: | ---: |
| 固定机位平均 FPS | 60.00 | 57.93 | 60.00 | 59.99 |
| 固定机位平均三角形（万） | 162.19 | 206.49 | 39.39 | 54.65 |
| 固定机位最慢一组 P95（毫秒） | 17.1 | 34.5 | 17.3 | 18.7 |
| 飞近王都平均 FPS | 56.36 | 59.63 | 55.18 | 59.65 |
| 飞近王都 P95（毫秒） | 17.6 | 17.3 | 17.7 | 19.0 |
| 飞近王都最长一帧（毫秒） | 453.1 | 57.9 | 371.5 | 53.5 |

精细档主街存在慢帧，节能档几何量也有上升。以上结果只代表本机这条路线和这些机位，未做手机实机和长时间功耗测试。

1. 运行 `pnpm prisma:generate`、`pnpm build`、`pnpm --filter @digital-study/web build:train`，用 Node 执行 `scripts/verify-train-3d.mjs` 及 `scripts/verify-skybound-{cities,loggia,lod}.mjs` 对应的四项检查。Blender MCP 在临时目录重建两份网格，逐字节比对通过。设置本地 `SKYBOUND_URL` 后运行 `node scripts/verify-skybound-browser.mjs --cold --arcades`，另用 `--mobile` 和 `--realms` 复验触屏和跨区。冷启动测试先暂停 12 张建筑贴图，截图后再放行。穿廊检查从车门出发，走上坡道穿越南北拱廊后返回列车。
2. 两份代码分别启动 Vite，使用本轮的 `scripts/skybound-frames.mjs`，按版本选择本地 `SKYBOUND_URL`。设置 `FRAME_SET=solstice`，分别用 `before` 和 `after` 作为首个参数，后接同一组机位 `abbey aerial approach arcade ascent bluehour choir dusk gate grove harbor lake mill night orchard overlook portal rooftops south square street streetfront terrace vinery vintner walk`。城内低机位按各版路面保持离地高度。
3. 设置 `FRAME_SAMPLES=200`，在 `QUALITY=high` 和 `QUALITY=low` 下分别输出 `base-hd`、`final-hd`、`base-low`、`final-low`，机位为 `street aerial abbey grove`。另设 `FRAME_SAMPLES=0` 和 `FRAME_APPROACH=1`，使用 `approach` 机位写入 `approach-{base,final}-{high,low}` 四个目录。执行 `node scripts/skybound-review.mjs` 生成本地 `.shots/solstice/index.html`。另用 `NO_HDR=1` 检查五个机位。实拍和对照页不随网站发布。

### 生产记录和回滚

[正式入口](https://wxhappylife.top/train-3D-2/) · [当前版本](https://wxhappylife.top/train-3D-2/version.json)。列车源码提交 `df2052a`，静态包 SHA-256 为 `7dd89f235e2e91daa0fac4245b80ec254181f4843b6d4e11895597251ae43299`。仅更新 3D-2 的独立静态文件。服务器保留每次切换前的目标和网关配置。

公网首页和 28 个资源的 SHA-256 均与构建结果一致。主站、数字书房、`/train/` 与 `/train-3D/` 首页哈希保持不变，书库返回 52 条记录。网关配置哈希未变，Nginx 配置检查通过，网关、Web、API 容器均在运行。Edge 公网桌面回归覆盖初始书桌、驾驶、自动入港、上下车、阅读返回和天气切换。触屏模拟覆盖 390 × 844、320 × 640、844 × 390 和 667 × 375。两轮均未记录页面、控制台或 HTTP 错误。构建通过，Vite 对 532.78 kB 的 Three.js 分块给出体积提示。

回退时先核对当前版本，按下表逐行匹配，每次执行后复核入口和版本。恢复升级前的 `37f0e12` 需依次回退三次。服务器上可用以下命令从最终版回到首屏修复前的版本。

```sh
python3 -IB /opt/digital-study-backups/train-3D-2-20261217-115312-482596/rollback.py --rollback
```

若需继续回退，将路径中的时间戳换成回退后实际生效的版本号。

| 当前版本 | 对应源码 | 回退目标 |
| --- | --- | --- |
| `20261217-115312-482596` | `df2052a` 首屏材质 | `20261217-114439-271682` |
| `20261217-114439-271682` | `1d974ef` 通行和预加载 | `20261217-103103-130681` |
| `20261217-103103-130681` | `11bc532` 王都与葡萄园 | `20261217-083052-451716` |

## 2026-12-17 圣辉王国美术与渲染（上一版）

圣辉使用新的王都、农庄和地标。其他七区沿用各自的聚落与建筑，已共享地表、天空、水面、植被和画质切换。港口坐标、空中列车、书库、阅读进度和导航接口保持兼容。工作树为 `codex/skybound`。下文的旧版验收记录对应本轮之前的生产版本。

### 实现和取舍

- 地貌参照 [ProceduralTerrains](https://github.com/ZyFou/ProceduralTerrains) 的侵蚀、岩面混合和水面反射流程。这里在有重叠边界的地块上做五轮八邻域径流与泥沙搬运。行走与 Worker 查询同一高程函数。参考 [Three.js TSL 地形示例](https://github.com/mrdoob/three.js/blob/dev/examples/webgpu_tsl_procedural_terrain.html) 的高度、坡度和法线处理，保留 WebGL 2，在标准材质上按坡度、沉积、积雪与湿度混合草地和三平面岩石贴图。
- 山脊接边在生成植被前完成。细网格的边缘高程、法线、颜色和沉积物都插值到邻块粗网格上。圣辉远山加密到 4 米或 8 米，树木密度单独按视距计算。参考 [Nature](https://github.com/EthanHermsey/Nature) 的分块实例缓存与 [AskAlice 世界生成](https://askalice.github.io/threejs-worldgen/) 的植被分级，保留根部所在的实际三角面和共享几何。近处云杉的枝叶沿枝轴折叠，芦苇按距离切到每丛 126、60 或 30 个三角面。
- 对照 [AskAlice 城市生成](https://askalice.github.io/threejs-worldgen/city/) 的规划、临街分地与约束传播。圣辉种子生成 259 处地块、32 块田地和 3 座风车。先规划道路和用地，再由立面规则生成建筑。碰撞和可通行区域使用相同的地块数据。详见[圣辉建筑与外墙材质](../apps/web/train/heritage/README.md)。
- 天空使用瑞利和米氏散射近似、体积云采样与随太阳方向移动的云影。精细模式根据镜头高度调整阴影覆盖范围，使用深度接触阴影、空气透视和高光泛光。低画质关闭额外的平面反射绘制和 HDR 后处理。没有浮点颜色缓冲时也可直接绘制。水面使用一张随地块装卸的 256 × 256 单通道高度图估计对岸的遮挡，无法在该模式下逐栋映出建筑。
- 地质目录包含 [Aerial Rocks 04](https://polyhaven.com/a/aerial_rocks_04)、[Grass Path 2](https://polyhaven.com/a/grass_path_2) 和 [Aerial Grass Rock](https://polyhaven.com/a/aerial_grass_rock) 的本地 1K JPG。连同建筑贴图共 13 张，采用 [Poly Haven CC0](https://polyhaven.com/license)。`scripts/bake-skybound-canopy.py` 生成树叶图集。`scripts/skybound-blender-mcp.py` 通过本地 stdio 提供天隼烘焙，`scripts/bake-skybound-falcon.py` 用 bpy 生成分件网格，运行时分开驱动双翼和尾羽。

### 复验

1. 运行 `pnpm prisma:generate`、`pnpm build`、`pnpm --filter @digital-study/web build:train`。本版均通过。Three.js 包为 532.77 kB，触发 Vite 的 500 kB 提示。
2. 用 Node 分别执行 `scripts/verify-train-3d.mjs`、`scripts/verify-skybound-cities.mjs`、`scripts/verify-skybound-lod.mjs`。本轮覆盖八港、六岛、808 个通行视线样本及 3,264 个跨级边缘样本。原来高差达到 19.0966 米的接边测试中，修复后的最大残差为 0.00000763 米。687 个芦苇根部样本中有 245 个位于修正过的三角面。
3. 在安装 Python MCP 1.x 并设置 `BLENDER_BIN` 后，运行 `python scripts/verify-skybound-blender.py`。临时目录中的重建产物和游戏内 62,997 字节的网格一致。
4. 启动列车 Vite 服务，设置 `SKYBOUND_URL` 为本地 3D-2 入口。脚本需能解析 Playwright，可用 `CHROMIUM_PATH` 指向 Edge。本轮在 RX 580 2048SP 上运行 `node scripts/skybound-frames.mjs gold`，输出 25 个 1280 × 720 机位。另以 `QUALITY=low` 和 `NO_HDR=1` 分别复查 7 和 6 个机位。当前工作树的本地对比页为 `.shots/dawn/review.html`，截图不随网站发布。
5. 以 `SKYBOUND_GPU=1` 运行 `node scripts/verify-skybound-browser.mjs`，分别附加 `--mobile` 和 `--realms` 再运行。桌面、本地触屏模拟、跨区与 WebGL 上下文恢复均已通过。公网复查桌面和触屏模拟，未出现页面、控制台或 HTTP 错误。触屏布局检查使用桌面浏览器模拟。

### 本次生产发布

- [线上入口](https://wxhappylife.top/train-3D-2/) · [版本记录](https://wxhappylife.top/train-3D-2/version.json)。版本 `20261217-083052-451716`。服务器按原始文件名取得 13 张贴图并逐项校验 SHA-256，复用 3 个旧资源，压缩后的其余文件按 80 KiB 分块校验，含发布脚本共传输 972,885 字节。服务器组包后由 `deploy/train/publish-3d2.py` 备份并原子切换。
- `source_sha` 在本次发布中按路径排序，依次输入列车目录下 JS、CSS、HTML、SVG、JPG、WebP 和 Vite 列车配置的仓库相对路径、零字节及文件 SHA-256 原始字节。公网入口和 22 个资源与本机构建完全一致。书库 API 正常，主站、数字书房和两个旧版列车首页哈希未变。网关配置哈希未变，网关、Web 和 API 容器均在运行。
- 如需恢复版本 `20261217-040853-292515`，先核对当前版本仍为本轮版本，在服务器执行 `python3 -IB /opt/digital-study-backups/train-3D-2-20261217-083052-451716/rollback.py --rollback`。

## 2026-12-17 早期纯代码版本与验收（已被上方版本替代）

沿用书桌和阅读器。空中列车、分区建筑、生物、悬岛和天气均使用 Three.js、GLSL 及程序化几何生成。本轮按要求未用 Blender，也没有引入外部模型包。用户可从左下角航图选港，跃迁后停在港外上空，选择自动巡航可进港。触屏驾驶有转向、左右横移和升降，车外双指缩放。野外着陆在刹停后每帧最多筛选 20 处候选位置，范围 64 米，靠位速度上限每秒 10 米，下降期间复查障碍。手动接管会解除进港和野外降落。浮岛顶面、导航、瀑布共用不规则边界。

### 可重复检查

- `pnpm build` 和 `pnpm --filter @digital-study/web build:train` 通过。Vite 提示 Three.js 压缩前的 minified 文件约 511 kB，超过 500 kB 警告线。
- `node scripts/verify-train-3d.mjs` 覆盖八港、远陆、接管、降落搜索与中断、舱门联锁、六岛地面和确定性采样。
- `node scripts/verify-skybound-lod.mjs` 覆盖 5,440 个跨级地形接边样本、八港近远人物与商船的视锥、交互及资源释放。指定视角的居民与商船合计峰值为精细 38,232 个三角形、节能 19,334 个三角形，非整帧开销。
- `node scripts/verify-skybound-cities.mjs` 检查 808 个进场视线采样点、下车点至市集的通路、移动原点、矩阵和回收。
- `node scripts/verify-skybound-browser.mjs` 使用 Playwright，在可解析 Playwright 的环境中运行。可通过 `CHROMIUM_PATH` 选择浏览器，`SKYBOUND_URL` 默认是本地 5194 端口的列车页。启动开发服务时设置 `TRAIN_ORIGIN=https://wxhappylife.top`，运行 `pnpm --filter @digital-study/web dev:train --port 5194 --strictPort`。单独传 `--mobile` 做触屏模拟，传 `--realms` 逐区检查。截图仅保存在本地 `.shots`。
- Windows Edge 无头环境使用 SwiftShader。已复测八区画面、驾驶、进港、下车、上车、观景厅、卧室、阅读与返回、极光、WebGL 上下文丢失后恢复。触屏模拟覆盖 390×844、320×640、844×390、667×375，横移与双指缩放通过。实机手机帧率、长期内存占用以及音响听感待验证。近景植被和居民仍有风格化简化，未作电影级写实画质结论。
- 本地 `.shots/skybound-review.html` 提供书桌、车外和驾驶室新旧画面对照，另有 17 张截图。该页面没有随生产包上传。

### 发布

- 正式地址为 [苍穹旅人](https://wxhappylife.top/train-3D-2/)。[版本记录](https://wxhappylife.top/train-3D-2/version.json) 为 `20261217-040853-292515`，分支 `codex/skybound`。未提交或推送 Git。
- 静态包 SHA-256 为 `1001f7268e39c0b9097e01da476b91003208b697931f84495fed93e3f2ed404d`。版本记录的 `source_sha` 为 `7c321d160caa4babd0ae457da067410ebb32fba605220bb3c254fe5b983951df`，按路径排序的列车顶层 JS、CSS、HTML、SVG 和 Vite 列车配置计算，非 Git 提交哈希。
- 生产首页与全部 8 个资源逐字节匹配，主站与书库接口 HTTP 200。网关配置校验通过，网关、Web 与 API 容器在运行。`/train/` 和 `/train-3D/` 首页 SHA-256 均与部署前一致。公网浏览器走通真实计时的驾驶、巡航入港、上下车、观景厅、卧室、阅读返回及极光切换，未记录页面或控制台错误。
- 原版本 `20261216-081907-069542` 已保留。本次回滚命令为 `python3 -IB /opt/digital-study-backups/train-3D-2-20261217-040853-292515/rollback.py --rollback`。仅在确认仍需恢复该旧版时使用。
