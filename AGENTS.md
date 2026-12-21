# 3d-study · 苍穹旅人项目导航

新会话先确认 `git branch --show-current`、`git rev-parse --short HEAD` 和工作区改动。以当前源码为准。项目索引在 [AI_INDEX.md](AI_INDEX.md)，网页入口为 `apps/web/train/index.html` → `main.js` → `scene.js`。

- 默认分支 `main` 用 M1–M6。`codex/train` 用 01–48，包含区域勘测、双人联机和冒险。派生分支按实际文件判断。
- 如果当前分支缺少目标功能，先用 `node .ai/find.mjs --train "队友漂移"` 等查询对照开发分支。跨分支查询只读快照，改动前确认实际目标分支。
- 普通检索只需 Node.js 22+，不依赖 pnpm、网络、用户目录或聊天历史。不能运行命令时，直接在索引中按症状、地标或函数名查表。

## 定位步骤

1. 首次接手或切换分支后，在仓库根目录运行 `node .ai/find.mjs check`。若源码已变化，可用 `node --expose-internals .ai/find.mjs refresh` 生成被 Git 忽略的 `.ai/local.json`，再按符号复核。手写说明和坐标不会自动改写。
2. 按问题选一条命令，优先阅读最相关的函数、直接引用者和对应测试。查询末尾可加 `--json`。不用整份加载 `.ai/*.json`。
3. 说明证据、复现条件、影响范围和实际验证结果。区分已验证的原因与推测。推送 `codex/train` 通常会触发站点发布，本地排查无需推送。

| 想找什么 | 仓库根目录命令 |
|---|---|
| 两个分支都有的功能 | `node .ai/find.mjs "王都"` |
| 堆栈所在函数 | `node .ai/find.mjs main.js:100` |
| 文件依赖、引用者与测试 | `node .ai/find.mjs refs scene.js` |
| 开发分支的聚落 | `node .ai/find.mjs --train "主城周围都是山和树"` |
| 开发分支的世界坐标 X、Z | `node .ai/find.mjs --train near 616 268` |
