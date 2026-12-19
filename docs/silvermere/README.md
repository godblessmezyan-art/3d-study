# 银镜湖 · 第一期

打开 [离线对比页](index.html) 查看四组同机位截图、八个补充视角、实际游戏界面与性能记录。这里保留的 [原场景](before/mere.jpg) 来自改造前本机工作区，已经含当时的王都改动。全部游戏画面由 Three.js 实时渲染。

## 到达和步行

在车内按 M，选圣辉王国，点「俯瞰银镜湖」。列车会在湖面悬停，航向 069°。保持初始朝向，点「启航」以 108 km/h 飞约 9 至 10 秒，再按 L 或点「降落」。列车会减速并搜索村后的空地。落地后经车门下车，可沿村道走到桥上，穿过亭廊，在岛上回望王都。

## 地形与资产

[Blender 选址预览](survey.png) 以原始地形采样为依据。银镜湖位于圣辉王国原有的湖岸，生成窗口为 X −40 至 350、Z −294 至 42，单位为米。区域 ID 为 `0,0/silvermere`。地图其余部分沿用原来的生成规则。

| 组合 | 中心 X, Z | 地形与结构 |
| --- | --- | --- |
| 湖心花园 | 6, −104 | 岛上八角重檐亭、垂柳、花带与灯柱，六个 12 m 石拱跨至东岸 |
| 庄园 | 118, −178 | 岸上主楼、船屋、下坡步道与木码头 |
| 水磨坊 | 136, −55 | 临水挡墙、独立转轮、仓房。上游三级主落差分别为 28、25、17 m |
| 村庄 | 152, −105 | 八个院地沿路错开，用屋架、层高、店面、灰泥和屋瓦区分 |
| 山间驿站 | 205, −154 | 山腰台地、马厩、围栏和上山路 |
| 观景亭 | 268, −208 | 山顶六角亭，沿折返山路可达 |

- [区域配置](../../apps/web/train/mere/profiles.js) 定义九种 BiomeProfile。自然与人文权重从 95∶5 到 25∶75，不代表实际覆盖率。本期只让湖泊、乡村和丘陵参与选址、聚落规模或植被生成。其余档案，以及部分风格、遗迹和音景参数，留待对应区域接入。
- [组合规划](../../apps/web/train/mere/plan.js) 为六组 LandmarkCluster 分别定义两种变体。固定桥台、河道、道路和地基，种子决定建筑尺寸、外观和部分院地布局。主线程与地形 Worker 共用地面函数、19 段路线和避让带，桥面和码头单独提供步行高度。瀑布水雾、溪流和磨轮使用连续动画，靠近水道时能听到水声。
- [Blender 工程](../../assets/Silvermere.blend) 包含可编辑的模块和打包贴图。模型采用曲面屋檐、收分立柱、拱券、窗棂、木撑和局部植被。导出前做流形边检查与逐面 UV 投影，另存[亭子六角度检查](coverage.png)和[材质与面统计](surface_coverage_report.json)。
- [运行时](../../apps/web/train/mere/district.js) 读取 [GLB 资产](../../apps/web/train/mere/silvermere.jpg)。由于生产接收器的旧白名单只接受图片后缀，部署文件保留 `.jpg` 兼容名，文件内容仍是 GLB，Three.js 以二进制缓冲解析。14 个基础模块、11 个近景细节层，源网格共 119,140 个三角形。Meshopt 将 GLB 从 8,007,124 字节压至 2,357,096 字节。游戏复用现有 CC0 石墙、砌块和瓦片的颜色、法线、粗糙度等贴图，木、灰泥、玻璃和五金合批。单独打开 GLB 时看不到运行时绑定的全部贴图。未新增 KTX2 编码或可进入的房屋内景。
- 距湖区中心 1,150 m 内请求模型，超过 1,480 m 释放资源。主体和细节按距离分层，重复模块实例化，使用 Three.js 默认视锥裁剪。近处启用实体阴影，夜间按太阳高度点灯。高空反射在相机位移较小时最多复用一帧，此优化也作用于原王都水面。
- 世界种子 `0x73a4b15e`，生成器版本 2。客户端和 WebSocket 中继应同步更新，中继依赖 `atlas.js`，入房参数必须包含 `world=73a4b15e-2`，旧版或缺少版本的客户端会被拒绝。车内位置仍以列车为参考系，窗帘、门和音乐等共享状态沿用服务器管理。瀑布和水轮以入房时间基准播放，没有可写的磨坊状态。两端需要各自进入同一航图入口，未实现服务器统一驾驶轨迹。

