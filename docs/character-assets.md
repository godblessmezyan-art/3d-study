# 苍穹旅人 · 人物资产选型与移植

## 游戏角色与在线试装间

从旅途菜单点击「角色试装间」，也可[直接进入](https://wxhappylife.top/train-3D-2/?characters)。选好外观后按「设为我的角色」，已打开的游戏页面会自动更新。第三人称战斗与魔导摩托共用这一选择，默认重装骑士。桌面端持武器时按 Tab 切换视角。第一人称继续使用专用手套和武器。外观只保存在当前浏览器，联机同伴和远端骑手使用银甲女骑士，房间协议和战斗判定保持原样。

| 出场位置 | 角色 |
| --- | --- |
| 战士与法师陪练 | 蛮战士、鹿角德鲁伊 |
| 城镇卫兵、遗迹禁卫、堕落圣骑士 | 重装骑士，堕落者使用暗红色调 |
| 巡逻骑士、军团骑士 | 银甲女骑士 |
| 拦路强盗、流浪剑士、行旅者 | 蛮战士、皮甲战士、皮甲战士 |
| 猎人、军团弓手、步兵、魔导师 | 兜帽游侠、兜帽游侠、皮甲战士、鹿角德鲁伊 |

近处的普通行人按原有 ID 固定外观。商贩、负重、提灯、坐席等专用动作保留原有表现。军团骑兵与非人形生物也沿用原模型。低画质最多同时显示 5 名精细 NPC，普通画质最多 12 名，距离上限分别为 23 米与 43 米。远处、超额或仍在加载的 NPC 继续使用原有渲染。人物共享网格、材质贴图和动作，每个实例单独控制骨架，换装失败保留上一套并自动重试。

运行 `node --test scripts/characters/*.test.mjs` 验证清单、蒙皮、武器握持与 NPC 数量限制。启动本地 Vite 后可在安装 Playwright 的环境中运行 `scripts/characters/game-browser.mjs`，使用与双端测试相同的 `SKYBOUND_URL`、`CHROMIUM_PATH` 与 `SKYBOUND_FIXTURE=1`。脚本使用独立浏览器上下文，覆盖试装间跨页换装、竞技场、城门和骑乘。

审核后发布六套 CC0 网页副本，模型与动作来源见[正式清单](../apps/web/train/characters/released/manifest.json)。网页副本合计 7.97 MB，保留网格三角面数量、骨架、七段动作和 PBR 贴图通道，使用 Meshopt 压缩。基础色贴图为 1280²，法线和金属度／粗糙度合图为 768²。下文 2K 规格及格式校验数据对应本地原尺寸贴图版。正常构建直接使用已审核文件，无需访问实验目录。

重建网页候选时，在仓库外的 `../character-lab/research` 中安装 `gltfpack@1.3.0` 和 `sharp@0.35.5`，然后在仓库根运行 `node scripts/characters/web-copy.mjs`。只写入实验区 `publish/`。替换正式文件前重新检查授权、哈希、动作和渲染，并更新清单。站点通过 `codex/train` 的现有发布流程上线。

## 本轮建议

首选银甲女骑士做近景剧情试验，优先看甲片边缘、脸部比例和肘膝弯曲。蓝金重装骑士的日轮、羽冠和肩甲与圣辉王国更契合，适合有名字的王都骑士。鹿角德鲁伊可用于黄金圣树附近的林地支线。三者在同一布光下容易区分，面部仍有风格化痕迹。需要台词表演的主角应另选具备头部高精网格、表情形变与独立眼球的角色。

评价顺序为写实细节、史诗奇幻风格、绑定与动作、Blender 和 Three.js 兼容性、性能、成本。使用权单独核对。首次筛选看近景材质和关节形变，面数只用于估算成本。以下结果只适用于本次下载的绑定版。工作区中没有发现另行提供、许可明确的商业游戏人物源包。

## 已取得并实测的角色

下表依次对应本地合照 `../character-lab/exports/lineup-game.png` 从左至右。`../character-lab/viewer.html` 是单文件试装间，使用桌面浏览器打开即可切换角色、查看骨架、旋转、近看、慢放及拖动进度。所有路径以仓库根目录为准，模型和试装间均在仓库外。MB 按十进制计算。

| 角色和来源 | 原始绑定版三角面 | 试验版三角面 | 试验版 MB | 美术判断与适用位置 |
| --- | ---: | ---: | ---: | --- |
| [银甲女骑士](https://grab3d.com/models/characters/female-knight/) | 300,000 | 55,000 | 6.18 | 银甲磨痕、金边与红发清晰，适合近卫或同伴。近看需检查发际线 |
| [重装骑士](https://grab3d.com/models/characters/armored-knight/) | 291,910 | 55,000 | 5.99 | 日轮纹章和仪仗色彩最贴合王都，头盔羽冠会影响视觉高度，腰间佩剑与身体连为一体 |
| [鹿角德鲁伊](https://grab3d.com/models/characters/druid/) | 299,999 | 55,000 | 5.83 | 羽片、木杖和绿袍形成辨识度。修正了木杖、披肩和腰带权重，裙摆仍需检查穿插 |
| [蛮战士](https://grab3d.com/models/characters/barbarian/) | 300,000 | 55,000 | 5.00 | 毛领和编须适合霜冠山地，肩部宽，已平滑毛领蒙皮 |
| [兜帽游侠](https://grab3d.com/models/characters/hooded-rogue/) | 300,000 | 55,000 | 3.83 | 适合斥候或林道伏兵。脸部更偏插画，衣摆缺少布料模拟 |
| [皮甲战士](https://grab3d.com/models/characters/leather-armor-warrior/) | 300,000 | 54,999 | 3.95 | 皮革色差和铆钉清晰，适合作为佣兵或商队护卫 |

[Grab3D 许可说明](https://grab3d.com/license/)将这些模型标为 CC0 1.0，允许编辑、游戏使用及再分发。[作者说明](https://grab3d.com/models/characters/druid/)披露高精版采用 Meshy 生成基础网格，再经 Blender 清理。绑定版的 24 关节、三张 2048² JPEG 和走跑动作均按文件实测。网站高模页显示的 4K 规格不适用于这些副本。[逐文件清单](../scripts/characters/sources.json)记录下载地址、授权证据和 SHA-256。

六个 `*-game.glb` 合计 30.78 MB，每个含一套蒙皮、一个网格图元、一种材质、基础色、法线和金属度／粗糙度合图。保留原 24 关节和贴图内容。减面产生的多余影响在试验版中按权重保留前四项并归一化。导出切线并修复了 13 个退化切线向量。游戏坐标为 Y 向上、正面朝 −Z。模型原始尺寸保留，未按羽冠、鹿角等附件统一缩放。

| 动作 | 来源与处理 |
| --- | --- |
| `Stride`、`Run` | 原生 `walk`、`run` 换名，保留原时间和轨道 |
| `Idle`、`Threat`、`Strike`、`Hit`、`Fall` | [KayKit Adventures](https://github.com/KayKit-Game-Assets/KayKit-Character-Pack-Adventures-1.0) 的已有 CC0 骑士动作。供体为项目 `ecology/models/knight.glb`，原件见[来源表](revival-sources.json)的 Knight。按绑定姿势校正手臂与朝向，按变形后的最低点调整根骨高度。只移植动作 |

**接入边界**　`ecology/view.js` 的普通近战状态可按上述名称选取。原 `knight.glb` 为 6,952 三角面、41 关节。新骨架使用 `RightArm`、`RightHand` 等名称，缺少独立手指、手持武器挂点、射击和瞄准动作。试装间展示空手动作，格挡和挥击仅供预演。未替换正式角色，未改战斗、联网或碰撞数据。

**性能判断**　优先给近景单体按需加载，复用材质与几何，使用 `SkeletonUtils.clone` 和独立 `AnimationMixer`。以 RGBA8 加完整 mip 链估算，三张 2K 图约占 64 MiB 显存，网页下载体积不能代替显存测试。远景应使用同源减面与烘焙版本，建议从 25,000 和 12,000 三角面开始做屏幕尺寸对比。尝试 KTX2 时同时验证解码支持与法线精度。尚未测量真机帧率、并发人数和阴影开销。

## 商业游戏、模型库与 MOD 候选

表内技术规格来自作者或商店，未购买、提取或导入这些资源。报价仅作选型时的预算参考。商业项目许可、转换许可、公开下载 GLB 及允许入库应逐项核对。

| 优先用途 | 来源与规格 | 取舍和下一步 |
| --- | --- | --- |
| 可表演的人类主角 | [Unity · MMORPG Newbie Warrior](https://assetstore.unity.com/packages/3d/characters/humanoids/humans/mmorpg-newbie-warrior-medieval-fantasy-modular-character-285185) 列有 Humanoid、ARKit 表情、待机和多套 4K 贴图 | 优先测试面部、眼睛、头发透明和衣服切换。自定义着色器与多贴图集增加转换成本，需补战斗动作 |
| 真实比例的骑士军团 | [Unity · Knight Templar Collection](https://assetstore.unity.com/packages/3d/characters/humanoids/fantasy/knight-templar-collection-350950) 页面标价 99 美元，模块化盔甲、4K 贴图、Humanoid | 优先采购评估对象。可统一阵营纹章，需确认原始网格、完整动作包及网页分发范围。仅兼容 Humanoid 动作不能证明自带战斗动作 |
| 单人近战快速接入 | [CGTrader · Knight Rigged Animated](https://www.cgtrader.com/3d-models/character/fantasy-character/knight-2683fd06-7bac-404f-9b2e-5ae5b0f65aea) 列出 33,276 三角面、35 段动作、4K 身体和 2K 配件 | 含格挡、攻击、命中与死亡，最接近当前战斗动作需求。先看弯肘和武器握持实录，确认交付格式和条款 |
| 重甲动作库 | [Darkplates 作者页](https://darkplates.itch.io/dark-fantasy-knight-free) 与 [Fab 规格](https://www.fab.com/listings/04f3294d-4338-4458-a7a9-16f6fc11142c) 标注免费、517,488 三角面、70 骨、306 段人物动作和 7 段带剑动作 | 306 段包含镜像及原地版本。生成式模型与动作，先查穿甲、步滑和根运动。作者站下载遇安全验证，未取得包内 README 或原件，保留为候选 |
| 可定制服装 | [Reallusion · Modular Medieval Knight](https://www.reallusion.com/contentstore/pack/character-creator/3d-cloth/modular-medieval-knight) 按 CC3+ 人体设计 | 覆盖骑士服饰变化，需另计角色基体、动作、工具与对应导出许可。不能按整套已动画角色估价 |
| 商业美术标杆 | [Epic · Paragon 角色包公告](https://forums.unrealengine.com/t/12-million-worth-of-paragon-assets-released-updated/108140) 涉及网格、外观、动作和动画蓝图 | 研究体块、材质分区与动作分层。原公告明确限定引擎，未取得 Three.js 所需授权，仅参考 |
| 商业游戏 MOD | [巫师 3 REDkit 协议](https://www.thewitcher.com/us/en/redkit/user-agreement) 与 [Witcher3-Blender-Tools](https://github.com/dingdio/Witcher3-Blender-Tools) | 工具可研究服装、面部和动作组织。协议对 REDkit 制作的 MOD 有游戏内、非商业用途限制，排除本项目移植 |
| 装备移植流程 | [BodySlide / Outfit Studio](https://github.com/ousnius/BodySlide-and-Outfit-Studio) | 研究体型适配、权重转移与衣装穿插。需分别核实原游戏、身体、服装、材质及动作的许可，不随工具许可自动取得素材权利 |

[Fab 标准许可摘要](https://www.fab.com/eula)区分集成到项目与单独再分发。Unity 资源另按[商店协议及具体条款](https://unity.com/legal/as-terms)核对。公开网页会向客户端交付文件，公开 Git 仓库还涉及原件或衍生文件的再分发。对存疑项目保留商品链接和技术资料，暂不复制到发布目录。

## 已授权资源的格式路线

下列是工具调研。只对有权使用的项目源件、官方 SDK 输出或已获许可的本地文件操作。遇 DRM、访问控制、加密包或未确认的第三方依赖即停在资料登记阶段。没有运行游戏拆包工具。

| 来源 | 推荐交接格式与开源工具 | 核查项 |
| --- | --- | --- |
| Unity | 首选原始 FBX、贴图及 AnimationClip，具备工程权限时可用 [UnityGLTF](https://github.com/KhronosGroup/UnityGLTF) 导出。授权的序列化资源可评估 [AssetRipper](https://github.com/AssetRipper/AssetRipper) | 复原 Avatar 与骨架映射，烘焙约束。确认颜色空间、Smoothness 到 Roughness 的换算和根位移 |
| Unreal Engine | 优先用[编辑器 glTF 导出](https://dev.epicgames.com/documentation/en-us/unreal-engine/exporting-unreal-engine-content-to-gltf)交付 Skeletal Mesh 与 Animation Sequence。另有 [FModel](https://github.com/4sval/FModel)、[UAssetAPI](https://github.com/atenfyr/UAssetAPI) 和 [Blender PSK/PSA](https://github.com/DarklightGames/io_scene_psk_psa) | 记录版本和骨架。核对厘米单位、骨轴、法线绿通道、ORM 通道、布料与插槽。动画蓝图需另做状态映射 |
| Source / Source 2 | Source 的 MDL、VVD、VTX 与 VMT、VTF 可评估 [SourceIO](https://github.com/REDxEYE/SourceIO)。Source 2 的编译模型另看 [ValveResourceFormat](https://github.com/ValveResourceFormat/ValveResourceFormat) | 两代引擎分开处理。核对骨骼序列、材质变体、附件、面部控制和左右手坐标 |
| CryEngine | [Cryengine Converter](https://github.com/Markemp/Cryengine-Converter) 评估 CHR、SKIN、CGF、CGA 以及 CAF、DBA 动画，优先交接 GLB 与完整材质目录 | 确认具体版本对骨架和动画的覆盖，逐一复核 DDS、法线、附加动作与绑定姿势 |

## 重建与接收本地包

从仓库根目录运行。测试环境为 Blender 5.1.1、Node.js 24、项目 Three.js 0.180.0 和 Vite 7.1.5。后台进程不修改已打开的 Blender 工程。下载器只处理清单中的六个公开 CC0 绑定版。已有文件会先核对哈希，内容变化时停止。

~~~powershell
$blender = 'D:/Tools/BlenderMCP/blender-5.1.1-windows-x64/blender.exe'
node scripts/characters/fetch.mjs
& $blender -b --factory-startup --disable-autoexec -t 8 --python-exit-code 1 -P scripts/characters/convert.py -- all --triangles 55000
node scripts/characters/adapt.mjs
node scripts/characters/check.mjs
node scripts/characters/viewer.mjs
& $blender -b --factory-startup --disable-autoexec -t 8 --python-exit-code 1 -P scripts/characters/lineup.py -- game
node --test scripts/characters/release.test.mjs
~~~

- 原件放在 `../character-lab/inbox/`。Blender 仅写 `../character-lab/exports/`。`*-55000.glb` 为双动作中间件，`*-game.glb` 为七动作候选。每个同名 JSON 记录来源、摘要、贴图、骨架及动作。`adapt.mjs` 针对已核验的六款骨架，供体变化时要求复核。没有通用的跨骨架自动重定向承诺。
- 本地自有或授权的 `my-knight.fbx` 需配同目录 `my-knight.json`，扩展名可选 `glb`、`gltf`、`fbx`、`blend`。记录作者、出处、条款、证据、格式、SHA-256 和能否转换。仅在核实完整来源包的转换权后将 `conversionAllowed` 设为 `true`。凭据、发票、身份信息留在仓库外。禁用自动脚本不等于能安全打开任意不可信工程。
- 可用 `(Get-FileHash ../character-lab/inbox/my-knight.fbx -Algorithm SHA256).Hash` 取摘要。以下是默认拒绝转换的模板。外部纹理引用应与模型一并整理，先审查依赖文件。可选 `maps` 按材质名指定 OpenGL 法线、基础色及 G 粗糙度 B 金属度合图，各项包含相对 inbox 的 `file` 和 `sha256`。

~~~json
{
  "format": "fbx",
  "author": "",
  "source": "",
  "license": "",
  "evidence": "",
  "conversionAllowed": false,
  "sha256": "",
  "maps": {}
}
~~~

~~~powershell
& $blender -b --factory-startup --disable-autoexec --python-exit-code 1 -P scripts/characters/convert.py -- my-knight
~~~

不传 `--triangles` 时不主动减面。此模式保留全套顶点影响，超过四组分量时需在目标渲染器另验。带形态键、共享网格或额外修改器的模型不会直接减面。复杂材质、隐藏动作、约束驱动与外置动作库可能需要先烘焙。转换成功只进入实验区，不构成发布审批。

## 发布与验收

1. 原件、下载目录、实验输出和单文件预览在仓库外。`characters/released` 仅包含[清单](../apps/web/train/characters/released/manifest.json)与明确批准入库的网页副本。添加新的实验资产不会修改正式清单。
2. 通过画质、动作、性能与权利审核后，按文件记录 `file`、`sha256`、`author`、`source`、`license`、`evidence`、`reviewedBy` 和 `conversionAllowed`、`publicWebAllowed`、`repositoryAllowed` 三项布尔值。尤其要核对角色、贴图、装备和外来动作的组合权利。条件齐备后才能人工加入已审核 GLB，并在运行时代码中显式引用。构建插件只校验记录和文件一致性，无法代替授权判断。
3. 旧 `ecology/models` 目录采用全量导入，[基线](../scripts/characters/ecology-baseline.json)锁定本轮开始时的 23 个 GLB。新增或更改旧目录中的任意 GLB，包括动物，都要核对其来源并同步维护基线。新人物应走独立正式目录。Git 忽略规则不能阻止强制暂存或保护已跟踪文件。
4. `check.mjs` 用 Three.js 加载骨架、独立克隆、检查关节索引和权重，每个动作采五帧，记录最低点和相对绑定姿势的最大边长增量。节点测试跳过图像解码，实际浏览器另外加载三张 PBR 图。六个候选均通过 210 个姿态采样，Khronos glTF Validator 2.0.0-dev.3.10 对最终六个 GLB 均报 0 错误、0 警告。最大采样下沉约 2.3 厘米。形变检查无法保证任何两帧之间都没有穿模。
5. 用同一个兜帽游侠另行生成 FBX、分离式 glTF 和 Blender 文件做往返测试。三者均输出 24 关节、两段动作。FBX 首次丢失金属度与粗糙度合图，按本地 `roundtrip-fbx.json` 的 `maps` 重接后三张贴图摘要均一致。FBX 的动作名带骨架前缀。该测试仅覆盖标准输入，未实测任何专有引擎容器。
