import Observation
import SwiftUI

/// A última ação que ainda pode ser desfeita. Some sozinha depois de alguns segundos.
@MainActor
@Observable
final class Desfazer {
    struct Oferta: Identifiable {
        let id = UUID()
        let texto: String
        let acao: () -> Void
    }

    private(set) var oferta: Oferta?

    func oferecer(_ texto: String, acao: @escaping () -> Void) {
        oferta = Oferta(texto: texto, acao: acao)
    }

    func aceitar() {
        let atual = oferta
        oferta = nil
        atual?.acao()
    }

    func esquecer(_ id: UUID) {
        if oferta?.id == id { oferta = nil }
    }
}

struct BarraDeDesfazer: View {
    let desfazer: Desfazer

    var body: some View {
        Group {
            if let oferta = desfazer.oferta {
                HStack(spacing: 12) {
                    Text(oferta.texto).font(.subheadline).lineLimit(2)
                    Spacer()
                    Button("Desfazer", systemImage: "arrow.uturn.backward") { desfazer.aceitar() }
                        .font(.subheadline.weight(.bold))
                        .frame(minHeight: 44)
                }
                .padding(.horizontal, 16)
                .background(Color.cartao, in: .rect(cornerRadius: 14))
                .overlay(RoundedRectangle(cornerRadius: 14).stroke(Color.bordaCampo))
                .foregroundStyle(Color.texto)
                .padding(.horizontal, 12)
                .padding(.bottom, 8)
                .transition(.move(edge: .bottom).combined(with: .opacity))
                .task(id: oferta.id) {
                    try? await Task.sleep(for: .seconds(8))
                    if !Task.isCancelled { desfazer.esquecer(oferta.id) }
                }
            }
        }
        .animation(.easeOut(duration: 0.2), value: desfazer.oferta?.id)
    }
}
