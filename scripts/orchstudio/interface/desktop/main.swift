// Orch Studio for macOS: a native window around `orch serve`. It starts the server (the command is in launch.json,
// written by `orch app install`), reads the link it prints and shows the studio in a WKWebView. Quitting the app
// stops the server. Built on the developer's Mac by `orch app install` with swiftc (Xcode Command Line Tools).
import Cocoa
import WebKit

struct Launch: Decodable {
    let command: [String]
    let env: [String: String]?
}

final class DesktopHandoffHandler: NSObject, WKScriptMessageHandler {
    weak var delegate: AppDelegate?

    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        guard message.name == "orchDesktop",
              let body = message.body as? [String: Any],
              let type = body["type"] as? String else { return }
        DispatchQueue.main.async { [weak self] in
            switch type {
            case "splash-visible":
                self?.delegate?.hideStartupSplash(animated: true)
            case "splash-progress":
                if let step = body["stepIndex"] as? Int {
                    self?.delegate?.updateStartupSplashStep(step)
                }
            case "app-ready", "web-ui-shown":
                self?.delegate?.hideStartupSplash(animated: false)
            default:
                break
            }
        }
    }
}

final class AppDelegate: NSObject, NSApplicationDelegate, WKNavigationDelegate, WKUIDelegate {
    private var window: NSWindow!
    private var web: WKWebView!
    private var startupSplash: StartupSplashView!
    private let handoffHandler = DesktopHandoffHandler()
    private var server: Process?
    private var studio: URL?
    private var wanted: String?   // a view asked by orchstudio://open?path=... before the server answered
    private var pending = ""
    private var log = ""
    private var quitting = false
    private var activity: NSObjectProtocol?   // keeps macOS from napping the app while agents run in the background
    private var connectionRetryURL: URL?
    private var connectionRetryDeadline: Date?

    func applicationDidFinishLaunching(_ notification: Notification) {
        buildMenu()
        handoffHandler.delegate = self
        let config = WKWebViewConfiguration()
        config.websiteDataStore = .default()
        let content = config.userContentController
        content.addUserScript(WKUserScript(
            source: "window.__ORCH_DESKTOP__=true;window.__ORCH_DESKTOP_BOOT__=false;",
            injectionTime: .atDocumentStart,
            forMainFrameOnly: true))
        content.add(handoffHandler, name: "orchDesktop")
        web = WKWebView(frame: .zero, configuration: config)
        web.navigationDelegate = self
        web.uiDelegate = self
        web.allowsMagnification = true
        web.allowsBackForwardNavigationGestures = true
        web.setValue(false, forKey: "drawsBackground")

        window = NSWindow(contentRect: NSRect(x: 0, y: 0, width: 1440, height: 900),
                          styleMask: [.titled, .closable, .miniaturizable, .resizable],
                          backing: .buffered, defer: false)
        window.title = "Orch Studio"
        window.titlebarAppearsTransparent = true
        window.appearance = NSAppearance(named: .darkAqua)
        window.backgroundColor = NSColor(red: 7.0 / 255.0, green: 10.0 / 255.0, blue: 22.0 / 255.0, alpha: 1)
        window.minSize = NSSize(width: 1024, height: 600)
        startupSplash = StartupSplashView(frame: .zero)
        let container = NSView(frame: window.contentLayoutRect)
        web.frame = container.bounds
        web.autoresizingMask = [.width, .height]
        startupSplash.frame = container.bounds
        startupSplash.autoresizingMask = [.width, .height]
        container.addSubview(web)
        container.addSubview(startupSplash)
        window.contentView = container
        window.center()
        window.setFrameAutosaveName("OrchStudioMainWindow")
        window.makeKeyAndOrderFront(nil)
        NSApp.activate(ignoringOtherApps: true)
        activity = ProcessInfo.processInfo.beginActivity(options: [.userInitiatedAllowingIdleSystemSleep],
                                                         reason: "Orch Studio runs agents in the background")
        showStartupSplash()
        start()
    }

    func showStartupSplash() {
        startupSplash.applyStep(0)
        startupSplash.alphaValue = 1
        startupSplash.isHidden = false
    }

    func updateStartupSplashStep(_ index: Int) {
        guard !startupSplash.isHidden else { return }
        startupSplash.applyStep(index)
    }

