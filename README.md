# Skybound

苍穹旅人是一个以私人列车为起点的开放世界阅读与飞行体验。玩家可以在车厢中阅读，驾驶列车飞往八个区域，在港口降落后步行探索王都、田野和浮岛。

## 本地运行

需要 Node.js 22+、Corepack 和 pnpm。

```powershell
corepack enable
pnpm install
pnpm dev
```

开发服务器默认运行在 `http://127.0.0.1:5188/train-3D-2/`。生产构建使用 `pnpm build`，输出到 `apps/web/dist-train`。

## 验证

```powershell
pnpm verify
```

浏览器回归测试需要设置 `SKYBOUND_URL`，Blender 网格检查需要本地 Blender 和 `BLENDER_BIN`。

## 目录

- `apps/web/train` 运行时场景、列车、地形、城市和阅读器
- `deploy/train` 独立静态发布与回滚脚本
- `scripts/verify-skybound-*.mjs` 几何、城市、LOD 和浏览器检查
- `docs/SKYBOUND.md` 设计说明、验收记录和发布记录
