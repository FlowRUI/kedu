# 刻度 · Codex 工作周报

查看这台电脑最近七天的 Codex 周额度、Token 和 AI 工作强度。选一段时间，就能看到额度前后变化、本机请求和数据缺口。

## 发给 Codex 的一句话

> 请按 https://github.com/FlowRUI/kedu 的 README 在本机安装「刻度」，创建桌面图标并打开周报。

适用于能在你电脑上操作文件、运行命令的 Codex。安装完成后，从桌面双击 **刻度**，或在系统应用中搜索 **刻度**。只要本机服务还在运行，也可访问 [本机周报](http://127.0.0.1:18431/)。每台电脑各自安装，独立统计。

## 安装步骤

1. 从 [最新发布](https://github.com/FlowRUI/kedu/releases/latest) 下载 [kedu.zip](https://github.com/FlowRUI/kedu/releases/latest/download/kedu.zip) 和 [SHA256SUMS.txt](https://github.com/FlowRUI/kedu/releases/latest/download/SHA256SUMS.txt)，校验压缩包的 SHA-256，再完整解压到临时目录。若发布附件暂时无法下载，可改用本仓库的 `v1.0.0` 标签源码。不要覆盖已存在的个人目录。
2. 检查本机 **Node.js 20 或更新版本**。macOS 如果没有 `node` 命令，可以检查 `/Applications/ChatGPT.app/Contents/Resources/node` 或 `/Applications/Codex.app/Contents/Resources/node` 是否存在、版本是否合适。工作强度需要 Python 3.9 或更新版本，缺少 Python 时仍可查看 Codex 用量和额度。
3. 在含 `install.cjs` 的目录中运行下方命令。如果使用应用内附带的 Node，请把 `node` 换成它的完整路径。无需管理员权限、npm 安装、API 密钥或额外登录。

```sh
node install.cjs --desktop
```

4. 安装器会创建用户级入口，启动本地服务并打开浏览器。若浏览器未弹出，请打开 [http://127.0.0.1:18431/](http://127.0.0.1:18431/)。初次扫描可能需要几十秒。页面能显示周报或“没有找到最近七天的用量记录”，即表示启动成功。安装和排查期间请勿上传本地日志、截图或统计文件。

### 以后怎么打开

| 系统 | 应用入口 |
| --- | --- |
| macOS | 桌面「刻度」、聚焦搜索「刻度」，或 `~/Applications/刻度.app` |
| Windows | 桌面「刻度」或开始菜单 |
| Linux 桌面 | 应用菜单中的「刻度」，或运行 `~/.local/share/Kedu/app/open.sh` |

macOS 已做本地验证。Windows 和 Linux 提供启动入口，尚未在对应系统实机验证。公司设备可能限制运行应用或创建快捷方式。建议在宿主桌面系统安装，以读取该系统上的 Codex 记录。

### 退出、更新与卸载

关闭浏览器标签页后，服务仍可在本机访问。点击页面底部的「退出刻度」即可停止。不会设置开机自启。

在解压目录中可以使用以下命令，也可以让 Codex 帮你运行。更新时重新下载最新版，校验、解压并再次运行安装命令。

| 命令 | 用途 |
| --- | --- |
| `node install.cjs --open` | 打开已安装的刻度 |
| `node install.cjs --stop` | 停止安装版服务 |
| `node install.cjs --uninstall` | 移除安装器创建的应用与快捷方式，保留 Codex 记录 |
| `node install.cjs --no-open` | 仅安装应用菜单入口 |
| `node server.cjs` | 可选的免安装体验。关闭该终端或按 Control+C 退出 |

## 数据范围

- 服务只监听 `127.0.0.1:18431`。程序读取本地日志，不上传统计，不跨设备同步，不需要公开你的账号或提示词。其他用户拿到的只有程序。访问权限足够的本机程序仍可读取本机统计。
- 额度显示本机日志里最新的周额度快照。它可能反映同一账号在其他设备上的消耗。请求与 Token 统计只覆盖本机可读记录，无法据此证明单个会话实际扣掉的额度。
- 「今日有多忙」还会读取本机 Antigravity、Claude Code 和 Codex 的活动统计。导出的个人周报可能包含使用习惯。若要推荐给别人，请点「分享安装」。

详见[使用说明](使用说明.md)。本项目包含 AI Daily Pulse 采集器与 fzstd，保留其 [AI Daily Pulse 许可](vendor/pulse-LICENSE) 和 [fzstd 许可](vendor/fzstd-LICENSE)。
