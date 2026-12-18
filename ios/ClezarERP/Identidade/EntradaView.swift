import SwiftUI

/// Login e escolha de empresa no mesmo cartão, como no desktop. A coruja e a marca ficam paradas e só a parte de
/// baixo desliza, sem o cartão mudar de tamanho.
struct EntradaView: View {
    @Environment(ModeloDaSessao.self) private var modelo
    @Environment(\.accessibilityReduceMotion) private var reduzirMovimento
    /// Altura da parte que troca: a mesma nas duas etapas.
    @ScaledMetric private var alturaDaEtapa = 244
    @State private var rolagem = ScrollPosition(edge: .top)
    @FocusState private var foco: CamposDeLogin.Campo?

    var body: some View {
        GeometryReader { tela in
            ScrollView {
                cartao
                    .frame(maxWidth: 420)
                    .padding(20)
                    .frame(maxWidth: .infinity, minHeight: tela.size.height)
                    // Tocar fora dos campos fecha o teclado. Campos e botões continuam com o próprio toque.
                    .contentShape(.rect)
                    .onTapGesture { foco = nil }
            }
            .scrollBounceBehavior(.basedOnSize)
            .scrollDismissesKeyboard(.interactively)
            // Com o teclado aberto a tela sobe e o botão continua à vista, sem mudar o tamanho de nada.
            .scrollPosition($rolagem)
            .onReceive(NotificationCenter.default.publisher(for: UIResponder.keyboardDidShowNotification)) { _ in
                withAnimation { rolagem.scrollTo(edge: .bottom) }
            }
        }
        .background(Color.fundo.ignoresSafeArea())
    }

    private var cartao: some View {
        VStack(spacing: 18) {
            Image("coruja-acordada")
                .resizable()
                .scaledToFit()
                .frame(height: 150)
                .accessibilityHidden(true)
            Marca()

            ZStack(alignment: .top) {
                if let sessao = modelo.sessao {
                    ListaDeEmpresas(sessao: sessao)
                        .transition(deslizar(.trailing))
                } else {
                    CamposDeLogin(foco: $foco)
                        .transition(deslizar(.leading))
                }
            }
            .frame(height: alturaDaEtapa, alignment: .top)
            // Folga para o que desliza sumir na borda do cartão, não no meio do respiro.
            .padding(.horizontal, 24)
            .clipped()
            .padding(.horizontal, -24)
            .animation(.easeInOut(duration: 0.28), value: modelo.sessao == nil)
        }
        .cartaoDeEntrada()
    }

    private func deslizar(_ borda: Edge) -> AnyTransition {
        reduzirMovimento ? .opacity : .move(edge: borda).combined(with: .opacity)
    }
}