    private func setDesktopBootFlag(_ boot: Bool) {
        let js = "window.__ORCH_DESKTOP_BOOT__=\(boot ? "true" : "false");"
        web.evaluateJavaScript(js, completionHandler: nil)
    }

    func hideStartupSplash(animated: Bool) {
        guard !startupSplash.isHidden else { return }
        let finish = { [weak self] in
            self?.startupSplash.isHidden = true
            self?.startupSplash.alphaValue = 1
            self?.setDesktopBootFlag(false)
        }
        guard animated else {
            finish()
            return
        }
        NSAnimationContext.runAnimationGroup({ ctx in
            ctx.duration = 0.15
            startupSplash.animator().alphaValue = 0
        }, completionHandler: finish)
    }

    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool { true }

    // orchstudio://open?path=/p/<project>/c/<card>: the orch-studio mod (Open in Studio) asks for a view.
    func application(_ application: NSApplication, open urls: [URL]) {
        guard let url = urls.last, url.scheme == "orchstudio",
              let path = URLComponents(url: url, resolvingAgainstBaseURL: false)?
                .queryItems?.first(where: { $0.name == "path" })?.value,
              path.hasPrefix("/"), !path.hasPrefix("//") else { return }
        wanted = path
        if window != nil { window.makeKeyAndOrderFront(nil) }
        NSApp.activate(ignoringOtherApps: true)
        if let base = studio { show(path, on: base) }
    }

    private func show(_ path: String, on base: URL, desktopBoot: Bool = false) {
        guard var parts = URLComponents(url: base, resolvingAgainstBaseURL: false) else { return }
        let split = path.split(separator: "?", maxSplits: 1).map(String.init)
        parts.path = split[0]
        parts.percentEncodedQuery = split.count > 1 ? split[1] : nil
        if let target = parts.url {
            wanted = nil
            loadStudioPage(target, desktopBoot: desktopBoot)
        }
    }

    private func loadStudioPage(_ url: URL, desktopBoot: Bool = false) {
        connectionRetryURL = url
        connectionRetryDeadline = Date().addingTimeInterval(20)
        guard var parts = URLComponents(url: url, resolvingAgainstBaseURL: false) else {
            web.load(URLRequest(url: url))
            return
        }
        if desktopBoot {
            var items = parts.queryItems ?? []
            items.removeAll { $0.name == "orch_desktop_boot" }
            items.append(URLQueryItem(name: "orch_desktop_boot", value: "1"))
            parts.queryItems = items
        }
        web.load(URLRequest(url: parts.url ?? url))
    }

    func applicationShouldHandleReopen(_ sender: NSApplication, hasVisibleWindows flag: Bool) -> Bool {
        window.makeKeyAndOrderFront(nil)
        return true
    }

    func applicationWillTerminate(_ notification: Notification) {
        quitting = true
        stop()
    }

    // MARK: the server

    private func start() {
        studio = nil
        pending = ""
        log = ""
        connectionRetryURL = nil
        connectionRetryDeadline = nil
        showStartupSplash()
        guard let path = Bundle.main.path(forResource: "launch", ofType: "json"),
              let data = FileManager.default.contents(atPath: path),
              let launch = try? JSONDecoder().decode(Launch.self, from: data),
              let executable = launch.command.first else {
            return fail(DesktopI18n.t("desktop.error.missing.launch"))
        }
        let process = Process()
        process.executableURL = URL(fileURLWithPath: executable)
        process.arguments = Array(launch.command.dropFirst())
        process.currentDirectoryURL = FileManager.default.homeDirectoryForCurrentUser
        var env = ProcessInfo.processInfo.environment
        for (key, value) in launch.env ?? [:] { env[key] = value }
        env["ORCH_DESKTOP"] = "1"
        env["PYTHONUNBUFFERED"] = "1"
        process.environment = env
        let pipe = Pipe()
        process.standardOutput = pipe
        process.standardError = pipe
        pipe.fileHandleForReading.readabilityHandler = { [weak self] handle in
            let data = handle.availableData
            if data.isEmpty { handle.readabilityHandler = nil; return }
            let text = String(decoding: data, as: UTF8.self)
            DispatchQueue.main.async { self?.received(text) }
        }
        process.terminationHandler = { [weak self] ended in
            DispatchQueue.main.async { self?.ended(ended) }
        }
        do {
            try process.run()
            server = process
        } catch {
            fail(DesktopI18n.t("desktop.error.cannot.start", ["error": error.localizedDescription]))
        }
    }

