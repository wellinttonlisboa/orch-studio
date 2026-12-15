// English-key strings for the macOS shell (pt-BR / en / es), selected from the system language.
import Foundation

enum DesktopLang: String {
    case pt
    case en
    case es
}

enum DesktopI18n {
  private static let table: [String: [DesktopLang: String]] = [
    "desktop.shell.try.again": [
      .pt: "Tentar de novo",
      .en: "Try again",
      .es: "Intentar de nuevo",
    ],
    "ui.splash.step.connect.orch.serve": [
      .pt: "Conectando ao orch serve",
      .en: "Connecting to orch serve",
      .es: "Conectando a orch serve",
    ],
    "ui.splash.step.read.session.key": [
      .pt: "Lendo a chave da sessão",
      .en: "Reading the session key",
      .es: "Leyendo la clave de la sesión",
    ],
    "ui.loading.your.projects": [
      .pt: "Carregando seus projetos…",
      .en: "Loading your projects…",
      .es: "Cargando tus proyectos…",
    ],
    "ui.splash.step.read.profile": [
      .pt: "Lendo seu perfil",
      .en: "Reading your profile",
      .es: "Leyendo tu perfil",
    ],
    "ui.splash.step.check.doctor": [
      .pt: "Verificando o doctor",
      .en: "Checking Doctor",
      .es: "Verificando el doctor",
    ],
    "desktop.error.missing.launch": [
      .pt: "O app não achou o comando do orch. Reinstale com: orch app install",
      .en: "The app could not find the orch command. Reinstall with: orch app install",
      .es: "La app no encontró el comando de orch. Reinstale con: orch app install",
    ],
    "desktop.error.cannot.start": [
      .pt: "Não deu para iniciar o orch: {error}",
      .en: "Could not start orch: {error}",
      .es: "No se pudo iniciar orch: {error}",
    ],
    "desktop.error.server.stopped": [
      .pt: "O Orch Studio parou (código {code}).",
      .en: "Orch Studio stopped (exit code {code}).",
      .es: "Orch Studio se detuvo (código {code}).",
    ],
    "desktop.error.load.failed": [
      .pt: "Não foi possível abrir o Orch Studio: {error}",
      .en: "Could not open Orch Studio: {error}",
      .es: "No fue posible abrir Orch Studio: {error}",
    ],
    "desktop.error.connection.timeout": [
      .pt: "O servidor não respondeu a tempo. Verifique o log abaixo.",
      .en: "The server did not respond in time. Check the log below.",
      .es: "El servidor no respondió a tiempo. Revise el registro abajo.",
    ],
    "desktop.dialog.ok": [.pt: "OK", .en: "OK", .es: "OK"],
    "desktop.dialog.cancel": [.pt: "Cancelar", .en: "Cancel", .es: "Cancelar"],
    "desktop.menu.app.about": [
      .pt: "Sobre o Orch Studio",
      .en: "About Orch Studio",
      .es: "Acerca de Orch Studio",
    ],
    "desktop.menu.app.hide": [
      .pt: "Ocultar Orch Studio",
      .en: "Hide Orch Studio",
      .es: "Ocultar Orch Studio",
    ],
    "desktop.menu.app.hide.others": [
      .pt: "Ocultar os outros",
      .en: "Hide Others",
      .es: "Ocultar otros",
    ],
    "desktop.menu.app.show.all": [
      .pt: "Mostrar todos",
      .en: "Show All",
      .es: "Mostrar todo",
    ],
    "desktop.menu.app.quit": [
      .pt: "Encerrar Orch Studio",
      .en: "Quit Orch Studio",
      .es: "Salir de Orch Studio",
    ],
    "desktop.menu.edit": [.pt: "Editar", .en: "Edit", .es: "Editar"],
    "desktop.menu.edit.undo": [.pt: "Desfazer", .en: "Undo", .es: "Deshacer"],
    "desktop.menu.edit.redo": [.pt: "Refazer", .en: "Redo", .es: "Rehacer"],
    "desktop.menu.edit.cut": [.pt: "Recortar", .en: "Cut", .es: "Cortar"],
    "desktop.menu.edit.copy": [.pt: "Copiar", .en: "Copy", .es: "Copiar"],
    "desktop.menu.edit.paste": [.pt: "Colar", .en: "Paste", .es: "Pegar"],
    "desktop.menu.edit.select.all": [.pt: "Selecionar tudo", .en: "Select All", .es: "Seleccionar todo"],
    "desktop.menu.view": [.pt: "Visualizar", .en: "View", .es: "Ver"],
    "desktop.menu.view.reload": [.pt: "Recarregar", .en: "Reload", .es: "Recargar"],
    "desktop.menu.view.restart.server": [
      .pt: "Reiniciar o servidor",
      .en: "Restart server",
      .es: "Reiniciar el servidor",
    ],
    "desktop.menu.view.zoom.in": [.pt: "Aumentar", .en: "Zoom In", .es: "Acercar"],
    "desktop.menu.view.zoom.out": [.pt: "Diminuir", .en: "Zoom Out", .es: "Alejar"],
    "desktop.menu.view.zoom.reset": [.pt: "Tamanho real", .en: "Actual Size", .es: "Tamaño real"],
    "desktop.menu.view.fullscreen": [.pt: "Tela cheia", .en: "Enter Full Screen", .es: "Pantalla completa"],
    "desktop.menu.window": [.pt: "Janela", .en: "Window", .es: "Ventana"],
    "desktop.menu.window.minimize": [.pt: "Minimizar", .en: "Minimize", .es: "Minimizar"],
    "desktop.menu.window.zoom": [.pt: "Zoom", .en: "Zoom", .es: "Zoom"],
    "desktop.menu.window.close": [.pt: "Fechar", .en: "Close", .es: "Cerrar"],
  ]

  static var lang: DesktopLang {
    let raw = Locale.preferredLanguages.first?.lowercased() ?? "en"
    if raw.hasPrefix("pt") { return .pt }
    if raw.hasPrefix("es") { return .es }
    return .en
  }

  static func t(_ key: String, _ vars: [String: String] = [:]) -> String {
    let row = table[key] ?? [:]
    var text = row[lang] ?? row[.en] ?? key
    for (name, value) in vars {
      text = text.replacingOccurrences(of: "{\(name)}", with: value)
    }
    return text
  }
}