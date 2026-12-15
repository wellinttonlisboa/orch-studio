// Native startup splash for the macOS shell (matches the web splash ring layout from PR #120).
import Cocoa

private enum SplashMetrics {
    static let ringSize: CGFloat = 152
    static let markSize: CGFloat = 96
    static let ringStroke: CGFloat = 3
    static let stepCount = 5
    /// Active step while orch serve is starting (same index as ui.splash.steps server step).
    static let startupStepIndex = 1
}

private final class SplashRingView: NSView {
    var percent: CGFloat = 40 {
        didSet { needsDisplay = true }
    }

    override var isFlipped: Bool { true }

    override func draw(_ dirtyRect: NSRect) {
        let center = CGPoint(x: bounds.midX, y: bounds.midY)
        let radius = SplashMetrics.ringSize / 2 - SplashMetrics.ringStroke / 2
        let track = NSColor(red: 46 / 255, green: 56 / 255, blue: 96 / 255, alpha: 1)
        track.setStroke()
        let trackPath = NSBezierPath()
        trackPath.lineWidth = SplashMetrics.ringStroke
        trackPath.appendArc(withCenter: center, radius: radius, startAngle: 0, endAngle: 360)
        trackPath.stroke()

        guard percent > 0 else { return }
        let start: CGFloat = -90
        let sweep = 360 * (percent / 100)
        let fill = NSBezierPath()
        fill.lineWidth = SplashMetrics.ringStroke
        fill.lineCapStyle = .round
        fill.appendArc(withCenter: center, radius: radius, startAngle: start, endAngle: start + sweep)
        let violet = NSColor(red: 139 / 255, green: 123 / 255, blue: 255 / 255, alpha: 1)
        violet.setStroke()
        fill.stroke()
    }
}

private final class SplashDotView: NSView {
    enum State { case todo, active, done }
    var state: State = .todo {
        didSet { needsLayout = true; needsDisplay = true }
    }

    override var isFlipped: Bool { true }

    override init(frame frameRect: NSRect) {
        super.init(frame: frameRect)
        wantsLayer = true
    }

    @available(*, unavailable)
    required init?(coder: NSCoder) { nil }

    override func layout() {
        super.layout()
        layer?.cornerRadius = bounds.height / 2
    }

    override func updateLayer() {
        let violet = NSColor(red: 139 / 255, green: 123 / 255, blue: 255 / 255, alpha: 1)
        let violet2 = NSColor(red: 91 / 255, green: 108 / 255, blue: 255 / 255, alpha: 1)
        let raised = NSColor(red: 22 / 255, green: 28 / 255, blue: 48 / 255, alpha: 1)
        switch state {
        case .todo:
            layer?.backgroundColor = raised.cgColor
        case .done:
            layer?.backgroundColor = violet.cgColor
        case .active:
            let gradient = CAGradientLayer()
            gradient.frame = bounds
            gradient.colors = [violet.cgColor, violet2.cgColor]
            gradient.startPoint = CGPoint(x: 0, y: 0.5)
            gradient.endPoint = CGPoint(x: 1, y: 0.5)
            gradient.cornerRadius = bounds.height / 2
            layer?.sublayers?.removeAll()
            layer?.addSublayer(gradient)
            return
        }
        layer?.sublayers?.removeAll()
    }

    override func makeBackingLayer() -> CALayer {
        let layer = CALayer()
        layer.masksToBounds = true
        return layer
    }

    override var intrinsicContentSize: NSSize {
        switch state {
        case .active: return NSSize(width: 18, height: 6)
        default: return NSSize(width: 6, height: 6)
        }
    }
}

final class StartupSplashView: NSView {
    private let ringView = SplashRingView(frame: .zero)
    private let markView = NSImageView()
    private let logoView = NSImageView()
    private let statusLabel = NSTextField(labelWithString: "")
    private let dotsStack = NSStackView()
    private var dotViews: [SplashDotView] = []
    private let versionLabel = NSTextField(labelWithString: "")

    override var isFlipped: Bool { true }

