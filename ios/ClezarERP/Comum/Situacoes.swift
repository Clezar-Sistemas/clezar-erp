import SwiftUI

struct Situacao: Identifiable, Hashable {
    let valor: String
    let rotulo: String
    var id: String { valor }
}

extension TipoDePedido {
    var situacoes: [Situacao] {
        let pares: [(String, String)] = switch self {
        case .encomendas: [("Aberta", "Aberta"), ("EmProducao", "Em produção"), ("Pronta", "Pronta"), ("Entregue", "Entregue"), ("Cancelada", "Cancelada")]
        case .vendas: [("Gerada", "Gerada"), ("Cancelada", "Cancelada")]
        case .fichas: [("Aberta", "Aberta"), ("Parcial", "Parcial"), ("Finalizada", "Finalizada"), ("Cancelada", "Cancelada")]
        }
        return pares.map { Situacao(valor: $0.0, rotulo: $0.1) }
    }

    /// As mesmas já marcadas no desktop.
    var situacoesIniciais: Set<String> {
        switch self {
        case .encomendas: ["Aberta", "EmProducao", "Pronta"]
        case .vendas: ["Gerada", "Cancelada"]
        case .fichas: ["Aberta", "Parcial"]
        }
    }
}

/// Pílulas de situação: várias podem ficar marcadas.
struct BarraDeSituacoes: View {
    let situacoes: [Situacao]
    @Binding var marcadas: Set<String>

    var body: some View {
        ScrollView(.horizontal) {
            HStack(spacing: 2) {
                ForEach(situacoes) { situacao in
                    let marcada = marcadas.contains(situacao.valor)
                    Button {
                        if marcada { marcadas.remove(situacao.valor) } else { marcadas.insert(situacao.valor) }
                    } label: {
                        Text(situacao.rotulo)
                            .font(.subheadline)
                            .foregroundStyle(marcada ? Color.texto : Color.suave)
                            .padding(.horizontal, 14)
                            .frame(minHeight: 36)
                            .background(marcada ? Color.cartao : .clear, in: .capsule)
                            .contentShape(.capsule)
                    }
                    .buttonStyle(.plain)
                    .accessibilityAddTraits(marcada ? .isSelected : [])
                }
            }
            .padding(3)
            .background(Color.campo, in: .capsule)
        }
        .scrollIndicators(.hidden)
    }
}
