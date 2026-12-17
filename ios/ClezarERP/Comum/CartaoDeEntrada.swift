import SwiftUI

extension View {
    /// O cartão das telas de entrada (login e escolha de empresa), como no desktop.
    func cartaoDeEntrada() -> some View {
        foregroundStyle(Color.texto)
            .padding(24)
            .background(Color.cartao, in: .rect(cornerRadius: 28))
            .overlay(RoundedRectangle(cornerRadius: 28).stroke(Color.bordaCampo.opacity(0.5)))
    }
}

struct Marca: View {
    var body: some View {
        Text("Clezar\(Text("ERP").foregroundStyle(Color.marca))")
            .font(.largeTitle.weight(.semibold))
            .accessibilityAddTraits(.isHeader)
    }
}
