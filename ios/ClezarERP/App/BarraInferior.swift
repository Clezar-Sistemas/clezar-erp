import SwiftUI

/// Barra plana, como nos apps de rede social: a aba aberta tem o ícone cheio; o "+" fica na mesma linha.
struct BarraInferior: View {
    @Binding var aba: Aba
    @Binding var criando: Bool
    let tocouDeNovo: () -> Void

    var body: some View {
        HStack(spacing: 0) {
            item("Início", icone: "house", destino: .inicio)
            item("Lançamentos", icone: "list.bullet.rectangle.portrait", destino: .pedidos)
            botaoDeCriar
            item("Produtos", icone: "tshirt", destino: .produtos)
            item("Mais", icone: "ellipsis.circle", destino: .mais)
        }
        .frame(maxWidth: 560)
        .frame(maxWidth: .infinity)
        .padding(.top, 8)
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
                .font(.title3.weight(.semibold))
                .rotationEffect(.degrees(criando ? 45 : 0))
                .foregroundStyle(Color.cartao)
                .frame(width: 48, height: 34)
                .background(Color.texto, in: .rect(cornerRadius: 11))
                .frame(maxWidth: .infinity, minHeight: 46)
                .contentShape(.rect)
        }
        .buttonStyle(.plain)
        .accessibilityLabel(criando ? "Fechar" : "Criar")
    }

    private func item(_ titulo: String, icone: String, destino: Aba) -> some View {
        let aberta = aba == destino
        return Button {
            criando = false
            if aberta { tocouDeNovo() } else { aba = destino }
        } label: {
            VStack(spacing: 4) {
                Image(systemName: aberta ? "\(icone).fill" : icone)
                    .font(.system(size: 22))
                    .frame(height: 26)
                Text(titulo).font(.caption2.weight(aberta ? .semibold : .regular)).lineLimit(1)
            }
            .foregroundStyle(aberta ? Color.texto : Color.suave)
            .frame(maxWidth: .infinity, minHeight: 46)
            .contentShape(.rect)
        }
        .buttonStyle(.plain)
        .accessibilityAddTraits(aberta ? .isSelected : [])
    }
}
