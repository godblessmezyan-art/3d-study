# 霜冠峡谷与王国疆域

[打开离线实景对比](index.html) · [数据](metrics.json) · [Blender 源文件](../../assets/Frostcrown.blend) · [Meshopt GLB](../../apps/web/train/frost/frostcrown.glb)

## 航图

按 M，选择「凛冬王国」→「俯瞰霜冠峡谷」。列车在冰湖南侧悬停，按 L 试降。由东岸驿站经关门走过五孔桥，西侧山路通往修道院与观星台。沿东岸向北能看到遗迹。建筑按外景和绕行设计。本期未制作室内和故事系统。

## 连续地形

世界种子为 `73a4b15e`，生成器版本为 4。王国网格间距为 9,250 米，城址保留原有小幅偏移。每一王国包含 5×5 个名义宽度 1,850 米的分区。两次平滑剪切弯曲分界线。给定位置只会归属一个王国。边界两侧各 1,150 米的地图坐标范围内，最多四个相邻气候参与生成，参数按位置连续插值。山脊、水系和天气使用世界坐标。植物种类按每株的固定种子和当地权重抽取。

原主城 ID、种子、城市和港口的局部布局不变。曙光王都之外的城址会随网格移动，原来的绝对坐标可能已对应另一地点。银镜湖保留水道、道路标高和原点。霜冠峡谷中心为 (-9589, -9661)，范围约 450 × 408 米。五个地标组合、七条路和 13 个主要构件共用地形与碰撞测量数据。五节桥拱跨度共 60 米，桥面比冰面高 10 米。林线随高程和风口变化。

## 资产与构建

[霜冠建模脚本](../../scripts/bake-skybound-frost.py) 与 [银镜湖脚本](../../scripts/bake-skybound-mere.py) 共用 [网格和 UV 工具](../../scripts/skybound_masonry.py)。积雪、尖拱券、镶嵌窗、飞扶壁、木廊和破冰墩均为网格。Blender 5.1.1 和 MCP 检查得到 17 个带 UV 的网格、63,980 个源三角形，无缺失外部图片。模型导出前按实体检查边和退化面，实体之间的榫接允许几何重叠。

GLB 大小为 1,267,864 字节。运行时按需下载独立的 JS 资源块，构建时 gzip 估算约 688 kB。接近 830 米才请求，超过 1,250 米释放渲染资源。重复构件实例化，细部按距离和画质裁剪。石墙和瓦片复用项目已有的贴图。Vite 的大分块提醒仍在。

以下命令在项目根目录执行，第一步会重写源工程，修改过工程时请先保存副本。

```powershell
& 'D:\Tools\BlenderMCP\blender-5.1.1-windows-x64\blender.exe' -b --factory-startup --python-exit-code 1 --python scripts/bake-skybound-frost.py
pnpm dlx gltfpack@1.3.0 -i .tmp/frost/raw.glb -o apps/web/train/frost/frostcrown.glb -kn -km -kv -cc -vpf -vtf -vp 16 -vt 16
pnpm verify
pnpm build
```

## 实测与重现

- [王国边界测试](../../scripts/verify-skybound-territories.mjs) 覆盖 250 个分区，沿九条航线每隔最多四米检查一次，共 21,743 个点。检查边界高度、相邻地块颜色、气候权重、四国交界与加载次序。八座主城连续飞行和进港另由列车测试覆盖。
- [峡谷测试](../../scripts/verify-skybound-frost.mjs) 对非桥建筑各采样 25 处，地基最大标高偏差约 3.6 厘米。以湖心为起点检查 2,894 个连通冰面采样点，排除山脊外的低洼地。检查种植避让、道路可通行性、桥台落点、实际步行过桥和空地降落。局部山路较陡，采样最大高差与水平距离之比约 0.715。
- 两个独立浏览器上下文分别使用 1366×768 精细档与 390×844 节能档。比对 13 个构件及 46 个道路锚点，检查独立移动、同步窗帘、驾驶、离开与返回、降落。小屏测试使用桌面浏览器。原有房间邀请码保留，内部房间名按世界版本隔离。旧中继不提供时钟时，烟气等外观动画用本地时钟。未改造服务器权威驾驶。
- 电脑为 AMD Radeon 780M，Chrome WebGL 2，1280×720 精细档 HDR。`before-*` 对应 95183e7，`release-*` 对应新场景。每组 150 帧三轮。固定机位取各项中位数，旧版 59.84 FPS、新版 59.95 FPS。使用相同时间、朝向、视角及相对城址偏移，王都坐标有变。两次接近峡谷各 480 帧，P95 分别为 17.7 和 17.4 毫秒。`rough` 与 `model` 的四组建筑细节采用相同新版世界坐标。
- `crossing`、`border-2`、`border-3` 与 `preload-1` 至 `preload-3` 对比同一版地图中水面和植被着色器提前编译前后。相机以约 80 米每秒东行 640 米，每轮 480 帧。三轮最长帧中位数由 112.0 变为 19.2 毫秒。覆盖预热后的移动，未包含首次下载或启动开销。结果仅代表本机。

按主 README 设置 Playwright 和 Chromium，启动 Vite 后按实际端口设置下列变量。

```powershell
$env:SKYBOUND_URL='http://127.0.0.1:5189/train-3D-2/'
$env:SKYBOUND_FIXTURE='1'
node scripts/verify-skybound-mere-browser.mjs frost
node scripts/verify-skybound-mere-browser.mjs mere
$env:FRAME_SET='frost'
$env:FRAME_WIDTH='1280'
$env:FRAME_SAMPLES='150'
node scripts/skybound-frames.mjs review pass vigil lodge frostgate snowbridge winter
$env:FRAME_SAMPLES='0'
$env:FRAME_APPROACH='frost'
node scripts/skybound-frames.mjs approach pass
$env:FRAME_APPROACH='border'
node scripts/skybound-frames.mjs transit east1850 east3100 east3900 east4600 east5300 east6100 east7400
```

复测旧版本时另启 95183e7 的开发服务器，使用当前脚本，将 `SKYBOUND_URL` 指向旧服务并设置 `FRAME_OLD_ATLAS=1`。测试新版前清除该变量。
