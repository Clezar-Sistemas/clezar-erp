import Nucleo
import SwiftUI

/// Decide a tela pela situação da sessão.
struct RaizView: View {
    let repositorio: Repositorio

    @Environment(ModeloDaSessao.self) private var modelo
    @AppStorage(Aparencia.chave) private var aparencia = Aparencia.automatica

    var body: some View {
        Group {
            if modelo.abrindo {
                ProgressView("Abrindo…")
            } else if let sessao = modelo.sessao, sessao.deveTrocarSenha {
                TrocarSenhaView()
            } else if let sessao = modelo.sessao, let empresa = sessao.empresaAtiva {
                AreaLogadaView(sessao: sessao, empresa: empresa, repositorio: repositorio)
                    // Trocar de empresa recomeça as telas, com os dados da outra.
                    .id(empresa.id)
            } else if modelo.sessao == nil, modelo.semServidor {
                SemConexaoView()
            } else {
                EntradaView()
            }
        }
        .task { await modelo.abrir() }
        .onChange(of: aparencia, initial: true) { aparencia.aplicar() }
    }
}
