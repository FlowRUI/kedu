using System;
using System.Diagnostics;
using System.Globalization;
using System.IO;
using System.Linq;
using System.Net.Http;
using System.Reflection;
using System.Text.RegularExpressions;
using System.Threading;
using System.Threading.Tasks;
using System.Web.Script.Serialization;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Controls.Primitives;
using System.Windows.Input;
using System.Windows.Markup;
using System.Windows.Media;
using System.Windows.Shapes;
using System.Windows.Threading;
using Forms = System.Windows.Forms;
using Path = System.IO.Path;

[assembly: AssemblyTitle("刻度")]
[assembly: AssemblyProduct("刻度")]
[assembly: AssemblyVersion("1.4.0.0")]

class Quota
{
    public long? observed { get; set; }
    public long? reset { get; set; }
    public double? remaining { get; set; }
    public double? budget { get; set; }
    public string countdown { get; set; }
}

sealed class Snapshot : Quota
{
    public string update { get; set; }
    public int minutes { get; set; }
    public Quota five { get; set; }
    public long until { get; set; }
    public long? tiboDeadline { get; set; }
    public double? drop { get; set; }
    public double? score { get; set; }
    public int sessions { get; set; }
    public int count { get; set; }
    public int? main { get; set; }
    public int? sub { get; set; }
    public int? done { get; set; }
    public bool partial { get; set; }
    public double[][] trend { get; set; }
    public double?[] scores { get; set; }
}

sealed class Tray
{
    const string Home = "http://127.0.0.1:18431/";
    readonly Window panel;
    readonly Forms.NotifyIcon icon = new Forms.NotifyIcon();
    readonly Process server = new Process();
    readonly DispatcherTimer timer = new DispatcherTimer { Interval = TimeSpan.FromMinutes(3) };
    readonly HttpClient client = new HttpClient(new HttpClientHandler { UseProxy = false, AllowAutoRedirect = false })
        { Timeout = TimeSpan.FromSeconds(170) };
    readonly ContextMenu menu = new ContextMenu();
    readonly Brush blue = new SolidColorBrush(Color.FromRgb(10,132,255));
    readonly Brush pink = new SolidColorBrush(Color.FromRgb(255,45,85));
    System.Drawing.Rectangle area;
    DateTime hiddenAt;
    bool ready, busy, quitting;

    [STAThread]
    static void Main(string[] args)
    {
        bool first;
        using (var reopen = new EventWaitHandle(false, EventResetMode.AutoReset, @"Local\Kedu.Tray", out first))
        {
            if (!first) { reopen.Set(); return; }
            var app = new Application { ShutdownMode = ShutdownMode.OnExplicitShutdown };
            try
            {
                var tray = new Tray();
                app.Exit += (s,e) => tray.Dispose();
                var wait = ThreadPool.RegisterWaitForSingleObject(reopen, (s,t) =>
                    app.Dispatcher.BeginInvoke(new Action(tray.Show)), null, Timeout.Infinite, false);
                app.Startup += (s,e) => tray.Start(args);
                app.Run();
                wait.Unregister(null);
            }
            catch (Exception e)
            {
                MessageBox.Show("刻度启动失败。请检查 Node.js 和 .NET Framework。\n" + e.GetBaseException().Message, "刻度");
                Environment.ExitCode = 1;
            }
        }
    }