    private func received(_ text: String) {
        log = String((log + text).suffix(6000))
        pending += text
        while let newline = pending.firstIndex(of: "\n") {
            let line = String(pending[..<newline]).trimmingCharacters(in: .whitespacesAndNewlines)
            pending = String(pending[pending.index(after: newline)...])
            if !startupSplash.isHidden, line.hasPrefix("splash-step: "),
               let index = Int(line.dropFirst("splash-step: ".count).trimmingCharacters(in: .whitespaces)) {
                updateStartupSplashStep(index)
                continue
            }
            if studio == nil, line.hasPrefix("open: "), let url = URL(string: String(line.dropFirst(6))) {
                studio = url
                let boot = !startupSplash.isHidden
                if let path = wanted { show(path, on: url, desktopBoot: boot) } else { loadStudioPage(url, desktopBoot: boot) }
            }
        }
    }

    private func ended(_ process: Process) {
        guard process === server else { return }   // a server stopped on purpose is no longer `server`
        server = nil
        if quitting { return }
        fail(DesktopI18n.t("desktop.error.server.stopped", ["code": String(process.terminationStatus)]), detail: log)
    }

    private func stop() {
        guard let process = server else { return }
        server = nil
        (process.standardOutput as? Pipe)?.fileHandleForReading.readabilityHandler = nil
        guard process.isRunning else { return }
        process.interrupt()
        let deadline = Date().addingTimeInterval(2)
        while process.isRunning && Date() < deadline { usleep(50_000) }
        if process.isRunning { process.terminate() }
    }

    private func restart() {
        stop()
        start()
    }

    private func fail(_ message: String, detail: String = "") {
        hideStartupSplash(animated: false)
        let pre = detail.isEmpty ? "" : "<pre>\(escape(detail))</pre>"
        let tryAgain = escape(DesktopI18n.t("desktop.shell.try.again"))
        web.loadHTMLString(page(title: escape(message),
                                body: "<a class=\"btn\" href=\"orch-desktop://restart\">\(tryAgain)</a>\(pre)"), baseURL: nil)
    }

    private func escape(_ s: String) -> String {
        s.replacingOccurrences(of: "&", with: "&amp;").replacingOccurrences(of: "<", with: "&lt;")
            .replacingOccurrences(of: ">", with: "&gt;")
    }

    private func page(title: String, body: String) -> String {
        """
        <!doctype html><html><head><meta charset="utf-8"><style>
        html,body{margin:0;height:100%;background:#070a16;color:#e3e7f3;font:14px -apple-system,system-ui,sans-serif}
        main{height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:18px;padding:24px;box-sizing:border-box}
        h1{font-size:15px;font-weight:600;color:#f7f8fc;margin:0;text-align:center}
        .btn{color:#ffffff;background:linear-gradient(135deg,#6c57ff,#4e61ff);border-radius:10px;padding:9px 14px;text-decoration:none;font-weight:600;font-size:13px}
        pre{max-width:900px;max-height:45vh;overflow:auto;background:#0b1020;border:1px solid #2e3860;border-radius:10px;padding:12px;font:12px ui-monospace,Menlo,monospace;color:#c5cbe0;white-space:pre-wrap}
        </style></head><body><main><h1>\(title)</h1>\(body)</main></body></html>
        """
    }

    // MARK: navigation: the studio stays in the window, every other link opens in the browser

    private func isConnectionError(_ error: NSError) -> Bool {
        guard error.domain == NSURLErrorDomain else { return false }
        switch error.code {
        case NSURLErrorCannotConnectToHost, NSURLErrorNetworkConnectionLost, NSURLErrorTimedOut:
            return true
        default:
            return false
        }
    }

