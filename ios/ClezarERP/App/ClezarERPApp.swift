import Nucleo
import SwiftUI

@main
struct ClezarERPApp: App {
    private let repositorio: Repositorio
    private let gerente: GerenteDeSessao
    @State private var modelo: ModeloDaSessao

    init() {
        let gerente = Self.criarGerente()
        self.gerente = gerente
        repositorio = Repositorio(gerente: gerente)
        _modelo = State(initialValue: ModeloDaSessao(gerente: gerente))
    }

    var body: some Scene {
        WindowGroup {
            // No iPad, a interface é a do desktop; o iPhone segue com as telas próprias.
            if UIDevice.current.userInterfaceIdiom == .pad, ArquivosDaInterface.disponivel {
                InterfaceDoDesktop(gerente: gerente)
            } else {
                RaizView(repositorio: repositorio)
                    .environment(modelo)
                    .avisos($modelo.aviso)
            }
        }
    }

    nonisolated static func criarGerente() -> GerenteDeSessao {
        #if DEBUG
        let desenvolvimento = true
        #else
        let desenvolvimento = false
        #endif
        var ambiente = ProcessInfo.processInfo.environment
        #if DEBUG && targetEnvironment(simulator)
        // No simulador, abrir pelo ícone não pode cair na produção.
        if ambiente["CLEZAR_SERVIDOR"] == nil { ambiente["CLEZAR_SERVIDOR"] = "http://localhost:8080" }
        #endif
        return GerenteDeSessao(
            servidor: Servidor.doApp(desenvolvimento: desenvolvimento, ambiente: ambiente),
            transporte: TransportePorURLSession(),
            cofre: CofreNoKeychain()
        )
    }
}
