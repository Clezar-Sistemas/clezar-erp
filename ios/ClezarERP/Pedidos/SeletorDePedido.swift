import SwiftUI

/// Título e escolha num só: o tipo aberto mostra o ícone cheio na cor do módulo e o nome; os outros, só o ícone.
struct SeletorDePedido: View {
    @Binding var tipo: TipoDePedido

    var body: some View {
        HStack(spacing: 10) {
            ForEach(TipoDePedido.allCases) { opcao in
                let marcada = opcao == tipo
                Button {
                    withAnimation(.rapida) { tipo = opcao }
                } label: {
                    HStack(spacing: 12) {
                        Icone(opcao.icone, tamanho: 22)
                            .foregroundStyle(marcada ? .white : opcao.modulo.tinta)
                            .frame(width: 48, height: 48)
                            .background(opcao.modulo.cor.opacity(marcada ? 1 : 0.12), in: .rect(cornerRadius: 14))
                            .scaleEffect(marcada ? 1 : 0.9)
                        if marcada {
                            Text(opcao.rawValue).font(.title3.weight(.bold)).foregroundStyle(Color.texto)
                                .lineLimit(1).minimumScaleFactor(0.8)
                                .transition(.offset(x: -16).combined(with: .opacity))
                            Spacer(minLength: 0)
                        }
                    }
                    .contentShape(.rect)
                }
                // Cada botão responde só ao próprio toque, mesmo dentro de uma linha de lista.
                .buttonStyle(.borderless)
                .accessibilityLabel(opcao.rawValue)
                .accessibilityAddTraits(marcada ? .isSelected : [])
            }
        }
    }
}
