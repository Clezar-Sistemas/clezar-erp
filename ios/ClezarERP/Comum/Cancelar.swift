import Nucleo
import SwiftUI

/// O botão "Cancelar ..." do detalhe: pede o motivo, como no desktop, e o registro continua no histórico.
private struct Cancelavel: ViewModifier {
    let tipo: TipoDePedido
    let id: UUID
    let situacao: String

    @Environment(\.repositorio) private var repositorio
    @Environment(\.dismiss) private var voltar
    @Environment(ModeloDaSessao.self) private var modelo
    @State private var pedindo = false
    @State private var motivo = ""

    func body(content: Content) -> some View {
        content
            .toolbar {
                // Quem já foi cancelado não oferece cancelar de novo.
                if !situacao.hasPrefix("Cancelad") {
                    ToolbarItem(placement: .primaryAction) {
                        Menu("Ações", systemImage: "ellipsis.circle") {
                            Button(tipo.cancelar, systemImage: "xmark.circle", role: .destructive) { pedindo = true }
                        }
                    }
                }
            }
            .alert(tipo.cancelar, isPresented: $pedindo) {
                TextField("Motivo", text: $motivo)
                Button(tipo.cancelar, role: .destructive) { Task { await cancelar() } }
                Button("Voltar", role: .cancel) {}
            } message: {
                Text("O registro continua no histórico, marcado como cancelado.")
            }
    }

    private func cancelar() async {
        let texto = motivo.trimmingCharacters(in: .whitespaces)
        guard !texto.isEmpty else {
            modelo.aviso = "Escreva o motivo do cancelamento."
            return
        }
        await modelo.executar {
            try await repositorio.cancelar(tipo, id: id, motivo: texto)
            modelo.aviso = "Cancelamento feito."
            voltar()
        }
    }
}

extension View {
    func cancelavel(_ tipo: TipoDePedido, id: UUID, situacao: String) -> some View {
        modifier(Cancelavel(tipo: tipo, id: id, situacao: situacao))
    }
}

extension Repositorio {
    func cancelar(_ tipo: TipoDePedido, id: UUID, motivo: String) async throws {
        var chave = ChaveDeEnvio()
        let pedido = Cancelamento(motivo: motivo, gerarEstoque: tipo == .encomendas ? false : nil)
        _ = try await criar("api/\(tipo.caminho)/\(id.uuidString.lowercased())/cancelar", pedido, chave: chave.para(pedido))
    }
}
