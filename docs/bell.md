# 洛铃堡 · 白崖花都与圣殿长街

单机开局和从花街创建的新房间都从花市入口开始步行，无需添加 `?view=bell`。联机重连保留房间状态和玩家位置。打开「背包 → 载具收藏 → 苍穹列车」，点「召唤列车」即可来到洛铃堡东港车门旁。旅伴可以从旅途菜单选择「回车旁」，或从花街向东步行约 36 米。观景点没有锁定镜头或时间。

登车后按 M 打开世界航图，选择「洛铃堡花街」。单机会把列车停在东港并进入步行视角。联机时由驾驶员按房间规则设定航线，停靠后下车向西步行至花街。

洛铃公国沿用图册中已有的 `-2,0` 地块。花市入口在世界坐标 X = −18562、Z = 101，面向西。街道两侧留有支路。绕过喷泉，沿五道花藤走约 247 米到西门，再过石拱桥，沿弯道上山。山道终点是高于市集 226 米的白崖圣殿前庭。穿过城门后可以走进对面的五跨石拱廊。商铺和圣殿尚未制作室内。市集使用常驻居民和卫兵，未放置参考图前景两名旅人。

## 场景结构

- [grade.js](../apps/web/train/bell/grade.js) 定义观景点、道路高程、峡谷、桥面和岩壁。局部距离 s 从街口沿西向递增，局部 z 为正时在画面左边。渲染、步行和中继使用同一地表。
- [plan.js](../apps/web/train/bell/plan.js) 管理地块、碰撞、飞行净空和市场居民路线。[view.js](../apps/web/train/bell/view.js) 管理铺装、材质及三档模型的按需加载与释放。
- [frontage.js](../apps/web/train/bell/frontage.js) 根据临街地块的宽度、朝向和高度安装挑窗、木架、花箱和瓦顶。[sanctuary.js](../apps/web/train/bell/sanctuary.js) 生成圣殿前庭拱廊和塔冠。拱廊柱位与碰撞共用 `plan.js` 的 `cloister`。
- [market.js](../apps/web/train/bell/market.js) 和 [botany.js](../apps/web/train/bell/botany.js) 生成花架、跨街花藤、灯饰、喷泉、山道、岩石和植被。花叶几何按批次实例化，远处和低画质使用简化网格。水面沿用王都的遮挡检测，街面看不到河水时跳过倒影绘制。
- 参考图仅用于构图和外观对照。游戏从本地加载模型和材质，不读取参考图。

## 素材

[本区清单](bell-sources.json) 记录本次使用的 8 个 Mint 模型、[Poly Haven 的 Cobblestone Floor 08](https://polyhaven.com/a/cobblestone_floor_08) 三张 1K 贴图、来源、许可和原始文件 SHA-256。圣殿、石桥及部分房屋沿用[王都素材库](highcity-sources.json)。运行游戏无需重新加工模型。

可选的离线加工步骤在仓库根目录执行。Blender 导出流程使用 `.tmp/regalia/node_modules/gltfpack/cli.js`，本次使用 gltfpack 0.23.0。

```powershell
node scripts/prepare-skybound-highcity.mjs --bell
blender --background --factory-startup --python scripts/bake-skybound-highcity.py -- --bell
```

## 复现与检查

先运行 `node scripts/verify-skybound-bell.mjs` 验证山麓房基、居民路线、街口至拱廊的步行和中继落点，以及竖屏构图。该检查已纳入 `pnpm verify`。浏览器检查需可用的 Playwright 与 Chromium。在一个终端运行 `pnpm dev`，在另一个终端按 Vite 实际端口设置地址。没有独立图书服务时可启用项目自带的本地书库测试数据。

```powershell
$env:SKYBOUND_URL='http://127.0.0.1:5188/train-3D-2/'
$env:SKYBOUND_FIXTURE='1'
node scripts/verify-skybound-bell-browser.mjs
$env:FRAME_SET='bell'
$env:FRAME_WIDTH='1080'
$env:FRAME_HEIGHT='1920'
node scripts/skybound-frames.mjs portraitV2 bell
$env:FRAME_WIDTH='1920'
$env:FRAME_HEIGHT='1080'
node scripts/skybound-frames.mjs desktopV2 bell florist tavern poolBell foothill shrine airBell bridgeBell courtBell arcadesBell nightBell
```

实拍输出至 `.shots/bell/`。街口白天验收镜头使用上午 10 时 18 分、眼高 1.65 米、垂直视场角 50°。正常游玩保留昼夜、天气与画质设置。

浏览器脚本分别检查桌面、触控和禁用 WebAssembly 的触控开局，包括街口构图、背包确认召唤、骑乘与上车，桌面端还检查航图重访。加载结束后会读取场景里的实例数量，检查木筋屋、马车、主殿及侧翼是否进入可见批次。模拟触控无法代表手机真机性能。
