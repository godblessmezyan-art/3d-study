# V13.1 · 圣辉王国的生物与遗迹

从正式游戏按 B 打开「冒险手记 → 讨伐」。选择目的地后按 L 降落，下车靠近。单人离线可观察，按 G 建房后可用 V 发起讨伐。步行时手记显示方位和距离。所有新增出生规则限定在曙光王都的领地，沿用存档世界、种子和原有任务进度。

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
- `adventure/encounters.js` 共用官道行程。商队受袭、骑士巡逻、狩猎和罕见生物都是自动发生的活动，不需要先接委托。商队本身没有生命值、独立掉落或救援结算。接近强盗不会触发玩家自动开战。
- `ecology/dawn.js` 按相邻九个区块分帧更新。只读环境动物不提供获取物品、捕捉或伤害入口。近处常规档最多模拟 19 只陆生动物，低档为 11 只。39 米外按较低频率更新，超出 81 米或低档 58 米卸载。鱼群在通过水下地形网格深度检查的范围内游动。鸟群用飞行环线最高点控制高度。
- `ecology/field.js` 以实例批次绘制水生动物、飞鸟、昆虫、小动物和物件。水下鱼身在投影时与水面做深度比较，岸边和码头仍可遮挡。骨骼角色复用 `ecology/view.js` 的模型池，按距离降低骨骼更新频率。环境动物、昆虫和远景鸟类是本地表现，不保证两端逐帧一致。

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
