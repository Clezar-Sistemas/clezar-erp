import Nucleo
import SwiftUI

/// Busca um registro e desenha quando chegar.
struct Carregado<Dado: Decodable & Sendable, Conteudo: View>: View {
    let caminho: String
    var parametros: [URLQueryItem] = []
    @ViewBuilder let conteudo: (Dado) -> Conteudo

    @Environment(\.repositorio) private var repositorio
    @Environment(ModeloDaSessao.self) private var modelo
    @State private var dado: Dado?
    @State private var falhou = false

    var body: some View {
        Group {
            if let dado {
                conteudo(dado).transition(.opacity)
            } else if falhou {
                ContentUnavailableView("Não foi possível carregar", systemImage: "exclamationmark.triangle")
            } else {
                ProgressView().frame(maxWidth: .infinity, maxHeight: .infinity)
            }
        }
        .animation(.easeOut(duration: 0.2), value: dado != nil)
        .task {
            falhou = !(await modelo.executar { dado = try await repositorio.obter(caminho, parametros) })
        }
    }
}
