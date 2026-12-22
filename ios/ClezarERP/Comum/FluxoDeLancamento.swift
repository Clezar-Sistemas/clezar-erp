import SwiftUI

/// O botão grande do rodapé de um passo.
struct BotaoDoPasso {
    let titulo: String
    var icone = "arrow.right"
    /// Vazio quando já dá para tocar.
    var motivo: String?
    let acao: () -> Void
}

/// Lançamento no celular, um passo por tela: a seta volta, o botão ao alcance do polegar avança, e as bordas fazem o mesmo.
struct FluxoDeLancamento<Conteudo: View>: View {
    let titulo: String
    let modulo: Modulo
    @Binding var passo: Int
    /// Há algo lançado que se perderia ao fechar.
    let temDados: Bool
    let gravando: Bool
    let desfazer: Desfazer
    /// Nulo quando o passo avança sozinho (escolher a pessoa).
    let botao: BotaoDoPasso?
    @ViewBuilder let conteudo: Conteudo

    @Environment(\.fecharLancamento) private var fechar
    @State private var confirmandoSaida = false

    var body: some View {
        conteudo
            .arrastarPelaBorda(voltar: voltarArrastando, avancar: avancar)
            .frame(maxWidth: .infinity, maxHeight: .infinity)
            .scrollDismissesKeyboard(.immediately)
            .clipped()
            .background(Color.fundo.ignoresSafeArea())
            .safeAreaInset(edge: .top, spacing: 0) { cabecalho }
            .safeAreaInset(edge: .bottom, spacing: 0) {
                VStack(spacing: 0) {
                    BarraDeDesfazer(desfazer: desfazer)
                    if let botao { rodape(botao) }
                }
            }
            .tint(modulo.tinta)
            .confirmationDialog("Sair sem registrar?", isPresented: $confirmandoSaida, titleVisibility: .visible) {
                Button("Descartar", role: .destructive) { fechar() }
                Button("Continuar aqui", role: .cancel) {}
            }
    }

    private var cabecalho: some View {
        ZStack {
            Text(titulo).font(.headline).foregroundStyle(Color.texto)
            HStack {
                SetaDeVoltar(acao: voltar)
                Spacer()
            }
            .disabled(gravando)
        }
        .padding(.horizontal, 16)
        .padding(.vertical, 4)
        .background(Color.cartao)
        .overlay(alignment: .bottom) { modulo.cor.frame(height: 2) }
    }

    /// Um passo atrás; no primeiro, sai do lançamento (perguntando antes, se há o que perder).
    private func voltar() {
        if passo > 0 { withAnimation(.rapida) { passo -= 1 } }
        else if temDados { confirmandoSaida = true }
        else { fechar() }
    }

    private var voltarArrastando: (() -> Void)? {
        if gravando { return nil }
        return { voltar() }
    }

    /// Arrastar só avança de passo; nunca grava.
    private var avancar: (() -> Void)? {
        guard let botao, botao.motivo == nil, botao.icone == "arrow.right" else { return nil }
        return botao.acao
    }

    private func rodape(_ botao: BotaoDoPasso) -> some View {
        VStack(spacing: 8) {
            if let motivo = botao.motivo {
                Text(motivo).font(.footnote).foregroundStyle(Color.suave).multilineTextAlignment(.center)
            }
            Button(action: botao.acao) {
                Group {
                    if gravando { ProgressView().tint(.white) } else { Label(botao.titulo, systemImage: botao.icone).font(.headline) }
                }
                .foregroundStyle(.white)
                .frame(maxWidth: .infinity, minHeight: 52)
                .background(modulo.cor.opacity(botao.motivo == nil ? 1 : 0.45), in: .capsule)
            }
            .buttonStyle(.plain)
            .disabled(botao.motivo != nil || gravando)
        }
        .padding(.horizontal, 16)
        .padding(.vertical, 10)
        .background(Color.cartao)
    }
}

/// Um grupo de campos do último passo.
struct GrupoDeCampos<Conteudo: View>: View {
    @ViewBuilder let conteudo: Conteudo

    var body: some View {
        VStack(spacing: 0) { conteudo }
            .foregroundStyle(Color.texto)
            .padding(.horizontal, 14)
            .background(Color.cartao, in: .rect(cornerRadius: 16))
    }
}

/// Data à vista, já preenchida: um toque abre o calendário.
struct CampoDeData: View {
    let titulo: String
    @Binding var data: Date
    var de: Date?
    var ate: Date?

    var body: some View {
        DatePicker(selection: $data, in: (de ?? .distantPast)...(ate ?? .distantFuture), displayedComponents: .date) {
            Label(titulo, systemImage: "calendar")
        }
        .environment(\.locale, Locale(identifier: "pt_BR"))
        .frame(minHeight: 52)
    }
}

/// Atalhos de prazo: tantos dias depois da data de partida.
struct AtalhosDePrazo: View {
    @Binding var data: Date
    let partida: Date
    let dias: [Int]

    var body: some View {
        HStack(spacing: 8) {
            ForEach(dias, id: \.self) { quantos in
                let alvo = Calendar.current.date(byAdding: .day, value: quantos, to: partida) ?? partida
                let marcado = Calendar.current.isDate(alvo, inSameDayAs: data)
                Button("\(quantos) dias") { data = alvo }
                    .buttonStyle(Ficha(marcada: marcado))
                    .accessibilityAddTraits(marcado ? .isSelected : [])
            }
        }
        .padding(.bottom, 10)
    }
}

/// Uma opção pequena de um conjunto: cheia quando marcada.
struct Ficha: ButtonStyle {
    let marcada: Bool

    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .font(.subheadline.weight(.medium))
            .foregroundStyle(marcada ? Color.cartao : Color.texto)
            .frame(maxWidth: .infinity, minHeight: 44)
            .background(marcada ? Color.texto : Color.fundo, in: .rect(cornerRadius: 10))
            .opacity(configuration.isPressed ? 0.7 : 1)
    }
}

/// Observação: uma linha que cresce com o texto.
struct CampoDeObservacao: View {
    @Binding var texto: String

    var body: some View {
        HStack {
            Image(systemName: "note.text")
            TextField("Observação", text: $texto, axis: .vertical)
        }
        .frame(minHeight: 52)
    }
}
