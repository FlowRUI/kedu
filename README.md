# 刻度 · 看懂你的 Codex 用量

**下一轮长任务，今天还跑得动吗？** 点一下 Windows 右下角托盘或 Mac 菜单栏的波形，就能看到额度还剩多少、离重置多久、今天的 AI 工作强度。想知道额度掉得最快的那段时间做了什么，再点进看板。

[下载最新版](https://github.com/FlowRUI/kedu/releases/latest) · [一分钟上手](#一句话安装) · [使用说明](使用说明.md)

<img src="https://raw.githubusercontent.com/FlowRUI/kedu/main/docs/menu.png" width="366" alt="刻度菜单栏浮窗，展示剩余额度、日均预算和工作强度">

*界面截图使用演示数据。刻度是独立开发的本机工具，免费使用，无需注册或 API 密钥。*

## 一句话安装

把下面这句话发给能在你电脑上运行命令的 Codex。

> 请按 https://github.com/FlowRUI/kedu 的 README 安装或更新刻度，Windows 用托盘版，Mac 用菜单栏版，创建桌面图标并打开。

Windows 任务栏右下角和 Mac 菜单栏都只留一个波形图标。鼠标悬停看剩余额度和工作强度，点一下展开浮窗。Windows 如果没看到图标，点时钟旁的「∧」查看隐藏图标，也可以双击桌面「刻度」。服务运行时也能打开[本机看板](http://127.0.0.1:18431/#week)。

## 看一眼，再决定要不要点进去

| 我想知道 | 在刻度里这样看 |
| --- | --- |
| 还能用多少，什么时候重置？ | 周额度看日均预算，五小时额度看时均预算。同时有两种额度时，点各自的卡片看走势和重置时间。 |
| 刚才忙了两小时，额度掉在哪段？ | 按时段对比首尾快照，顺着曲线看当时活跃的会话、未缓存输入和缓存命中率。 |
| 同时跑了几个任务？ | 会话用标题显示，默认列出前三，展开后可以区分主会话与子代理。 |
| 这周哪天最忙？ | 在七天趋势里切换工作强度、额度降幅、Token 和命中率。点一天，看六维评分和 24 小时热力图。 |
| Tibo 又预告提前重置了吗？ | 在「… → Tibo 探测器」手动开启。每晚查一次公开公告，预告与实际额度分开展示。 |

![刻度首页与七天趋势，演示数据](https://raw.githubusercontent.com/FlowRUI/kedu/main/docs/overview.png)

**工作节奏有两种看法。** 粉色看消息和工具调用等活动的密度，紫色看 Codex 输入和输出的总量。一次长上下文请求就可能带来很高的 Token 量。工作强度分数只帮你回顾节奏，不能换算成工时或绩效。

![工作强度与小时热力图，演示数据](https://raw.githubusercontent.com/FlowRUI/kedu/main/docs/rhythm.png)

## 安装步骤

1. Windows 下载 [kedu-windows.zip](https://github.com/FlowRUI/kedu/releases/latest/download/kedu-windows.zip)，Mac 和 Linux 下载 [kedu.zip](https://github.com/FlowRUI/kedu/releases/latest/download/kedu.zip)。对照同一版本的 [SHA256SUMS.txt](https://github.com/FlowRUI/kedu/releases/latest/download/SHA256SUMS.txt) 校验对应文件的 SHA-256，完整解压到临时目录。附件不可用时可使用仓库中与发布版本对应的标签。请勿覆盖已有个人目录。
2. 使用 Node.js 20 或更新版本。macOS 找不到 `node` 时，可检查 `/Applications/ChatGPT.app/Contents/Resources/node` 或 `/Applications/Codex.app/Contents/Resources/node` 并用可用的绝对路径运行。工作强度需要 Python 3.9 或更新版本。缺少 Python 时仍可查看额度与用量。无需 npm 安装。
3. 在含 `install.cjs` 的目录中选择一种安装方式。

**Windows 10 / 11 托盘版** 请在 Windows 本机的 PowerShell 或命令提示符中安装。需要 .NET Framework 4.8 和 Windows PowerShell。Windows 包带有未签名的托盘程序，不需要安装 Visual Studio。用源码或通用包安装时，安装器调用系统 C# 编译器在本机生成托盘程序。工作强度还需能运行 `python` 或设置环境变量 `PYTHON3` 指向 Python 3.9+ 的可执行文件。

```powershell
node install.cjs --tray --desktop
```

Windows 默认安装托盘版。旧版用户用同一命令升级，保留 Tibo 设置。启动后自动弹出摘要，再次双击桌面图标可唤回同一个浮窗。左键展开或收起，右键可打开看板、按时段查看、刷新或退出。每 3 分钟刷新本机统计。只在 WSL 里运行 Codex 的用户，请先确认 Windows 可以读到对应的日志目录。

**Mac 菜单栏版** 需要 macOS 13 及以上、Swift 命令行工具和 `codesign`。应用在本机编译并做本地签名，未经 Apple 公证。装好后点击波形或双击桌面图标，按「打开看板」进入详情。

```sh
node install.cjs --menubar --desktop
```

**普通网页版** 适合 Linux 桌面、未安装 Swift 的 Mac 和只想用浏览器的 Windows 电脑。安装后自动打开本机看板。

```sh
node install.cjs --web --desktop
```

首次扫描可能需要几十秒。公司设备可能限制运行应用，请在能读取自己 Codex 记录的电脑上安装。

### 以后怎么打开

| 系统 | 应用入口 |
| --- | --- |
| macOS | 桌面「刻度」、菜单栏波形，或 `~/Applications/刻度.app` |
| Windows | 任务栏右下角波形、桌面「刻度」或开始菜单 |
| Linux 桌面 | 应用菜单中的「刻度」，或运行 `~/.local/share/Kedu/app/open.sh` |

Windows 托盘已通过交叉编译与安装流程模拟，尚未在 Windows 桌面实测。Linux 的启动入口也尚未实机验证。公司设备可能限制运行应用或创建快捷方式。建议在宿主桌面系统安装，以读取该系统上的 Codex 记录。

### 退出、更新与卸载

关闭浏览器标签页后，服务仍可在本机访问。点击右上角「… → 退出刻度」即可停止。不会设置开机自启。Mac 菜单栏版升级时会保留安装方式，换过 Node 路径请重新运行安装器。

从 1.4.0 起，Mac 菜单栏版和 Windows 托盘版在运行期间按本地日期每天自动检查一次。发现新版后，点浮窗底部的「立即更新」，刻度会下载对应平台的安装包，校验 SHA-256 后安装并重新打开。没有新版时浮窗保持原样。

1.3.0 及更早版本需要先用上面的一句话升级一次。也可手动下载最新版，校验、解压后再次运行安装命令。

| 命令 | 用途 |
| --- | --- |
| `node install.cjs --open` | 打开已安装的刻度 |
| `node install.cjs --stop` | 停止安装版服务 |
| `node install.cjs --uninstall` | 移除安装器创建的应用与快捷方式，保留 Codex 记录 |
| `node install.cjs --no-open` | 仅安装应用菜单入口 |
| `node server.cjs` | 可选的免安装体验。关闭该终端或按 Control+C 退出 |

## 数据范围

- **版本检查。** 菜单栏和托盘版会访问 GitHub 的公开发布页。只有点击更新才会下载安装包。GitHub 能看到请求 IP 和客户端信息，刻度不会发送本机使用数据。普通网页版不自动检查版本。
- **可选的 Tibo 探测器**只向 [Codex Resets](https://codex-resets.com/) 请求公开状态。首次开启立即检查，以后按电脑本地时间每晚 21:00 检查，错过后恢复运行补一次。站点可看到网络请求的 IP 和客户端名称。不会向它发送本地日志、标题、额度或账号信息。预告不能保证你的账号获得重置，不会自动使用重置卡。

- 服务只监听 `127.0.0.1:18431`。程序读取本地日志，不上传统计，不跨设备同步，不需要公开你的账号或提示词。其他用户拿到的只有程序。访问权限足够的本机程序仍可读取本机统计。
- 刻度按本机日志里的实际周期显示周额度和五小时额度，无需选择套餐。没读到额度时仍能查看本机用量。额度快照可能反映同一账号在其他设备上的消耗。请求与 Token 统计只覆盖本机可读记录，无法据此证明单个会话实际扣掉的额度。
- 「今日有多忙」还会读取本机 Antigravity、Claude Code 和 Codex 的活动统计。导出的个人周报可能包含使用习惯。若要推荐给别人，请点「分享安装」。会话标题仅显示在本机看板，导出周报不含标题。

详见[使用说明](使用说明.md)。本项目包含 AI Daily Pulse 采集器与 fzstd，保留其 [AI Daily Pulse 许可](vendor/pulse-LICENSE) 和 [fzstd 许可](vendor/fzstd-LICENSE)。
