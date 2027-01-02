import AppKit
import SwiftUI

private let base = URL(string: "http://127.0.0.1:18431/")!

struct Snapshot: Decodable {
    struct FiveHours: Decodable {
        let remaining, reset, budget: Double?
        let countdown: String

        var detail: String {
            let time = reset.map { clock($0, date: true) + " 重置" } ?? "暂无重置时间"
            return time + (budget.map { " · 时均预算 " + number($0) + "%" } ?? "")
        }
    }

    let minutes: Int
    let five: FiveHours?
    let until: Double
    let observed, reset, remaining, drop, score, tiboDeadline: Double?
    let count, sessions: Int
    let main, sub, done: Int?
    let budget: Double?
    let countdown: String
    let trend: [[Double]]
    let scores: [Double?]
    let partial: Bool
    let update: String?

    var toolTip: String {
        var text = "刻度"
        if minutes != 0 {
            text += minutes == 300 ? " · 五小时额度剩余 " : " · 周额度剩余 "
            text += remaining.map { number($0) + "%" } ?? "—"
            if let five {
                text += " · 五小时额度剩余 " + (five.remaining.map { number($0) + "%" } ?? "—")
            }
        }
        text += " · 今日工作强度 " + (score.map(number) ?? "—") + " 分"
        if let observed { text += " · " + clock(observed, date: true) + " 快照" }
        return text
    }
}

private func number(_ value: Double) -> String {
    value.formatted(.number.precision(.fractionLength(0...2)))
}

private func clock(_ millis: Double, date: Bool = false) -> String {
    let formatter = DateFormatter()
    formatter.dateFormat = date ? "M月d日 HH:mm" : "HH:mm"
    return formatter.string(from: Date(timeIntervalSince1970: millis / 1000))
}

enum UpgradeState: String {
    case available = "立即更新 ›", installing = "正在更新…", failed = "重试 ›"
}

struct Panel: View {
    @ObservedObject var app: MenuApp

