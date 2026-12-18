import SwiftUI

/// Ícone do desktop (o mesmo desenho, gerado de `icones.tsx`).
struct Icone: View {
    let nome: String
    var tamanho: CGFloat = 22

    init(_ nome: String, tamanho: CGFloat = 22) {
        self.nome = nome
        self.tamanho = tamanho
    }

    @ScaledMetric private var escala: CGFloat = 1

    var body: some View {
        Image(nome)
            .resizable()
            .scaledToFit()
            .frame(width: tamanho * escala, height: tamanho * escala)
            .accessibilityHidden(true)
    }
}
