# V12.1 地表与自然资产

正式入口沿用 `apps/web/train/index.html`。从 `scene.js` 的 `createTerrain` 进入，圣辉王国与其他地区共用地表材质。区域颜色、积雪和驿道遮罩取自现有 Worker。原有种子、高程、道路、建筑布局、植被散布、碰撞、存档和中继协议保持不变。

## 运行时

| 画面 | 实现 | 复查要点 |
|---|---|---|
| 山脉与雪线 | `geology/surface.glsl` 把三向岩面与侧向沉积岩按高度、坡度和扫描位移混合。法线在世界空间叠加，雪更容易留在凹处。 | 近看岩层，升高后检查横向重复、峭壁拉伸和雪线。位移通道只决定混合权重。 |
| 平原与河谷 | 远景旋转采样航拍图，近景混合草地和土路。草簇沿用原位和实例数，贴合坡面，草尖跟随连续的风场。 | 由步行切到高空，检查草地细节退场、远处色块和道路边缘。 |
| 湖岸 | `water.js` 沿用地面卵石的坐标和纹理，在浅水区按水深折射。岸上湿石的粗糙度随高度恢复。 | 从低处看入水边缘、倒影、碎石和湿带。检查低画质的高度图反射。 |
| 巨石和小砾石 | `flora.js` 使用 Blender 输出的索引网格，读取原模型的顶点色，复用岩壁贴图。每块两种形态择一，近、中、远分别 224、72、20 个三角面。 | 检查贴地、轮廓、实例变换和升降时的 LOD。小砾石用最远一级。 |

地质贴图由 7 张、5,083,800 字节变成 11 张、3,472,306 字节。此口径只计 `geology/` 的 JPG 和 WebP 文件。解码后像素总量由 7 增至 7.0625 个 1024² 贴图，另有两组网格数据。低画质跳过独立的沉积岩和草面细节采样，缩短近景混合距离。各层使用同一个浮动原点，水平周期整除 4096 米。

## 来源与离线重建

[完整许可、作者和版本](../apps/web/train/geology/terrain-licenses.txt) 随 Vite 的入口脚本发布。[ProceduralTerrains](https://github.com/ZyFou/ProceduralTerrains) 提供高度混合、岩层、流痕与植被分布算法，[beyond-fable](https://github.com/xikhar/beyond-fable) 提供草叶风场算法，均按 MIT 改编。未从 glacial-valley 复制代码。全部扫描素材来自 [Poly Haven CC0](https://polyhaven.com/license)。网页从本地构建资源加载，不向素材站发起请求。

仅在重新烘焙时需要源文件。将原始文件按下表放到 `.tmp/v121/`，文件名中的 `id` 替换为素材名。下载地址和 MD5 可在 `https://api.polyhaven.com/files/<id>` 对应的 1k 条目中核对。

| 素材名 | 所需输入及本地文件名 |
|---|---|
| rock_face_03、cliff_side、grass_ground、grass_path_2、dry_river_pebbles | `id_Diffuse.jpg`、`id_nor_gl.jpg`、`id_Rough.jpg`、`id_Displacement.jpg` |
| boulder_01、namaqualand_boulder_04 | `id_blend.blend`、`id_Diffuse.jpg` |
| grass_medium_01 | `id_blend.blend`、`id_Diffuse.jpg`、`id_Alpha.png` |
| aerial_grass_rock | 复用 geology 里的 1K 漫反射图 |

本轮使用 Blender 5.3.1、Node 22、sharp 0.35.6、Python 3.11、Pillow 和 NumPy。sharp 仅供离线烘焙使用。WebP 存 sRGB 漫反射和线性粗糙度，JPEG 以 4:4:4 存 OpenGL 法线 XY 和相对高度。

```sh
node scripts/bake-skybound-surface.mjs .tmp/v121
blender -b --factory-startup --disable-autoexec --python-exit-code 1 -P scripts/bake-skybound-boulders.py -- .tmp/v121
blender -b --factory-startup --disable-autoexec --python-exit-code 1 -P scripts/bake-skybound-meadow.py -- .tmp/v121
python scripts/bake-skybound-canopy.py .tmp/v121/meadow.png
```

## 验收

先运行 `pnpm verify` 和 `pnpm build`。浏览器检查需要运行本地 Vite，并让 Node 能找到 Playwright。PowerShell 示例使用默认开发端口，按实际端口调整。没有本地书库服务时使用测试书架。

```powershell
$env:SKYBOUND_URL = 'http://127.0.0.1:5188/train-3D-2/'
$env:SKYBOUND_FIXTURE = '1'
$env:FRAME_SET = 'v121'
$env:FRAME_SAMPLES = '90'
node scripts/skybound-frames.mjs final gravel boulder pasture range prairie valley ravine
node scripts/verify-skybound-landforms-browser.mjs
node scripts/verify-skybound-landforms-browser.mjs --mobile
node scripts/verify-skybound-cabin-browser.mjs
```

截图和统计位于 `.shots/v121/final/`。对照旧版本时保持脚本和启动参数一致，把 SKYBOUND_URL 指向旧版开发服务器，并把 `final` 改成 `base`。固定机位测量包含阴影、水面和后处理，排除首次编译。帧率受显示刷新、浏览器调度和机器负载影响。触控检查使用桌面 Chromium 模拟。

### 本机实测

基线为 `a300944`。用 Edge 的 Chromium 内核、AMD Radeon RX 580 2048SP、1280 × 720、高画质和 HDR，先后独立运行两个版本。每处预热后采集 90 帧。下表依次给出改动前、改动后的数值。

| 机位 | 绘制调用 | 三角面 | FPS | P95 帧间隔（毫秒） |
|---|---:|---:|---:|---:|
| 湖岸 gravel | 782 → 782 | 2,886,627 → 2,938,775 | 56.14 → 56.17 | 18.2 → 18.1 |
| 巨石 boulder | 310 → 310 | 519,440 → 519,804 | 56.58 → 55.94 | 18.1 → 18.1 |
| 林地 pasture | 605 → 605 | 915,581 → 915,089 | 56.53 → 56.26 | 18.0 → 18.2 |
| 山脊 range | 306 → 306 | 380,780 → 380,780 | 56.32 → 55.98 | 18.1 → 18.1 |
| 平原 prairie | 326 → 325 | 626,120 → 623,040 | 56.44 → 56.37 | 18.1 → 18.1 |
| 王都 valley | 383 → 383 | 1,825,928 → 1,833,256 | 56.45 → 56.28 | 18.0 → 18.1 |
| 长桥 ravine | 655 → 655 | 1,449,836 → 1,457,772 | 56.37 → 56.47 | 18.1 → 18.0 |

七处 FPS 的算术平均值为 56.40 → 56.21。湖岸三角面增加约 1.81%，纹理对象总数由 50 增至 54。以上数据仅代表这些静态机位，不覆盖连续高速飞行、冷启动或真机移动端。