    var body: some View {
        VStack(spacing: 0) {
            HStack(spacing: 8) {
                Image(systemName: "waveform")
                    .font(.system(size: 16, weight: .bold)).foregroundStyle(.pink)
                Text("刻度").font(.system(size: 15, weight: .semibold))
                Spacer()
                Text(app.status).font(.system(size: 11)).foregroundStyle(.secondary)
                    .help("仅在本机处理，每 3 分钟自动刷新")
                Button { app.refresh(force: true) } label: {
                    Image(systemName: "arrow.clockwise").frame(width: 22, height: 22)
                }.disabled(app.loading).help("重新扫描").accessibilityLabel("重新扫描")
                Menu {
                    Button("按时段查看") { app.open("inspect") }
                    Button("支持作者") {
                        NSWorkspace.shared.open(URL(string: "https://github.com/FlowRUI/kedu")!)
                    }
                    Divider()
                    Button("退出刻度") { NSApp.terminate(nil) }
                } label: {
                    Image(systemName: "ellipsis").font(.body.bold()).frame(width: 21, height: 22)
                }.menuStyle(.borderlessButton).menuIndicator(.hidden).fixedSize()
                    .accessibilityLabel("更多操作")
            }
            if let s = app.snapshot, s.minutes != 0 {
                let short = s.minutes == 300
                let period = short ? "本轮" : "今日"
                Button { app.open(short ? "quota5" : "quota") } label: {
                    HStack(alignment: .top, spacing: 10) {
                        reading(short ? "五小时额度" : "周额度剩余", "bolt.fill", .blue, s.remaining, "%")
                        VStack(alignment: .trailing, spacing: 7) {
                            if s.trend.count > 1, let drop = s.drop {
                                Text(period + (drop == 0 ? "首尾持平" : "下降 " + number(drop) + " 个百分点"))
                                chart(s.trend).frame(height: 45)
                                    .accessibilityLabel(short ? "本轮五小时额度剩余走势" : "今日周额度剩余走势")
                            } else {
                                Text(s.remaining == nil ? "等待额度快照" : period + "暂无可比记录")
                            }
                        }.frame(width: 144).font(.system(size: 12)).foregroundStyle(.secondary)
                    }.contentShape(Rectangle())
                }.padding(.top, 18)
                    .help(s.observed.map { clock($0, date: true) + " 快照 · 点按查看额度走势" } ?? "查看额度明细")
                HStack(spacing: 10) {
                    metric("距重置", s.countdown)
                    metric(short ? "时均预算" : "日均预算", s.budget.map { number($0) + "%" })
                        .help(short ? "剩余额度按剩余时间均分，不足一小时按一小时计。仅供参考。" : "剩余周额度按剩余时间均分，不足一天按一天计。仅供参考。")
                    metric("今日会话", s.sessions.formatted())
                        .help("本机 Codex 主会话和子代理合计，\(s.count.formatted()) 次请求")
                }.padding(.top, 10).padding(.bottom, 16)
                Divider()
                if let five = s.five {
                    Button { app.open("quota5") } label: {
                        HStack(spacing: 6) {
                            Image(systemName: "clock.fill").foregroundStyle(.blue)
                            Text("五小时额度")
                            Text(five.remaining.map { number($0) + "%" } ?? "—")
                                .font(.system(size: 16, weight: .semibold, design: .rounded))
                            Spacer()
                            Text(five.reset == nil ? "暂无重置时间" : "距重置 " + five.countdown).font(.system(size: 12)).foregroundStyle(.secondary)
                            Image(systemName: "chevron.right").font(.system(size: 9, weight: .semibold)).foregroundStyle(.tertiary)
                        }.lineLimit(1).minimumScaleFactor(0.8).padding(.vertical, 10).contentShape(Rectangle())
                    }.help(five.detail)
                    Divider()
                }
            }
            if let s = app.snapshot {
                Button { app.open("work") } label: {
                    HStack(alignment: .top, spacing: 10) {
                        reading("今日工作强度", "heart.fill", .pink, s.score, "分")
                        VStack(alignment: .trailing, spacing: 7) {
                            Text("近七天").font(.system(size: 12)).foregroundStyle(.secondary)
                            scoreBars(s.scores)
                        }.frame(width: 144)
                    }.contentShape(Rectangle())
                }.padding(.top, 16).help("查看工作强度和六维评分依据")
                HStack(spacing: 10) {
                    metric("主会话", s.main?.formatted())
                    metric("子代理", s.sub?.formatted())
                    metric("完成轮次", s.done?.formatted())
                }.padding(.top, 10).padding(.bottom, 16)
                if s.partial {
                    Text("部分日志未读，统计可能不全").font(.caption).foregroundStyle(.orange).padding(.bottom, 12)
                }
                Divider()
                HStack(spacing: 5) {
                    if s.minutes == 0 {
                        Text("今日 \(s.sessions.formatted()) 个会话 · \(s.count.formatted()) 次请求")
                            .lineLimit(1).minimumScaleFactor(0.8)
                    } else if let limit = s.tiboDeadline, limit > s.until, limit < (s.reset ?? .infinity) {
                        Image(systemName: "dot.radiowaves.left.and.right")
                        Link("Tibo 预告 · " + clock(limit, date: true) + " 前", destination: URL(string: "https://codex-resets.com/")!)
                            .help("Codex Resets 整理，额外重置时间仅供参考。" + (s.reset.map { "常规重置 " + clock($0, date: true) } ?? ""))
                    } else {
                        Image(systemName: "clock.arrow.circlepath")
                        Text(s.reset.map { $0 > s.until ? clock($0, date: true) + " 重置" : "已过重置时间" } ?? "暂无重置时间")
                    }
                    Spacer()
                    Button { app.open("week") } label: {
                        HStack(spacing: 4) {
                            Text("打开看板")
                            Image(systemName: "arrow.up.right").font(.system(size: 11, weight: .semibold))
                        }.foregroundStyle(.blue).fontWeight(.medium).frame(height: 24)
                    }
                }.font(.system(size: 12)).foregroundStyle(.secondary).padding(.top, 10)
                if let version = s.update {
                    Divider().padding(.vertical, 10)
                    Button { app.upgrade(version) } label: {
                        HStack {
                            Text(app.upgradeState == .failed ? "更新失败" : "发现新版本 \(version)")
                            Spacer()
                            Text(app.upgradeState.rawValue).foregroundStyle(.blue).fontWeight(.medium)
                        }.font(.system(size: 12)).frame(height: 24).contentShape(Rectangle())
                    }.disabled(app.upgradeState == .installing)
                }
            } else if app.loading {
                ProgressView("正在读取本机记录…").controlSize(.small).padding(.vertical, 46)
            } else {
                Text("暂时无法获取统计，请点刷新重试。").foregroundStyle(.secondary).padding(.vertical, 35)
            }
        }.buttonStyle(.plain).padding(.horizontal, 20).padding(.top, 14).padding(.bottom, 12)
            .frame(width: 342).background(Color(nsColor: .controlBackgroundColor))
    }