    Tray()
    {
        using (var stream = Assembly.GetExecutingAssembly().GetManifestResourceStream("Tray.xaml"))
            panel = (Window)XamlReader.Load(stream);
        panel.SizeChanged += (s,e) => Position();
        panel.Deactivated += (s,e) => {
            if (!quitting && !menu.IsOpen) { hiddenAt = DateTime.UtcNow; panel.Hide(); }
        };
        panel.PreviewKeyDown += (s,e) => { if (e.Key == Key.Escape) panel.Hide(); };
        panel.Closing += (s,e) => {
            if (!quitting) { e.Cancel = true; panel.Dispatcher.BeginInvoke(new Action(panel.Hide)); }
        };
        Button("RefreshButton").IsEnabled = false;
        Button("RefreshButton").Click += (s,e) => Refresh(true);
        Button("UpdateButton").Click += (s,e) => InstallUpdate();
        Button("QuotaButton").Click += (s,e) => Open(Home + ((Button)s).Tag);
        Button("FiveButton").Click += (s,e) => Open(Home + "#quota5");
        Button("WorkButton").Click += (s,e) => Open(Home + "#work");
        Button("DashboardButton").Click += (s,e) => Open(Home + "#week");
        Button("ResetButton").Click += (s,e) => Open("https://codex-resets.com/");
        Button("MoreButton").Click += (s,e) => {
            menu.PlacementTarget = Button("MoreButton");
            menu.Placement = PlacementMode.Bottom;
            menu.IsOpen = true;
        };
        AddItem("打开看板", () => Open(Home + "#week"));
        AddItem("按时段查看", () => Open(Home + "#inspect"));
        AddItem("重新扫描", () => Refresh(true));
        AddItem("支持作者", () => Open("https://github.com/FlowRUI/kedu"));
        menu.Items.Add(new Separator());
        AddItem("退出刻度", () => Quit(0));
        icon.Icon = new System.Drawing.Icon(Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "kedu.ico"));
        icon.Text = "刻度 · 正在读取本机记录";
        icon.MouseClick += (s,e) => {
            if (e.Button == Forms.MouseButtons.Right) {
                panel.Hide();
                menu.PlacementTarget = null;
                menu.Placement = PlacementMode.MousePoint;
                menu.IsOpen = true;
            } else if (e.Button == Forms.MouseButtons.Left) {
                // The taskbar can deactivate the panel just before delivering the same click.
                if (panel.IsVisible) panel.Hide();
                else if ((DateTime.UtcNow - hiddenAt).TotalMilliseconds > 200) Show();
            }
        };
        timer.Tick += (s,e) => Refresh(true);
        client.DefaultRequestHeaders.Add("X-Kedu", "local");
    }

    Button Button(string name) { return (Button)panel.FindName(name); }
    TextBlock Text(string name) { return (TextBlock)panel.FindName(name); }
    void AddItem(string label, Action action)
    {
        var item = new MenuItem { Header = label };
        item.Click += (s,e) => action();
        menu.Items.Add(item);
    }

    async void Start(string[] args)
    {
        var dir = AppDomain.CurrentDomain.BaseDirectory;
        var start = new ProcessStartInfo {
            FileName = args.Length > 0 && File.Exists(args[0]) ? args[0] : "node.exe",
            WorkingDirectory = dir, Arguments = "server.cjs --no-open",
            UseShellExecute = false, CreateNoWindow = true, RedirectStandardInput = true, RedirectStandardOutput = true
        };
        start.EnvironmentVariables["KEDU_INSTALLED"] = "1";
        start.EnvironmentVariables["KEDU_MENU"] = "1";
        server.StartInfo = start;
        server.EnableRaisingEvents = true;
        server.Exited += (s,e) => panel.Dispatcher.BeginInvoke(new Action(() => {
            if (quitting) return;
            if (server.ExitCode != 0) MessageBox.Show("刻度服务启动失败或已中断。请检查端口 18431 和 Node.js 版本。", "刻度");
            Quit(server.ExitCode);
        }));
        try { server.Start(); }
        catch (System.ComponentModel.Win32Exception) {
            MessageBox.Show("找不到 Node.js，请安装 Node.js 20 或更新版本后重新安装刻度。", "刻度");
            Quit(1);
            return;
        }
        icon.Visible = true;
        Show();
        if (await server.StandardOutput.ReadLineAsync() == null || quitting) return;
        ready = true;
        Refresh(false);
        timer.Start();
    }

    void Quit(int code)
    {
        quitting = true;
        Application.Current.Shutdown(code);
    }

    void Dispose()
    {
        timer.Stop();
        icon.Visible = false;
        icon.Icon.Dispose();
        icon.Dispose();
        client.Dispose();
        if (ready && !server.HasExited) server.StandardInput.Close();
        server.Dispose();
    }

    void Show()
    {
        area = Forms.Screen.FromPoint(Forms.Cursor.Position).WorkingArea;
        panel.Show();
        Position();
        panel.Activate();
        Refresh(false);
    }

    void Position()
    {
        var source = PresentationSource.FromVisual(panel);
        if (source == null) return;
        var scale = source.CompositionTarget.TransformFromDevice;
        var corner = scale.Transform(new Point(area.Right, area.Bottom));
        panel.Left = Math.Max(area.Left * scale.M11, corner.X - panel.ActualWidth);
        panel.Top = Math.Max(area.Top * scale.M22, corner.Y - panel.ActualHeight);
    }

    void Open(string url)
    {
        panel.Hide();
        try { Process.Start(new ProcessStartInfo(url) { UseShellExecute = true }); }
        catch (System.ComponentModel.Win32Exception) { MessageBox.Show("请在浏览器中打开 " + url, "刻度"); }
    }

    async void InstallUpdate()
    {
        var button = Button("UpdateButton");
        if (!button.IsEnabled || button.Tag == null) return;
        button.IsEnabled = false;
        Text("UpdateLabel").Text = "发现新版本 " + button.Tag;
        Text("UpdateAction").Text = "正在更新…";
        try {
            using (var worker = Process.Start(new ProcessStartInfo {
                FileName = server.StartInfo.FileName, WorkingDirectory = server.StartInfo.WorkingDirectory,
                Arguments = "update.cjs " + button.Tag, UseShellExecute = false, CreateNoWindow = true
            })) {
                await Task.Run(() => worker.WaitForExit());
                if (worker.ExitCode == 0) return;
            }
        } catch (System.ComponentModel.Win32Exception) {}
        Text("UpdateLabel").Text = "更新失败";
        Text("UpdateAction").Text = "重试 ›";
        button.IsEnabled = true;
    }

    async void Refresh(bool force)
    {
        if (!ready || busy || quitting) return;
        busy = true;
        Button("RefreshButton").IsEnabled = false;
        Text("HeaderStatus").Text = "更新中";
        try {
            using (var req = new HttpRequestMessage(force ? HttpMethod.Post : HttpMethod.Get, Home + "api/menu"))
            using (var res = await client.SendAsync(req)) {
                res.EnsureSuccessStatusCode();
                var json = await res.Content.ReadAsStringAsync();
                var data = new JavaScriptSerializer().Deserialize<Snapshot>(json);
                if (!quitting) Render(data);
            }
        } catch (Exception) {
            if (quitting) return;
            Text("HeaderStatus").Text = "更新失败";
            Text("LoadingText").Text = "暂时无法获取统计，请点刷新重试。";
            icon.Text = "刻度 · 刷新失败";
        } finally {
            Button("RefreshButton").IsEnabled = true;
            busy = false;
        }
    }

    static string Num(double? n) { return n.HasValue ? n.Value.ToString("#,0.##", CultureInfo.InvariantCulture) : "—"; }
    static string Percent(double? n) { return n.HasValue ? Num(n) + "%" : "—"; }
    static string Clock(long ms, bool date = true) {
        return DateTimeOffset.FromUnixTimeMilliseconds(ms).LocalDateTime.ToString(date ? "M月d日 HH:mm" : "HH:mm");
    }

    void Render(Snapshot s)
    {
        bool hourly = s.minutes == 300;
        string label = hourly ? "五小时额度" : "周额度剩余";
        string stamp = s.observed.HasValue ? Clock(s.observed.Value) + " 快照" : "";
        string tip = "刻度";
        if (s.minutes != 0) tip += " · " + label + " " + Percent(s.remaining);
        if (s.five != null) tip += " · 五小时额度 " + Percent(s.five.remaining);
        tip += " · 今日工作强度 " + Num(s.score) + (s.score.HasValue ? " 分" : "");
        if (s.minutes != 0 && stamp != "" && s.five == null) tip += " · " + stamp;
        icon.Text = tip.Length > 63 ? tip.Substring(0,63) : tip;
        Text("HeaderStatus").Text = Clock(s.until,false) + " 更新";
        var quota = Button("QuotaButton");
        quota.Visibility = s.minutes == 0 ? Visibility.Collapsed : Visibility.Visible;
        quota.Tag = hourly ? "#quota5" : "#quota";
        quota.ToolTip = stamp == "" ? "查看额度明细" : stamp + " · 点击查看额度走势";
        Text("QuotaLabel").Text = label;
        Text("QuotaValue").Text = Num(s.remaining);
        Text("QuotaUnit").Text = s.remaining.HasValue ? "%" : "";
        Text("Countdown").Text = s.countdown;
        Text("BudgetLabel").Text = hourly ? "时均预算" : "日均预算";
        ((FrameworkElement)panel.FindName("BudgetMetric")).ToolTip = hourly
            ? "剩余五小时额度按剩余时间均分，不足一小时按一小时计。仅供参考。"
            : "剩余周额度按剩余时间均分，不足一天按一天计。仅供参考。";
        Text("Budget").Text = Percent(s.budget);
        var five = Button("FiveButton");
        five.Visibility = s.five == null ? Visibility.Collapsed : Visibility.Visible;
        if (s.five != null) {
            Text("FiveValue").Text = Percent(s.five.remaining);
            Text("FiveCountdown").Text = s.five.reset > s.until ? "距重置 " + s.five.countdown
                : s.five.reset.HasValue ? "已过重置时间" : "暂无重置时间";
            five.ToolTip = (s.five.reset.HasValue ? Clock(s.five.reset.Value) + " 重置" : "暂无重置时间")
                + " · 时均预算 " + Percent(s.five.budget);
        }
        Text("Sessions").Text = Num(s.sessions);
        Text("Sessions").ToolTip = "本机主会话和子代理合计，" + Num(s.count) + " 次请求";
        Text("UsageSummary").Visibility = s.minutes == 0 ? Visibility.Visible : Visibility.Collapsed;
        Text("UsageSummary").Text = "今日 " + Num(s.sessions) + " 个会话 · " + Num(s.count) + " 次请求";
        Text("ScoreValue").Text = Num(s.score);
        Text("ScoreUnit").Text = s.score.HasValue ? "分" : "";
        Button("WorkButton").ToolTip = s.score.HasValue ? "查看工作强度和六维评分依据" : "工作强度需要 Python 3.9 或更新版本";
        Text("MainCount").Text = Num(s.main);
        Text("SubCount").Text = Num(s.sub);
        Text("DoneCount").Text = Num(s.done);
        ((FrameworkElement)panel.FindName("PartialWarning")).Visibility = s.partial ? Visibility.Visible : Visibility.Collapsed;
        var reset = Button("ResetButton");
        string normal = !s.reset.HasValue ? "暂无重置时间" : s.reset > s.until ? Clock(s.reset.Value) + " 重置" : "已过重置时间";
        reset.IsEnabled = s.tiboDeadline > s.until && (!s.reset.HasValue || s.tiboDeadline < s.reset);
        reset.Content = reset.IsEnabled ? "Tibo 预告 · " + Clock(s.tiboDeadline.Value) + " 前" : normal;
        reset.ToolTip = reset.IsEnabled ? "Codex Resets 整理，额外重置仅供参考。常规时间：" + normal : normal;
        var update = Button("UpdateButton");
        if (update.IsEnabled && !Equals(update.Tag, s.update)) {
            update.Tag = Regex.IsMatch(s.update ?? "", @"\Av[0-9]+\.[0-9]+\.[0-9]+\z") ? s.update : null;
            update.Visibility = update.Tag == null ? Visibility.Collapsed : Visibility.Visible;
            Text("UpdateLabel").Text = "发现新版本 " + update.Tag;
            Text("UpdateAction").Text = "立即更新 ›";
        }
        Trend(s);
        Scores(s.scores);
        ((FrameworkElement)panel.FindName("LoadingPanel")).Visibility = Visibility.Collapsed;
        ((FrameworkElement)panel.FindName("ContentPanel")).Visibility = Visibility.Visible;
    }

    void Trend(Snapshot s)
    {
        var canvas = (Canvas)panel.FindName("TrendCanvas");
        canvas.Children.Clear();
        string period = s.minutes == 300 ? "本轮" : "今日";
        double[][] points = s.trend;
        if (points.Length < 2 || !s.drop.HasValue) {
            Text("TrendLabel").Text = s.remaining.HasValue ? period + "暂无可比记录" : "等待额度快照";
            return;
        }
        Text("TrendLabel").Text = period + (s.drop == 0 ? "首尾持平" : "下降 " + Num(s.drop) + " 个百分点");
        double hi = points.Max(p => p[1]), range = hi - points.Min(p => p[1]);
        double span = Math.Max(1, points.Last()[0] - points[0][0]);
        Point prev = new Point();
        for (int i = 0; i < points.Length; i++) {
            double x = 3 + (canvas.Width - 9) * (points[i][0] - points[0][0]) / span;
            double y = range > 0 ? 4 + (canvas.Height - 14) * (hi - points[i][1]) / range : canvas.Height / 2;
            if (i > 0) {
                var line = new Line { X1 = prev.X, Y1 = prev.Y, X2 = x, Y2 = y, Stroke = blue,
                    StrokeThickness = 2.2, StrokeStartLineCap = PenLineCap.Round, StrokeEndLineCap = PenLineCap.Round };
                if (points[i][0] - points[i-1][0] > 3600000) {
                    line.StrokeThickness = 1.5;
                    line.StrokeDashArray = new DoubleCollection { 2, 2 };
                    line.Opacity = .55;
                    line.ToolTip = "超过一小时没有快照";
                }
                canvas.Children.Add(line);
            }
            prev = new Point(x,y);
        }
        foreach (int r in new[] {6,3}) {
            var dot = new Ellipse { Width = 2*r, Height = 2*r, Fill = blue, Opacity = r == 6 ? .16 : 1 };
            Canvas.SetLeft(dot, prev.X - r);
            Canvas.SetTop(dot, prev.Y - r);
            canvas.Children.Add(dot);
        }
    }

    void Scores(double?[] scores)
    {
        var canvas = (Canvas)panel.FindName("ScoreCanvas");
        canvas.Children.Clear();
        double width = (canvas.Width - 42) / 7;
        for (int i = 0; i < scores.Length; i++) {
            var score = scores[i];
            var bar = new Rectangle { Width = width, Height = Math.Max(2,(score ?? 0) * .45),
                RadiusX = 4, RadiusY = 4, Fill = score.HasValue ? pink : Brushes.Gray,
                Opacity = i == 6 && score.HasValue ? 1 : .32,
                ToolTip = (i == 6 ? "今天" : (6-i) + " 天前") + " · " + (score.HasValue ? Num(score) + " 分" : "暂无记录") };
            Canvas.SetLeft(bar, i * (width + 7));
            Canvas.SetBottom(bar, 0);
            canvas.Children.Add(bar);
        }
    }
}
