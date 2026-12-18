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