    private func reading(_ label: String, _ icon: String, _ color: Color, _ value: Double?, _ unit: String) -> some View {
        VStack(alignment: .leading, spacing: 2) {
            HStack(spacing: 4) {
                Image(systemName: icon).foregroundStyle(color)
                Text(label)
                Image(systemName: "chevron.right").font(.system(size: 9, weight: .semibold)).foregroundStyle(.tertiary)
            }.font(.system(size: 13, weight: .medium))
            HStack(alignment: .firstTextBaseline, spacing: 3) {
                Text(value.map(number) ?? "—")
                    .font(.system(size: 44, weight: .semibold, design: .rounded)).tracking(-1)
                if value != nil {
                    Text(unit).font(.system(size: 20, weight: .medium, design: .rounded)).foregroundStyle(.secondary)
                }
            }.lineLimit(1).minimumScaleFactor(0.6)
        }.frame(maxWidth: .infinity, alignment: .leading)
    }

    private func metric(_ label: String, _ value: String?) -> some View {
        VStack(alignment: .leading, spacing: 4) {
            Text(label).font(.system(size: 12)).foregroundStyle(.secondary)
            Text(value ?? "—").font(.system(size: 17, weight: .medium, design: .rounded))
                .lineLimit(1).minimumScaleFactor(0.7)
        }.frame(maxWidth: .infinity, alignment: .leading)
    }

    private func scoreBars(_ scores: [Double?]) -> some View {
        HStack(alignment: .bottom, spacing: 7) {
            ForEach(scores.indices, id: \.self) { i in
                let score = scores[i]
                let title = i == 6 ? "今天" : "\(6-i) 天前"
                let value = score.map { number($0) + " 分" } ?? "暂无记录"
                let color: Color = score == nil ? .secondary.opacity(0.3) : .pink.opacity(i == 6 ? 1 : 0.32)
                RoundedRectangle(cornerRadius: 4)
                    .fill(color)
                    .frame(height: CGFloat(max(2.0, (score ?? 0) * 0.45)))
                    .help(title + " · " + value)
            }
        }.frame(height: 45, alignment: .bottom)
    }

    private func chart(_ series: [[Double]]) -> some View {
        Canvas { ctx, size in
            let start = series.first![0], end = series.last![0]
            let values = series.map { $0[1] }
            let hi = values.max()!, range = hi - values.min()!
            var line = Path(), previous = CGPoint.zero
            for (index, pair) in series.enumerated() {
                let x = 3 + (size.width - 9) * (pair[0] - start) / max(end - start, 1)
                let y = range > 0 ? 4 + (size.height - 14) * (hi - pair[1]) / range : size.height / 2
                let point = CGPoint(x: x, y: y)
                if index == 0 {
                    line.move(to: point)
                } else if pair[0] - series[index - 1][0] > 3600000 {
                    var gap = Path()
                    gap.move(to: previous)
                    gap.addLine(to: point)
                    ctx.stroke(gap, with: .color(.blue.opacity(0.55)), style: StrokeStyle(lineWidth: 1.5, dash: [3,3]))
                    line.move(to: point)
                } else {
                    line.addLine(to: point)
                }
                previous = point
            }
            ctx.stroke(line, with: .color(.blue), style: StrokeStyle(lineWidth: 2.2, lineCap: .round, lineJoin: .round))
            ctx.fill(Path(ellipseIn: CGRect(x: previous.x-6, y: previous.y-6, width: 12, height: 12)), with: .color(.blue.opacity(0.16)))
            ctx.fill(Path(ellipseIn: CGRect(x: previous.x-3, y: previous.y-3, width: 6, height: 6)), with: .color(.blue))
        }.help("虚线表示超过一小时没有快照")
    }
}

@MainActor
final class MenuApp: NSObject, NSApplicationDelegate, ObservableObject {
    @Published var snapshot: Snapshot?
    @Published var status = "启动中"
    @Published var loading = true
    @Published var upgradeState = UpgradeState.available
    private let item = NSStatusBar.system.statusItem(withLength: NSStatusItem.squareLength)
    private let popover = NSPopover()
    private let server = Process()
    private var timer: Timer?

