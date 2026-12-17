import Nucleo
import SwiftUI

@main
struct ClezarERPApp: App {
    private let repositorio: Repositorio
    @State private var modelo: ModeloDaSessao

    init() {
        let gerente = Self.criarGerente()
        repositorio = Repositorio(gerente: gerente)
        _modelo = State(initialValue: ModeloDaSessao(gerente: gerente))
    }

    var body: some Scene {
        WindowGroup {
            RaizView(repositorio: repositorio)
                .environment(modelo)
                .avisos($modelo.aviso)
        }
    }

    nonisolated static func criarGerente() -> GerenteDeSessao {
        #if DEBUG
        let desenvolvimento = true
        #else
        let desenvolvimento = false
        #endif
        return GerenteDeSessao(
            servidor: Servidor.doApp(desenvolvimento: desenvolvimento, ambiente: ProcessInfo.processInfo.environment),
            transporte: TransportePorURLSession(),
            cofre: CofreNoKeychain()
        )
    }
}
