import SwiftUI

private extension Aba {
    var modulo: Modulo {
        switch self {
        case .inicio: .inicio
        case .pedidos: .encomendas
        case .produtos: .estoque
        case .mais: .cadastros
        }
    }
}

struct BarraInferior: View {
    @Binding var aba: Aba
    @Binding var criando: Bool
    let tocouDeNovo: () -> Void

    var body: some View {
        HStack(alignment: .bottom, spacing: 0) {
            item("Início", icone: "icone-inicio", destino: .inicio)
            item("Pedidos", icone: "icone-encomendas", destino: .pedidos)
            botaoDeCriar
            item("Produtos", icone: "icone-produto", destino: .produtos)
            item("Mais", icone: "ellipsis", destino: .mais)
        }
        .frame(maxWidth: 560)
        .frame(maxWidth: .infinity)
        .padding(.top, 6)
        .background(alignment: .top) {
            Color.cartao
                .overlay(alignment: .top) { Color.bordaCampo.frame(height: 0.5) }
                .ignoresSafeArea(edges: .bottom)
        }
    }

    private var botaoDeCriar: some View {
        Button {
            criando.toggle()
        } label: {
            Image(systemName: "plus")
                .font(.title.weight(.semibold))
                .rotationEffect(.degrees(criando ? 45 : 0))
                .foregroundStyle(.white)
                .frame(width: 60, height: 60)
                .background(Modulo.inicio.cor, in: .circle)
        }
        .buttonStyle(.plain)
        .offset(y: -14)
        .padding(.bottom, -14)
        .frame(maxWidth: .infinity)
        .accessibilityLabel(criando ? "Fechar" : "Criar")
    }

    private func item(_ titulo: String, icone: String, destino: Aba) -> some View {
        Button {
            criando = false
            if aba == destino { tocouDeNovo() } else { aba = destino }
        } label: {
            VStack(spacing: 3) {
                Group {
                    if icone.hasPrefix("icone-") { Icone(icone, tamanho: 21) } else { Image(systemName: icone).font(.title3) }
                }
                .foregroundStyle(aba == destino ? Color.white : Color.suave)
                .frame(width: 46, height: 32)
                .background(aba == destino ? destino.modulo.cor : .clear, in: .capsule)
                Text(titulo).font(.caption2.weight(aba == destino ? .semibold : .regular))
            }
            .foregroundStyle(aba == destino ? destino.modulo.tinta : Color.suave)
            .frame(maxWidth: .infinity, minHeight: 48)
            .contentShape(.rect)
        }
        .buttonStyle(.plain)
        .accessibilityAddTraits(aba == destino ? .isSelected : [])
    }
}
