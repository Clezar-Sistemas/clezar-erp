import SwiftUI

/// Busca visível no alto da lista; rola junto e some, como no WhatsApp.
struct CampoDeBusca: View {
    let dica: String
    @Binding var texto: String
    var fundo: Color = .cartao

    var body: some View {
        HStack(spacing: 8) {
            Icone("icone-busca", tamanho: 18).foregroundStyle(Color.suave)
            TextField(dica, text: $texto)
                .submitLabel(.search)
                .autocorrectionDisabled()
            if !texto.isEmpty {
                Button("Limpar busca", systemImage: "xmark.circle.fill") { texto = "" }
                    .labelStyle(.iconOnly)
                    .foregroundStyle(Color.suave)
            }
        }
        .foregroundStyle(Color.texto)
        .padding(.horizontal, 12)
        .frame(minHeight: 44)
        .background(fundo, in: .capsule)
    }
}