    private func handleLoadFailure(_ error: NSError) {
        if error.domain == NSURLErrorDomain && error.code == NSURLErrorCancelled { return }
        guard studio != nil else { return }
        if isConnectionError(error), let url = connectionRetryURL, let deadline = connectionRetryDeadline,
           Date() < deadline {
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.5) { [weak self] in
                guard let self = self, self.studio != nil else { return }
                self.web.load(URLRequest(url: url))
            }
            return
        }
        let message = isConnectionError(error)
            ? DesktopI18n.t("desktop.error.connection.timeout")
            : DesktopI18n.t("desktop.error.load.failed", ["error": error.localizedDescription])
        fail(message, detail: log)
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        connectionRetryURL = nil
        connectionRetryDeadline = nil
    }

    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!,
                 withError error: Error) {
        handleLoadFailure(error as NSError)
    }

    func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
        handleLoadFailure(error as NSError)
    }

    private func isStudio(_ url: URL) -> Bool {
        guard let studio = studio else { return false }
        return url.host == studio.host && url.port == studio.port
    }

    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction,
                 decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        guard let url = action.request.url else { return decisionHandler(.allow) }
        if url.scheme == "orch-desktop" {
            decisionHandler(.cancel)
            if url.host == "restart" { restart() }
            return
        }
        if ["about", "data", "blob"].contains(url.scheme ?? "") || isStudio(url) { return decisionHandler(.allow) }
        NSWorkspace.shared.open(url)
        decisionHandler(.cancel)
    }

    func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration,
                 for action: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
        if let url = action.request.url {
            if isStudio(url) { webView.load(URLRequest(url: url)) } else { NSWorkspace.shared.open(url) }
        }
        return nil
    }

    func webView(_ webView: WKWebView, runJavaScriptAlertPanelWithMessage message: String,
                 initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping () -> Void) {
        let alert = NSAlert()
        alert.messageText = message
        alert.addButton(withTitle: DesktopI18n.t("desktop.dialog.ok"))
        alert.beginSheetModal(for: window) { _ in completionHandler() }
    }

    func webView(_ webView: WKWebView, runJavaScriptConfirmPanelWithMessage message: String,
                 initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping (Bool) -> Void) {
        let alert = NSAlert()
        alert.messageText = message
        alert.addButton(withTitle: DesktopI18n.t("desktop.dialog.ok"))
        alert.addButton(withTitle: DesktopI18n.t("desktop.dialog.cancel"))
        alert.beginSheetModal(for: window) { response in completionHandler(response == .alertFirstButtonReturn) }
    }

    func webView(_ webView: WKWebView, runJavaScriptTextInputPanelWithPrompt prompt: String, defaultText: String?,
                 initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping (String?) -> Void) {
        let alert = NSAlert()
        alert.messageText = prompt
        let field = NSTextField(frame: NSRect(x: 0, y: 0, width: 320, height: 24))
        field.stringValue = defaultText ?? ""
        alert.accessoryView = field
        alert.addButton(withTitle: DesktopI18n.t("desktop.dialog.ok"))
        alert.addButton(withTitle: DesktopI18n.t("desktop.dialog.cancel"))
        alert.beginSheetModal(for: window) { response in
            completionHandler(response == .alertFirstButtonReturn ? field.stringValue : nil)
        }
    }

    func webView(_ webView: WKWebView, runOpenPanelWith parameters: WKOpenPanelParameters,
                 initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping ([URL]?) -> Void) {
        let panel = NSOpenPanel()
        panel.allowsMultipleSelection = parameters.allowsMultipleSelection
        panel.canChooseDirectories = parameters.allowsDirectories
        panel.canChooseFiles = true
        panel.beginSheetModal(for: window) { response in completionHandler(response == .OK ? panel.urls : nil) }
    }

    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        if let url = studio { webView.load(URLRequest(url: url)) }
    }

    // MARK: menu (the Edit menu is what makes copy and paste work inside the page)

    @objc private func reload(_ sender: Any?) {
        if studio == nil { restart() } else { web.reload() }
    }
    @objc private func zoomIn(_ sender: Any?) { web.magnification = min(web.magnification + 0.1, 2) }
    @objc private func zoomOut(_ sender: Any?) { web.magnification = max(web.magnification - 0.1, 0.6) }
    @objc private func zoomReset(_ sender: Any?) { web.magnification = 1 }
    @objc private func restartServer(_ sender: Any?) { restart() }

    private func buildMenu() {
        let main = NSMenu()

        let app = NSMenu()
        app.addItem(withTitle: DesktopI18n.t("desktop.menu.app.about"), action: #selector(NSApplication.orderFrontStandardAboutPanel(_:)), keyEquivalent: "")
        app.addItem(.separator())
        app.addItem(withTitle: DesktopI18n.t("desktop.menu.app.hide"), action: #selector(NSApplication.hide(_:)), keyEquivalent: "h")
        let others = app.addItem(withTitle: DesktopI18n.t("desktop.menu.app.hide.others"), action: #selector(NSApplication.hideOtherApplications(_:)), keyEquivalent: "h")
        others.keyEquivalentModifierMask = [.command, .option]
        app.addItem(withTitle: DesktopI18n.t("desktop.menu.app.show.all"), action: #selector(NSApplication.unhideAllApplications(_:)), keyEquivalent: "")
        app.addItem(.separator())
        app.addItem(withTitle: DesktopI18n.t("desktop.menu.app.quit"), action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")
        add(app, to: main)

        let edit = NSMenu(title: DesktopI18n.t("desktop.menu.edit"))
        edit.addItem(withTitle: DesktopI18n.t("desktop.menu.edit.undo"), action: Selector(("undo:")), keyEquivalent: "z")
        edit.addItem(withTitle: DesktopI18n.t("desktop.menu.edit.redo"), action: Selector(("redo:")), keyEquivalent: "Z")
        edit.addItem(.separator())
        edit.addItem(withTitle: DesktopI18n.t("desktop.menu.edit.cut"), action: #selector(NSText.cut(_:)), keyEquivalent: "x")
        edit.addItem(withTitle: DesktopI18n.t("desktop.menu.edit.copy"), action: #selector(NSText.copy(_:)), keyEquivalent: "c")
        edit.addItem(withTitle: DesktopI18n.t("desktop.menu.edit.paste"), action: #selector(NSText.paste(_:)), keyEquivalent: "v")
        edit.addItem(withTitle: DesktopI18n.t("desktop.menu.edit.select.all"), action: #selector(NSText.selectAll(_:)), keyEquivalent: "a")
        add(edit, to: main)

        let view = NSMenu(title: DesktopI18n.t("desktop.menu.view"))
        view.addItem(withTitle: DesktopI18n.t("desktop.menu.view.reload"), action: #selector(reload(_:)), keyEquivalent: "r").target = self
        view.addItem(withTitle: DesktopI18n.t("desktop.menu.view.restart.server"), action: #selector(restartServer(_:)), keyEquivalent: "R").target = self
        view.addItem(.separator())
        view.addItem(withTitle: DesktopI18n.t("desktop.menu.view.zoom.in"), action: #selector(zoomIn(_:)), keyEquivalent: "+").target = self
        view.addItem(withTitle: DesktopI18n.t("desktop.menu.view.zoom.out"), action: #selector(zoomOut(_:)), keyEquivalent: "-").target = self
        view.addItem(withTitle: DesktopI18n.t("desktop.menu.view.zoom.reset"), action: #selector(zoomReset(_:)), keyEquivalent: "0").target = self
        view.addItem(.separator())
        let full = view.addItem(withTitle: DesktopI18n.t("desktop.menu.view.fullscreen"), action: #selector(NSWindow.toggleFullScreen(_:)), keyEquivalent: "f")
        full.keyEquivalentModifierMask = [.command, .control]
        add(view, to: main)

        let windows = NSMenu(title: DesktopI18n.t("desktop.menu.window"))
        windows.addItem(withTitle: DesktopI18n.t("desktop.menu.window.minimize"), action: #selector(NSWindow.performMiniaturize(_:)), keyEquivalent: "m")
        windows.addItem(withTitle: DesktopI18n.t("desktop.menu.window.zoom"), action: #selector(NSWindow.performZoom(_:)), keyEquivalent: "")
        windows.addItem(withTitle: DesktopI18n.t("desktop.menu.window.close"), action: #selector(NSWindow.performClose(_:)), keyEquivalent: "w")
        add(windows, to: main)

        NSApp.mainMenu = main
        NSApp.windowsMenu = windows
    }

    private func add(_ menu: NSMenu, to main: NSMenu) {
        let item = NSMenuItem()
        item.submenu = menu
        main.addItem(item)
    }
}

let application = NSApplication.shared
let delegate = AppDelegate()
application.delegate = delegate
application.setActivationPolicy(.regular)
application.run()
