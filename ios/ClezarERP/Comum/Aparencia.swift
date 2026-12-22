import SwiftUI

extension View {
    /// No iPad o formulário não se estica pela tela toda.
    func larguraDeFormulario() -> some View {
        frame(maxWidth: 560)
            .frame(maxWidth: .infinity)
            .background(Color(.systemGroupedBackground))
    }

    /// Aviso passageiro no alto da tela, como o toast do desktop.
    func avisos(_ aviso: Binding<String?>) -> some View {
        overlay(alignment: .top) {
            if let texto = aviso.wrappedValue {
                Text(texto)
                    .padding()
                    .background(.regularMaterial, in: .rect(cornerRadius: 14))
                    .padding()
                    .onTapGesture { aviso.wrappedValue = nil }
                    .task(id: texto) {
                        AccessibilityNotification.Announcement(texto).post()
                        try? await Task.sleep(for: .seconds(5))
                        if !Task.isCancelled { aviso.wrappedValue = nil }
                    }
            }
        }
    }
}

/// Claro, escuro ou como estiver o iPhone; a escolha fica no aparelho.
enum Aparencia: String, CaseIterable {
    case automatica, clara, escura

    static let chave = "aparencia"

    var nome: String {
        switch self {
        case .automatica: "Automática"
        case .clara: "Claro"
        case .escura: "Escuro"
        }
    }

    /// Vai na janela, e não em `preferredColorScheme`, para valer também nas folhas e voltar ao automático.
    @MainActor
    func aplicar() {
        let estilo: UIUserInterfaceStyle = switch self {
        case .automatica: .unspecified
        case .clara: .light
        case .escura: .dark
        }
        for cena in UIApplication.shared.connectedScenes.compactMap({ $0 as? UIWindowScene }) {
            for janela in cena.windows { janela.overrideUserInterfaceStyle = estilo }
        }
    }
}
