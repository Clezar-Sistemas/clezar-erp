import SwiftUI

/// Cadastro rápido no celular: cabeçalho e botão presos, cartões no meio.
struct FormularioDeCadastro<Campos: View>: View {
    let titulo: String
    let modulo: Modulo
    let acao: String
    /// O que falta para cadastrar; nulo quando já dá.
    let motivo: String?
    let gravar: () async -> Void
    @ViewBuilder let campos: Campos

    @Environment(\.dismiss) private var fechar
    @Environment(ModeloDaSessao.self) private var modelo
    @State private var gravando = false

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(spacing: 14) { campos }.padding(16)
            }
            .scrollDismissesKeyboard(.interactively)
            .arrastarPelaBorda(voltar: gravando ? nil : { fechar() })
            .background(Color.fundo.ignoresSafeArea())
            .navigationTitle(titulo)
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { SetaDeVoltar { fechar() }.disabled(gravando) }
            }
            .safeAreaInset(edge: .bottom, spacing: 0) { rodape }
        }
        .tint(modulo.tinta)
        .interactiveDismissDisabled(gravando)
        .avisos(Bindable(modelo).aviso)
    }

    private var rodape: some View {
        VStack(spacing: 8) {
            if let motivo { Text(motivo).font(.footnote).foregroundStyle(Color.suave) }
            Button {
                Task {
                    gravando = true
                    await gravar()
                    gravando = false
                }
            } label: {
                Group {
                    if gravando { ProgressView().tint(.white) } else { Label(acao, systemImage: "checkmark").font(.headline) }
                }
                .foregroundStyle(.white)
                .frame(maxWidth: .infinity, minHeight: 52)
                .background(modulo.cor.opacity(motivo == nil ? 1 : 0.45), in: .capsule)
            }
            .buttonStyle(.plain)
            .disabled(motivo != nil || gravando)
        }
        .padding(.horizontal, 16)
        .padding(.vertical, 12)
        .background(Color.cartao)
    }
}

/// O "+" no título de uma lista.
struct BotaoDeNovo: View {
    let rotulo: String
    let modulo: Modulo
    let acao: () -> Void

    var body: some View {
        Button(action: acao) {
            Image(systemName: "plus")
                .font(.title3.weight(.semibold))
                .foregroundStyle(.white)
                .frame(width: 44, height: 44)
                .background(modulo.cor, in: .circle)
        }
        .buttonStyle(.borderless)
        .accessibilityLabel(rotulo)
    }
}
