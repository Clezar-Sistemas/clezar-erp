import SwiftUI

/// Barra plana, como nos apps de rede social: a aba aberta tem o ícone cheio; o "+" fica na mesma linha.
/// O "+" abre com um toque, segurando ou arrastando; sem soltar, o dedo escolhe a opção.
struct BarraInferior: View {
    @Binding var aba: Aba
    @Binding var criando: Bool
    let tocouDeNovo: () -> Void
    /// Onde o dedo está (na tela) enquanto arrasta a partir do "+", e onde soltou.
    let arrastou: (CGPoint) -> Void
    let soltou: (CGPoint) -> Void

    @GestureState private var tocando = false
    @State private var espera: Task<Void, Never>?
    /// Este toque já abriu o menu: ao soltar, não fecha.
    @State private var abriuSegurando = false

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
        Image(systemName: "plus")
            .font(.title3.weight(.semibold))
            .rotationEffect(.degrees(criando ? 45 : 0))
            .foregroundStyle(Color.cartao)
            .frame(width: 48, height: 34)
            .background(Color.texto, in: .rect(cornerRadius: 11))
            .frame(maxWidth: .infinity, minHeight: 46)
            .contentShape(.rect)
            .gesture(segurarEArrastar)
            // Também quando o sistema interrompe o toque e o fim do gesto não chega.
            .onChange(of: tocando) { if !tocando { espera?.cancel() } }
            .sensoryFeedback(.impact, trigger: criando) { _, aberto in aberto }
            .accessibilityLabel(criando ? "Fechar" : "Criar")
            .accessibilityAddTraits(.isButton)
            .accessibilityAction { criando.toggle() }
    }

    private var segurarEArrastar: some Gesture {
        DragGesture(minimumDistance: 0, coordinateSpace: .global)
            .updating($tocando) { _, estado, _ in estado = true }
            .onChanged { toque in
                if hypot(toque.translation.width, toque.translation.height) > 10 {
                    abrirSegurando()
                    arrastou(toque.location)
                } else if espera == nil || espera?.isCancelled == true {
                    abriuSegurando = false
                    espera = Task {
                        try? await Task.sleep(for: .milliseconds(250))
                        if !Task.isCancelled { abrirSegurando() }
                    }
                }
            }
            .onEnded { toque in
                espera?.cancel()
                espera = nil
                if abriuSegurando { soltou(toque.location) } else { criando.toggle() }
                abriuSegurando = false
            }
    }

    private func abrirSegurando() {
        espera?.cancel()
        abriuSegurando = true
        criando = true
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
