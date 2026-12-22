import SwiftUI

/// Como no WhatsApp: puxar da borda esquerda volta e da direita avança, com a tela acompanhando o dedo.
private struct ArrastarPelaBorda: ViewModifier {
    let voltar: (() -> Void)?
    let avancar: (() -> Void)?
    @State private var largura: CGFloat = 0
    @GestureState(resetTransaction: Transaction(animation: .rapida)) private var puxado: CGFloat = 0

    func body(content: Content) -> some View {
        content
            .offset(x: puxado)
            .onGeometryChange(for: CGFloat.self) { $0.size.width } action: { largura = $0 }
            .simultaneousGesture(DragGesture(minimumDistance: 15, coordinateSpace: .global)
                .updating($puxado) { arrasto, estado, _ in
                    if acao(arrasto) != nil { estado = arrasto.translation.width * 0.6 }
                }
                .onEnded { arrasto in
                    if abs(arrasto.translation.width) > 80 { acao(arrasto)?() }
                })
    }

    private func acao(_ arrasto: DragGesture.Value) -> (() -> Void)? {
        let lado = arrasto.translation.width
        guard abs(lado) > abs(arrasto.translation.height) else { return nil }
        if arrasto.startLocation.x < 28, lado > 0 { return voltar }
        if arrasto.startLocation.x > largura - 28, lado < 0 { return avancar }
        return nil
    }
}

/// Arrastar para o lado em qualquer ponto, para passar entre abas irmãs; para cima e para baixo continua rolando.
private struct ArrastarParaOLado: ViewModifier {
    let passar: (Int) -> Void

    func body(content: Content) -> some View {
        content.simultaneousGesture(DragGesture(minimumDistance: 30).onEnded { arrasto in
            let lado = arrasto.translation.width
            guard abs(lado) > 60, abs(lado) > abs(arrasto.translation.height) * 1.5 else { return }
            passar(lado < 0 ? 1 : -1)
        })
    }
}

extension View {
    func arrastarPelaBorda(voltar: (() -> Void)?, avancar: (() -> Void)? = nil) -> some View {
        modifier(ArrastarPelaBorda(voltar: voltar, avancar: avancar))
    }

    /// `passar` recebe 1 para a próxima e -1 para a anterior.
    func arrastarParaOLado(_ passar: @escaping (Int) -> Void) -> some View {
        modifier(ArrastarParaOLado(passar: passar))
    }
}

/// A seta que fecha ou volta, no lugar das palavras.
struct SetaDeVoltar: View {
    let acao: () -> Void

    var body: some View {
        Button("Voltar", systemImage: "chevron.left", action: acao)
            .labelStyle(.iconOnly)
            .font(.title3.weight(.semibold))
            .frame(minWidth: 44, minHeight: 44)
            .contentShape(.rect)
    }
}
