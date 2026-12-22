# 阅读列车预览

[手机预览](https://wxhappylife.top/train/)与原书库同源。只有 `codex/train` 的 push 会触发 [train.yml](../../.github/workflows/train.yml)。正式首页、Compose 容器和书库数据不参与发布。

本地在仓库根目录运行 `pnpm --filter @digital-study/web dev:train`，构建用 `pnpm --filter @digital-study/web build:train`。不要提交 `apps/web/dist-train/`。仓库的常规检查仍需运行 `pnpm build`。

联机页面需要一个常驻的中继进程。部署机可运行 `pnpm relay`，再启用 `openresty.conf` 中的 `/train-multiplayer` WebSocket 路由。页面和中继需配套更新，转发 WebSocket 子协议头以支持重连。中继在内存中保存列车、时钟、家具、占用及两位旅人的实时状态。掉线后保留 30 秒，主动退出立即释放，重启进程会清空房间。决斗也由同一进程管理，需要同步更新中继、战斗模块及其依赖的世界与地形文件。详见[联机与生活系统说明](../../docs/cabin-life.md)和[战斗系统](../../docs/combat.md)。

讨伐房间还依赖 `apps/web/train/ecology/` 的生物配置、AI 和生成规则。区域死亡计时仅保存在中继进程内，重启后清空。GLB 随页面发布，静态站点更新后仍需使用同一版本的中继。查阅[世界觉醒开发与验收](../../docs/ecology.md)。

## 自动发布

1. Actions 的构建任务以只读权限安装锁定依赖，只打包列车页面的 `index.html` 与 `assets/` 文件。发布任务使用全新 runner，不检出和执行仓库代码。
2. 发布任务使用专用密钥 `TRAIN_PREVIEW_KEY` 和 [GitHub OIDC](https://docs.github.com/en/actions/reference/security/oidc) 短期令牌。SSH 固定服务器公钥。令牌的 audience 包含上传文件的 SHA-256。
3. 服务器使用专用账户 `studytrain`。管理员持有的 `/etc/digital-study-train/.ssh/authorized_keys` 用 `restrict,command="/usr/bin/python3 -IB /etc/digital-study-train/receive.py"` 限制入口。仅接受 `publish`。接收器从 GitHub 获取签名公钥，校验仓库、所有者、分支、工作流、事件、版本及包摘要。账户无须持有任何站点或仓库密钥。
4. 接收器只处理未压缩 ZIP 中的静态文件，限制 32 MiB、256 个文件。在 `/opt/1panel/apps/openresty/openresty/www/train` 中加锁，先写入新版本，再原子替换 `current` 链接。保留最近五个版本。旧运行的重试不能覆盖新版本。外层 OpenResty 单独配置 [这两条路由](openresty.conf)。
5. [线上版本](https://wxhappylife.top/train/version.json)返回提交 SHA、包摘要、版本号和发布时间。Actions 验证线上提交与触发提交相同。手机刷新页面即可看到已发布版本。若签名服务或传输失败，在 GitHub Actions 中重新运行最新提交对应的任务。

接收脚本与 OpenResty 配置只供人工安装，推送分支不会更新服务器上的这两项。变更前备份服务器当前文件并核对实际版本。接收器使用系统 Python 3、PyJWT 与 cryptography，测试命令为 `python3 -m unittest discover -s deploy/train`。修改静态文件格式时先验证接收器允许新格式。

## 暂停与回滚

- 暂停发布时先取消进行中的 Actions 任务，再由管理员将专用账户的 `authorized_keys` 改名为 `disabled`。停用密钥不影响当前页面。
- 回退页面时在上述 `www/train` 目录执行以下操作。先确认 `current` 仍指向待回退版本，两个变量分别填写完整版本号。回退只替换链接，后续新 push 仍会发布。

```sh
set -eu
exec 9>>publish.lock
flock 9
test "$(readlink current)" = "releases/$EXPECTED"
test -s "releases/$TARGET/index.html"
test -s "releases/$TARGET/version.json"
ln -s "releases/$TARGET" ".rollback-$$"
chown -h studytrain:studytrain ".rollback-$$"
mv -Tf ".rollback-$$" current
curl -fsS https://wxhappylife.top/train/version.json
```

- 撤销整个预览入口时使用首次配置时生成的 `/opt/digital-study-backups/train-<时间戳>/rollback.sh`。它会检查网关镜像和配置摘要，停用专用密钥，恢复原配置，通过 `nginx -t` 后热加载网关并验证主站。若网关之后有其他修改，请保留后续配置，仅移除本预览的两条路由。彻底退役时另行删除仓库的 `TRAIN_PREVIEW_KEY`。
