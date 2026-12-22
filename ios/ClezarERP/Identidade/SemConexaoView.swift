import Nucleo
import SwiftUI

struct SemConexaoView: View {
    @Environment(ModeloDaSessao.self) private var modelo

    var body: some View {
        ContentUnavailableView {
            Label("Sem conexão", systemImage: "wifi.slash")
        } description: {
            Text(FalhaDeSessao.semConexao.mensagem)
        } actions: {
            Button("Tentar de novo") { Task { await modelo.abrir() } }
                .disabled(modelo.ocupado)
            Button("Sair", role: .destructive) { Task { await modelo.sair() } }
        }
    }
}
