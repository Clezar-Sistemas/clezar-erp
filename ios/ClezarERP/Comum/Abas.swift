import SwiftUI

/// Uma fileira de opções que rola de lado: coleções no lançamento, períodos nas vendas.
struct Abas<Valor: Hashable>: View {
    let opcoes: [(valor: Valor, nome: String)]
    @Binding var escolhida: Valor

    var body: some View {
        ScrollView(.horizontal) {
            HStack(spacing: 8) {
                ForEach(opcoes, id: \.valor) { opcao in
                    let marcada = opcao.valor == escolhida
                    Button(opcao.nome) { withAnimation(.rapida) { escolhida = opcao.valor } }
                        .font(.subheadline.weight(.medium))
                        .foregroundStyle(marcada ? Color.cartao : Color.texto)
                        .padding(.horizontal, 14)
                        .frame(minHeight: 36)
                        .background(marcada ? Color.texto : Color.cartao, in: .capsule)
                        .buttonStyle(.borderless)
                        .accessibilityAddTraits(marcada ? .isSelected : [])
                }
            }
        }
        .scrollIndicators(.hidden)
        .sensoryFeedback(.selection, trigger: escolhida)
    }
}
