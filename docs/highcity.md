# 圣辉王国 · 曙光王都

## 进城路线

在世界航图选择圣辉王国，从东侧湖面向西进城。日出后沿湖岸飞到空港，先看外城钟楼、日冕大教堂和双瀑，再绕到南侧俯瞰五跨长桥。下车后向西穿过旧城区，沿双门道上坡，绕过白石圣堂南廊或北廊可达王堡前庭。沿南岸高架桥向西走，穿过门楼可到议政宫。

## 地形和范围

世界坐标以米为单位。城心仍在 `(-395, -48)`，空港在 `(-223, -48)`。保留了港口标高、旧城区集市、农田和起降航道。西陲石脊的岩魔据点保留原平面坐标，随新地形降低到 37 米，刷新规则按任务石台识别。

- 核心建成区与两翼街区合计横跨约 2.0 × 3.3 公里，包含原有村落、谷地和驿路。城内平地海拔 14 米，四级台地为 23、41、68、109 米。新增的外宫苑最高地基 143 米。主山脊从王堡背面后退至城心西侧约 2.1 公里，南北两侧向城外过渡。
- 两条溪谷、八座石拱桥与 555 米的五跨高架桥共用地面采样和步行碰撞。大部分新建筑为外观资产，门楼可通行。室内交互沿用现有场所。
- `highcity/plan.js` 生成 1,613 个本地实例，含塔楼、墙段、拱桥、飞艇、城堡与整组村落。另有 13 个卫星聚落共 167 个实例，外缘中心跨度约 5.9 × 6.7 公里。卫星聚落之间保留原有乡野，没有连续铺满 6 × 6 公里。王国中心间距沿用 9.25 公里。
- `highcity/view.js` 在现有地块上替换 212 处民居与宅邸、52 座塔楼和 44 段城墙。旧城区的摊位、道路、住户及碰撞沿用原有布局。

## 原始资产和导出

[来源清单](highcity-sources.json) 记录 28 个源模型的原页、下载地址、CC0 许可及 SHA-256，含 [Mint 的香波堡](https://mint.gg/free-3d-models/chateau-de-chambord)、[新天鹅堡](https://mint.gg/free-3d-models/neuschwanstein-castle)、[米兰大教堂](https://mint.gg/free-3d-models/milan-cathedral)、[tevy 的城门](https://tevy.dev/models/gatehouse)和[石拱桥](https://tevy.dev/models/stone-arch-bridge)。王都是按本项目的道路和湖岸组合的。整组村庄作为独立地块使用。原件保存在本机忽略目录 `.tmp/regalia`，运行时使用仓库内的衍生文件，无需联网。

需要重新导出时，在已安装项目依赖的仓库根目录运行下列命令。开发和构建不需要这个步骤。

```powershell
node scripts/prepare-skybound-highcity.mjs
npm install --prefix .tmp/regalia --ignore-scripts --no-save gltfpack@0.23.0
& D:/Blender/blender.exe -b -t 5 --factory-startup --disable-autoexec --python-exit-code 1 -P scripts/bake-skybound-highcity.py
node scripts/verify-skybound-highcity.mjs
```

Blender 5.3.1 批处理统一坐标轴、底部原点和比例，清理退化面并处理法线。近景保留原有细节，远景采用作者提供的精度级别或从近景独立减面。每个 GLB 含三个精度级别，解码后按距离和视锥分批实例化。主建筑保留原 UV，石墙套件统一顶点色并复用项目石材贴图。地面碰撞使用 Blender 从建筑底层投影得到的二维分段轮廓，保存在 `footprints.js`。桥面、栏杆、门洞和飞行净空单独处理。

## 手机端加载排查

在游戏地址末尾加 `?debug=1`，从初始座位看向王都。调试面板的「王都模型」显示已加载的模型种类、总数和解码方式。正常完成时显示 `28/28`。浏览器无法启动 WebAssembly 时会按需加载 JS 解码器。模型加载失败时，面板列出对应文件名，重试成功后移除。

`highcity/stream.js` 同时加载最多 4 个模型，使用 JS 解码时最多 2 个。单个文件下载超过 30 秒会取消，失败后分别等待 1.5 秒、5 秒再排队。新城区按模型分批显示。旧城区的民居、塔楼和城墙沿用原外观，直到替换它们的 7 个模型都已就绪。离开加载范围时取消剩余请求并释放模型。

## 验收

`pnpm verify` 覆盖资产解码、地基、建筑净空、城门、桥梁、主干道、植被与地形接缝。联机复查使用 `scripts/verify-skybound-cabin-browser.mjs` 和 `scripts/verify-skybound-pve-browser.mjs`。本地 Vite 启动后设置 `SKYBOUND_URL`，无书库服务的单机环境可用 `SKYBOUND_FIXTURE=1` 提供测试书籍。

```powershell
node scripts/verify-skybound-highcity-browser.mjs
node scripts/skybound-frames.mjs capital sunriseFlight harbourFlight dawnFleet fly twinFalls highBridge palaceRoad moonrise
```