    func applicationDidFinishLaunching(_ notification: Notification) {
        let button = item.button!
        button.image = NSImage(systemSymbolName: "waveform", accessibilityDescription: "刻度")?
            .withSymbolConfiguration(.init(pointSize: 14, weight: .medium))
        button.imagePosition = .imageOnly
        button.toolTip = "刻度 · 正在读取本机记录"
        button.target = self
        button.action = #selector(togglePanel)
        popover.behavior = .transient
        popover.contentViewController = NSHostingController(rootView: Panel(app: self))
        let dir = FileManager.default.homeDirectoryForCurrentUser
            .appendingPathComponent("Library/Application Support/Kedu/app")
        let node = Bundle.main.object(forInfoDictionaryKey: "KeduNode") as! String
        server.executableURL = URL(fileURLWithPath: node)
        server.arguments = [dir.appendingPathComponent("server.cjs").path, "--no-open"]
        server.currentDirectoryURL = dir
        var env = ProcessInfo.processInfo.environment
        env["KEDU_INSTALLED"] = "1"
        env["KEDU_MENU"] = "1"
        env["PATH"] = "/opt/homebrew/bin:/usr/local/bin:" + (env["PATH"] ?? "/usr/bin:/bin")
        server.environment = env
        server.standardInput = Pipe()
        let output = Pipe()
        server.standardOutput = output
        output.fileHandleForReading.readabilityHandler = { handle in
            let ready = !handle.availableData.isEmpty
            handle.readabilityHandler = nil
            if ready {
                DispatchQueue.main.async {
                    self.loading = false
                    self.refresh()
                    self.timer = Timer.scheduledTimer(timeInterval: 180, target: self, selector: #selector(self.tick), userInfo: nil, repeats: true)
                }
            }
        }
        server.terminationHandler = { process in
            DispatchQueue.main.async {
                if process.terminationStatus != 0 { self.reportError() }
                NSApp.terminate(nil)
            }
        }
        do {
            try server.run()
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.35) {
                if !self.popover.isShown { self.togglePanel() }
            }
        } catch { reportError(); NSApp.terminate(nil) }
    }

    private func reportError() {
        let alert = NSAlert()
        alert.messageText = "刻度未能启动本机服务"
        alert.informativeText = "请检查 Node.js 是否可用，以及端口 18431 是否已被占用。"
        alert.runModal()
    }

    @objc private func tick() { refresh(force: true) }

    func upgrade(_ version: String) {
        guard upgradeState != .installing, let dir = server.currentDirectoryURL else { return }
        upgradeState = .installing
        let installer = Process()
        installer.executableURL = server.executableURL
        installer.currentDirectoryURL = dir
        installer.environment = server.environment
        installer.arguments = [dir.appendingPathComponent("update.cjs").path, version]
        installer.terminationHandler = { process in
            if process.terminationStatus != 0 {
                DispatchQueue.main.async { self.upgradeState = .failed }
            }
        }
        do { try installer.run() } catch { upgradeState = .failed }
    }

    func refresh(force: Bool = false) {
        guard !loading else { return }
        loading = true
        status = "更新中"
        Task {
            defer {
                loading = false
                DispatchQueue.main.async {
                    if self.popover.isShown {
                        self.popover.contentSize = self.popover.contentViewController!.view.fittingSize
                    }
                }
            }
            var request = URLRequest(url: base.appendingPathComponent("api/menu"), timeoutInterval: 170)
            request.httpMethod = force ? "POST" : "GET"
            request.setValue("local", forHTTPHeaderField: "X-Kedu")
            do {
                let (data, _) = try await URLSession.shared.data(for: request)
                let s = try JSONDecoder().decode(Snapshot.self, from: data)
                if s.update != snapshot?.update && upgradeState == .failed { upgradeState = .available }
                snapshot = s
                status = clock(s.until) + " 更新"
                item.button?.toolTip = s.toolTip
            } catch {
                status = "更新失败"
                item.button?.toolTip = "刻度 · 刷新失败"
            }
        }
    }

    @objc private func togglePanel() {
        if popover.isShown { popover.performClose(nil); return }
        let button = item.button!
        NSApp.activate(ignoringOtherApps: true)
        popover.contentSize = popover.contentViewController!.view.fittingSize
        popover.show(relativeTo: button.bounds, of: button, preferredEdge: .minY)
        if let s = snapshot, Date().timeIntervalSince1970 - s.until / 1000 > 180 { refresh() }
    }

    func applicationShouldHandleReopen(_ sender: NSApplication, hasVisibleWindows flag: Bool) -> Bool {
        if !popover.isShown { togglePanel() }
        return false
    }

    func open(_ page: String) {
        popover.performClose(nil)
        NSWorkspace.shared.open(URL(string: "#" + page, relativeTo: base)!.absoluteURL)
    }

    func applicationWillTerminate(_ notification: Notification) {
        timer?.invalidate()
        if server.isRunning { server.terminationHandler = nil; server.terminate() }
    }
}

@main
struct Kedu {
    @MainActor static func main() {
        let app = NSApplication.shared
        let delegate = MenuApp()
        app.delegate = delegate
        app.setActivationPolicy(.accessory)
        withExtendedLifetime(delegate) { app.run() }
    }
}
