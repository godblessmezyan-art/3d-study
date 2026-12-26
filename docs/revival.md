# V13.1 · 圣辉王国的生物与遗迹

从正式游戏按 B 打开「冒险手记 → 讨伐」。选择目的地后按 L 降落，下车靠近。单人和联机都可按 V 拔剑，瞄准生物直接攻击或点「讨伐」锁定开战。步行时手记显示方位和距离。所有新增出生规则限定在曙光王都的领地，沿用存档世界、种子和原有任务进度。

## 观察路线

| 地点 | 世界 X、Z | 观察要点 |
| --- | --- | --- |
| 银镜湖白石长堤 | 56, −106 | 从北侧栏杆向下看。白天有野鸭和鱼群，间歇跃出水面。入夜出现月光银鳞鱼 |
| 翡翠溪渡船西码头 | 399, 360 | 向东看鱼群，沿浅岸寻找蛙、龟和水獭 |
| 金穗村 | 616, 268 | 牛、马、驴、鸡、猫狗和农夫。原有羊群保留在牧场 |
| 断辕坡 | 60, 326 | 盐商和驮驴沿官道往返，强盗会在队伍经过时夹击。向南找翻倒的货车 |
| 松林 | 365, 155 | 猎人旧帐、熄灭的篝火、头骨、巨蛛和哥布林。沿林缘可观察狐狸逐兔、鹿群迁移 |
| 长眠坡 | 1075, 455 | 骷髅战士、弓箭手和断旗。夜间增援亡灵骑士 |
| 失落圣殿 | 690, −193 | 祭坛、堕落圣骑士，幽灵夜间出没 |
| 北林 | 390, −311 | 足迹、兽骨和狼群 |
| 黄金圣树 | 246, 732 | 圣石守卫、祈福树与灵鹿 |
| 银镜湖山口 | 268, −208 | 山羊、盘旋的鹰和金羽狮鹫 |

## 模拟和权威

- `ecology/frontier.js` 取用实测道路和聚落。固定线索以外的营地、巢穴、墓地、神龛和损坏马车通过世界种子、植被、路距、坡度和建筑排除规则分组。地形工作线程给场景与停靠点留出空间，客户端和中继共享大型道具碰撞。
- `ecology/habitat.js`、`registry.js` 与 `simulation.js` 沿用出生地 ID、安全区、22 个活动实体上限、局部绕障与冷却表。十种新讨伐目标走原有房间战斗、贡献结算和个人存档。19 时入夜，6 时天明。正在讨伐的亡灵不会因天亮中断战斗。
- `adventure/encounters.js` 共用官道行程。商人和骑士保持原有活动，驮驴有独立生命值。接近强盗不会触发玩家自动开战。
- `ecology/dawn.js` 按每名旅人周围九个区块分帧更新。房间为每个观察者选取至多 19 只陆生动物，重叠区域共享个体。低画质优先显示最近的 11 只和当前目标。胆小动物会绕开旅人与捕食者，等回程安全再返巢。按 V 查看血量，T 切换目标，选「狩猎」后用 F 或 R 攻击。详情见[生物与狩猎](ecology.md)。
- `ecology/orbits.js` 和 `ecology/pasture.js` 共享鱼群、野鸭、飞鸟、昆虫、牧场羊群、驮驴与王都上空生物的轨迹。客户端按房间时钟绘制，发起狩猎时中继按个体 ID 复算位置。开战后使用房间快照，死亡个体由 `wild.hidden` 在刷新前隐藏。普通动物没有战利品。
- `ecology/field.js` 以实例批次绘制水生动物、飞鸟、昆虫、小动物和物件。水下鱼身在投影时与水面做深度比较，岸边和码头仍可遮挡。骨骼角色复用 `ecology/view.js` 的模型池，按距离降低骨骼更新频率。

## 美术来源与重建

[逐文件清单](revival-sources.json) 记录 39 个下载地址、作者和原文件 SHA-256。使用的第三方模型均来自作者或镜像标明的 [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) 资源。来源如下。

- Quaternius 的 [动物、鱼类、基础敌人、中世纪村落、武器、地牢、骑士、RPG 道具与生存包](https://github.com/trebeljahr/quaternius-showcase/blob/e47a86cdc6a7c57ea8c8e515602953da2e24c50e/LICENSES.md)。猫取自 [SpeciesQuest 的 CC0 转换版](https://speciesquest.com/credits)。只取 [Quaternius 的哥布林与幽灵](https://github.com/Master-Coder-Sudo/Claude-gaming-world/blob/511ee2e1fa541eaa4a7b6efb464e586d077084ad/CREDITS.md) 两个公开模型。
- Kay Lousberg 的 [Adventurers](https://github.com/KayKit-Game-Assets/KayKit-Character-Pack-Adventures-1.0) 与 [Skeletons](https://github.com/KayKit-Game-Assets/KayKit-Character-Pack-Skeletons-1.0)。保留对应骨架和所需的移动、瞄准、射击、格挡、攻击、受击及死亡动作。使用各自原生动作集，弓手和战士共享骨架。
- [Grab3D 动物](https://grab3d.com/models/animals/) 的 12 个静态模型。该站披露使用 AI 辅助制作。Blender 减面并把纹理烘焙为顶点色。运行时通过姿态、步态、振翅和水波等程序动画补充动态。灵鹿、石卫、林狼与狮鹫复用现有鹿、岩魔、狼和隼资产。不同鱼种和小型飞鸟共享基础网格。整体保留项目的风格化造型，部分角色有明显低多边形特征。
- 正常开发与部署直接使用已导出的 GLB。仅重建资源时需要 Node.js、已安装的项目依赖、curl、带 Pillow 的 Python 和 Blender 5.3。第一条命令按清单取回缺失原件并核对摘要，原件留在忽略目录 `.tmp/revival/`。

```powershell
node scripts/prepare-skybound-revival.mjs
& D:/Blender/blender.exe -b --factory-startup -t 6 --python-exit-code 1 -P scripts/bake-skybound-revival.py
& D:/Blender/blender.exe -b --factory-startup -t 6 --python-exit-code 1 -P scripts/bake-skybound-revival.py -- fauna
```

## 检查

`pnpm verify` 包含原生态回归和 `verify-skybound-revival.mjs`，检查水域、区域边界、停靠点、道具碰撞、昼夜刷新和双人房间讨伐。运行 `pnpm build` 后，启动 `pnpm dev`，使用项目已有的 Playwright、Edge 和本地书库样例运行以下脚本。

```powershell
node scripts/verify-skybound-revival-browser.mjs
node scripts/verify-skybound-cabin-browser.mjs
node scripts/verify-skybound-pve-browser.mjs
```

生态浏览器测试先从正式手记前往断辕坡，再通过开发机位检查 11 个场景和时段，截图输出到 `.shots/revival/`。车厢与讨伐脚本各使用独立的桌面、触控浏览器上下文。触控模拟未衡量真机帧率。静态站点与中继需配套部署。
