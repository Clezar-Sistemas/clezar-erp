import SwiftUI

/// Como no desktop: estreita, ícones em cinza e só o módulo aberto na cor dele. A coruja do topo alarga.
struct BarraDeModulos: View {
    let escolhido: ModuloDaBarra
    let expandida: Bool
    let escolher: (ModuloDaBarra) -> Void

    var body: some View {
        ScrollView {
            VStack(spacing: 8) {
                ForEach(ModuloDaBarra.allCases) { modulo in botao(modulo) }
            }
            .padding(.vertical, 12)
            .padding(.horizontal, 10)
        }
        .frame(width: expandida ? 220 : 72)
        .background(Color.cartao.opacity(0.6))
    }

    private func botao(_ modulo: ModuloDaBarra) -> some View {
        let ativo = modulo == escolhido
        return Button { escolher(modulo) } label: {
            HStack(spacing: 12) {
                Icone(modulo.icone, tamanho: 22).frame(width: 52, height: 48)
                if expandida {
                    Text(modulo.rotulo).font(.subheadline.weight(ativo ? .semibold : .regular)).lineLimit(1)
                    Spacer(minLength: 0)
                }
            }
            .foregroundStyle(ativo ? Color.white : Color.suave)
            .background(ativo ? modulo.cores.cor : .clear, in: .capsule)
            .contentShape(.capsule)
        }
        .buttonStyle(.plain)
        .accessibilityLabel(modulo.rotulo)
        .accessibilityAddTraits(ativo ? .isSelected : [])
    }
}