## 实测与复现

在仓库根目录运行 `pnpm verify` 和 `pnpm build`。本次二者通过，Vite 对 scene 和 three 两个大于 500 kB 的代码块给出体积提醒。银镜湖专项用例包括六孔净空、桥头衔接、基座采样、河床与水轮、屋顶净空、3,665 处植被落点、跨块生成顺序、从湖心亭步行过桥和列车进场降落。采样范围内，院地边缘相对基准面最大向下偏差 0.477 m，最大上埋 0.073 m，模型有下延基座。采样不能排除全部局部穿插。

浏览器测试用本机 Edge、Playwright、Vite 开发服务器及本地书架测试数据。先运行 `pnpm dev`，以下端口按实际输出填写。Playwright 需可由 Node 解析，本机使用 Codex 的 NODE_PATH。实测的窄屏是同一台电脑的 390 × 844 视口，没有使用独立手机硬件。

```powershell
$env:SKYBOUND_URL = 'http://127.0.0.1:5189/train-3D-2/'
$env:SKYBOUND_PORT = '5189'
$env:SKYBOUND_FIXTURE = '1'
$env:CHROMIUM_PATH = 'C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe'
$env:SKYBOUND_GPU = '1'
node scripts/verify-skybound-movement.mjs
node scripts/verify-skybound-multiplayer.mjs
node scripts/verify-skybound-mere-browser.mjs
node scripts/verify-skybound-browser.mjs --arcades
$env:FRAME_SET = 'mere'
$env:FRAME_WIDTH = '1280'
$env:QUALITY = 'high'
$env:FRAME_SAMPLES = '90'
$env:FRAME_APPROACH = ''
node scripts/skybound-frames.mjs repeat mere arches town weir
$env:FRAME_SAMPLES = '0'
$env:FRAME_APPROACH = 'mere'
node scripts/skybound-frames.mjs flyby falls isle tower estate inn moonmere jetty meadow
```

结果写入 `.shots/mere/`。双端回归已验证 23 个结构件（包含六段桥拱、独立水轮）和 69 个道路控制点采样一致、玩家各自移动、窗帘同步、驾驶启停、离区释放、返回重载和草坪降落。对比页使用固定样本，详见[改造前](before/metrics.json)、[改造后](after/metrics.json)和[移动机位](portfolio/metrics.json)。动测为相机连续进场，列车飞行控制另测。数据不包含冷启动和着色器首次编译。

## 重建模型

在根目录执行以下命令会重写本期 Blender 工程和运行时 GLB。请先保存需要保留的手工编辑。导出阶段保持节点名称、材质分组、法线和纹理坐标，便于运行时按模块组装并绑定贴图。

```powershell
& 'D:\Tools\BlenderMCP\blender-5.1.1-windows-x64\blender.exe' -b --factory-startup --python-exit-code 1 -P scripts/bake-skybound-mere.py -- --proof
pnpm dlx gltfpack@1.3.0 -i .tmp/mere/raw.glb -o apps/web/train/mere/silvermere.jpg -kn -km -kv -cc -vpf -vtf -vp 16 -vt 16
node scripts/verify-skybound-mere.mjs
```

## 第二阶段优化

[运行时优化报告](phase2.md) 记录了建筑 LOD、阴影预算、WebP 贴图压缩和第二轮 FPS 测量。
