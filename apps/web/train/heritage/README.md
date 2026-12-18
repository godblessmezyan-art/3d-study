# 圣辉王国建筑与田野

`plan.js` 根据区域 `i,j` 和世界种子生成以米为单位的局部规划。原点取王都中心，东侧空港在 `(172,0)`。城内路口、墙门、集市、外堡、碰撞和居民步行使用同一套坐标。初始大陆的曙光王都使用 `hill.js` 采样高程。中心 61 米内为高台，半径 61 至 132 米之间下降 10.6 米，城门和空港保持原标高。其他大陆的同类聚落保留平地布局。

- 八条放射道路和三条环街限定街区，地块沿道路内沿分割。街道对面与同排商铺独立划分，匹配同排左右相邻和后院投影相交的地块。外侧驿道串联城门，农舍与五个村镇分支围绕田地布置。
- WFC 作用于地块用途。六个候选包括住宅、商店、宅邸、庭院、钟楼和工坊。分区权重为零的候选在初始化时排除。最低加权香农熵决定下一次坍缩，邻接掩码双向传播。住宅与所有类型兼容，每个地块都能保留这个缓冲选项，因而当前规则无需回溯。修改规则时同步调整 `compatible` 对应的邻接表和测试。
- `dawn.js` 沿主轴布置教堂、日门、塔楼、摊位和柱廊。`portal.js` 生成教堂正门石雕和彩窗。`quarter.js` 生成连续坡道、广场和临街建筑。303 个地块中有 282 栋建筑和 21 处庭院。门槛按临街面采样，地基延伸到坡地以下。
- 两座凉廊共用一个 Blender 网格。运行 `scripts/skybound-blender-mcp.py` 的 `bake_loggia` 可用 bpy 重建拱券、楼层、柱廊和窗饰。`loggia.js` 还原局部坐标和顶点颜色，Three.js 负责屋顶及材质。底层可从正面和侧面穿过，碰撞盒贴合柱脚。教堂、民居和凉廊上层没有开放室内。
- `atelier.js` 提供共用几何、UV 尺度、日夜材质和天际线低细节几何。`farmland.js` 提供田埂、田间支路、风车与风帆转子。几何和材质跨城市实例共享；实例随城市卸载，底层资源随场景释放。

## 近景与航拍

市集沿主路两侧各设三摊。六顶布棚共用带垂褶与波形下摆的网格，染色、脊高和货品随摊位变化。店铺的檐口、挑梁和招牌采用实例几何。`joinery.js` 为近景临街窗户增加实体百叶、窗台和阳台，每 55 米分批裁剪。较远处由立面着色器保留窗格和夜间灯光。节能档减少栏杆和棚布细分，并省略窗铰链。

农田边界由地块坐标控制形变，保留农舍和道路的规划范围。田垄、麦秆及地表色块按屏幕像素覆盖的实际距离分级淡出，减少高空闪烁。近景麦束与田床共用同一批次，远景只保留田床。复查时用 `street` 和 `square` 对看主街两端，用 `mill` 和 `aerial` 比对风帆与田垄，最后用 `night` 检查窗格灯光。

七块葡萄园共 62 行，每行有垄土、支柱、横线、木质藤干、叶片与果串，55 条行间路径可通行。按 96 米网格裁剪藤架，随距离减少果串和枝干细分，远景保留接地的垄形。`geology/verges.js` 按实际用地给门前、田埂和小路预留空间。复查可选 `vintner` 和 `vinery`。

## 纹理来源

以下为 [Poly Haven CC0](https://polyhaven.com/license) 的原始 1K JPG 资源，均包含漫反射 `diff`、OpenGL 法线 `nor_gl` 和 AO/粗糙度/金属度合图 `arm`。石材按非金属处理，合图共用红、绿通道。Vite 打包本地文件，运行时不向外站请求。每个文件可通过 `https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/<id>/<id>_<通道>_1k.jpg` 取得。

- [Stone Wall 02](https://polyhaven.com/a/stone_wall_02) 由 Charlotte Baglioni 摄影、Dario Barresi 处理，用于外墙与柱身。
- [Cobblestone Floor 03](https://polyhaven.com/a/cobblestone_floor_03) 由 Rob Tuytel 制作，用于街面和广场。
- [Medieval Blocks 05](https://polyhaven.com/a/medieval_blocks_05) 用于教堂门廊、凉廊、墙角和石质基座。
- [Clay Roof Tiles](https://polyhaven.com/a/clay_roof_tiles) 用于按斜面实际尺寸铺设的赤陶瓦屋顶。

## 技术参照与验证

对照 [AskAlice 规划流程](https://github.com/AskAlice/threejs-worldgen/blob/625146fb58354c77fe884b4553c6bb0583c331ad/packages/city/src/plan.ts)、[沿街地块](https://github.com/AskAlice/threejs-worldgen/blob/625146fb58354c77fe884b4553c6bb0583c331ad/packages/city/src/lots.ts)、[WFC 建筑](https://github.com/AskAlice/threejs-worldgen/blob/625146fb58354c77fe884b4553c6bb0583c331ad/packages/city/src/wfc-buildings.ts)、[约束传播](https://github.com/AskAlice/threejs-worldgen/blob/625146fb58354c77fe884b4553c6bb0583c331ad/packages/wave-function-collapse/src/core/wfc-solver.ts) 和 [立面材质](https://github.com/AskAlice/threejs-worldgen/blob/625146fb58354c77fe884b4553c6bb0583c331ad/packages/city/src/facade-material.ts)。本项目采用适配 WebGL2 的局部二维规划与参数化建筑，不依赖其 WebGPU、TSL 和体素模块。

运行 `node scripts/verify-skybound-cities.mjs` 核对九组布局的邻接、用地交叉，八港的视线、行人路径、LOD、移动原点与释放。建筑三角形数按实例几何计，未计入植被、居民、其他地形或额外渲染遍。视觉验收另用 `scripts/skybound-frames.mjs` 检查城门、街市、港区、高空和夜景。

`node scripts/verify-skybound-loggia.mjs` 对实际模型的三处拱洞、柱身和侧面通道做射线测试。设置本机开发地址 `SKYBOUND_URL` 后，运行 `node scripts/verify-skybound-browser.mjs --arcades`，使用移动控制器从车门步行至南北凉廊，再原路上车。设置 `BLENDER_BIN` 并安装 Python MCP 1.x 后，运行 `python scripts/verify-skybound-blender.py` 在临时目录重建两份网格并比较字节。