    override init(frame frameRect: NSRect) {
        super.init(frame: frameRect)
        wantsLayer = true
        layer?.backgroundColor = NSColor(red: 7 / 255, green: 10 / 255, blue: 22 / 255, alpha: 1).cgColor

        ringView.translatesAutoresizingMaskIntoConstraints = false
        addSubview(ringView)
        markView.translatesAutoresizingMaskIntoConstraints = false
        markView.imageScaling = .scaleProportionallyUpOrDown
        if let icon = NSApp.applicationIconImage {
            markView.image = icon
        }
        ringView.addSubview(markView)

        logoView.translatesAutoresizingMaskIntoConstraints = false
        logoView.imageScaling = .scaleProportionallyUpOrDown
        if let url = Bundle.main.url(forResource: "orch-logo", withExtension: "png"),
           let img = NSImage(contentsOf: url) {
            logoView.image = img
        }

        statusLabel.translatesAutoresizingMaskIntoConstraints = false
        statusLabel.font = NSFont.systemFont(ofSize: 13)
        statusLabel.textColor = NSColor(red: 197 / 255, green: 203 / 255, blue: 224 / 255, alpha: 1)
        statusLabel.alignment = .center
        statusLabel.lineBreakMode = .byWordWrapping
        statusLabel.maximumNumberOfLines = 2

        dotsStack.translatesAutoresizingMaskIntoConstraints = false
        dotsStack.orientation = .horizontal
        dotsStack.spacing = 6
        for i in 0..<SplashMetrics.stepCount {
            let dot = SplashDotView()
            dot.state = i < SplashMetrics.startupStepIndex ? .done
                : i == SplashMetrics.startupStepIndex ? .active : .todo
            dotViews.append(dot)
            dotsStack.addArrangedSubview(dot)
        }

        versionLabel.translatesAutoresizingMaskIntoConstraints = false
        versionLabel.font = NSFont.monospacedSystemFont(ofSize: 11, weight: .regular)
        versionLabel.textColor = NSColor(red: 122 / 255, green: 130 / 255, blue: 158 / 255, alpha: 1)
        versionLabel.alignment = .center
        if let ver = Bundle.main.infoDictionary?["CFBundleShortVersionString"] as? String {
            versionLabel.stringValue = "orch \(ver)"
        }

        let center = NSStackView()
        center.translatesAutoresizingMaskIntoConstraints = false
        center.orientation = .vertical
        center.alignment = .centerX
        center.spacing = 22

        let brand = NSStackView()
        brand.orientation = .vertical
        brand.alignment = .centerX
        brand.spacing = 18
        brand.addArrangedSubview(ringView)
        brand.addArrangedSubview(logoView)

        let progress = NSStackView()
        progress.orientation = .vertical
        progress.alignment = .centerX
        progress.spacing = 10
        progress.addArrangedSubview(statusLabel)
        progress.addArrangedSubview(dotsStack)

        center.addArrangedSubview(brand)
        center.addArrangedSubview(progress)
        addSubview(center)
        addSubview(versionLabel)

        let stepTitle = DesktopI18n.t("ui.splash.step.connect.orch.serve")
        statusLabel.stringValue = stepTitle.hasSuffix("…") ? stepTitle : "\(stepTitle)…"
        ringView.percent = CGFloat((SplashMetrics.startupStepIndex + 1) * 100 / SplashMetrics.stepCount)

        NSLayoutConstraint.activate([
            ringView.widthAnchor.constraint(equalToConstant: SplashMetrics.ringSize),
            ringView.heightAnchor.constraint(equalToConstant: SplashMetrics.ringSize),
            markView.centerXAnchor.constraint(equalTo: ringView.centerXAnchor),
            markView.centerYAnchor.constraint(equalTo: ringView.centerYAnchor),
            markView.widthAnchor.constraint(equalToConstant: SplashMetrics.markSize),
            markView.heightAnchor.constraint(equalToConstant: SplashMetrics.markSize),
            logoView.widthAnchor.constraint(equalToConstant: 248),
            logoView.heightAnchor.constraint(equalToConstant: 55),
            center.centerXAnchor.constraint(equalTo: centerXAnchor),
            center.centerYAnchor.constraint(equalTo: centerYAnchor),
            center.widthAnchor.constraint(lessThanOrEqualTo: widthAnchor, multiplier: 0.88),
            versionLabel.centerXAnchor.constraint(equalTo: centerXAnchor),
            versionLabel.bottomAnchor.constraint(equalTo: bottomAnchor, constant: -24),
        ])
    }

    @available(*, unavailable)
    required init?(coder: NSCoder) { nil }
}