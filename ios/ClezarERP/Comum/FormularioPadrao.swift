import Nucleo
import SwiftUI

/// Tela de lançamento: cabeçalho e rodapé presos, passos numerados no meio e, no rodapé, o que falta para registrar.
struct FormularioPadrao<Antes: View, Principal: View, Depois: View>: View {
    let titulo: String
    let modulo: Modulo
    let pecas: Int
    let total: Int
    let acao: String
    /// Vazio quando já dá para registrar.
    let motivo: String?
    let gravando: Bool
    /// Há algo digitado que se perderia ao fechar.
    let temDados: Bool
    let desfazer: Desfazer
    let gravar: () -> Void
    /// No iPhone tudo vai um embaixo do outro; no iPad o principal fica à esquerda e o resto no resumo, à direita.
    @ViewBuilder let antes: Antes
    @ViewBuilder let principal: Principal
    @ViewBuilder let depois: Depois

    @Environment(\.telaAmpla) private var ampla
    @Environment(\.fecharLancamento) private var fechar
    @State private var confirmandoSaida = false

    var body: some View {
        Group {
            if ampla {
                HStack(alignment: .top, spacing: 0) {
                    // Como no desktop: o que se lança à esquerda, com o rodapé; o resumo num painel branco até o topo.
                    VStack(spacing: 0) {
                        cabecalho
                        ScrollView { VStack(spacing: 16) { principal }.padding(.horizontal, 20).padding(.vertical, 8) }
                        BarraDeDesfazer(desfazer: desfazer)
                        rodapeAmplo
                    }
                    .background(Color.cartao)
                    Color.bordaCampo.frame(width: 0.5)
                    ScrollView { VStack(spacing: 0) { antes; depois }.padding(.horizontal, 18) }
                        .frame(width: 290)
                        .background(Color.cartao)
                }
            } else {
                ScrollView {
                    VStack(spacing: 14) { antes; principal; depois }
                        .frame(maxWidth: 620)
                        .padding(16)
                        .frame(maxWidth: .infinity)
                }
            }
        }
        .scrollDismissesKeyboard(.immediately)
        .background(Color.fundo.ignoresSafeArea())
        .safeAreaInset(edge: .top, spacing: 0) { if !ampla { cabecalho } }
        .safeAreaInset(edge: .bottom, spacing: 0) {
            if !ampla {
                VStack(spacing: 0) {
                    BarraDeDesfazer(desfazer: desfazer)
                    rodape
                }
            }
        }
        .tint(modulo.tinta)
        .confirmationDialog("Sair sem registrar?", isPresented: $confirmandoSaida, titleVisibility: .visible) {
            Button("Descartar", role: .destructive) { fechar() }
            Button("Continuar aqui", role: .cancel) {}
        }
    }

    @ViewBuilder
    private var cabecalho: some View {
        if ampla {
            HStack(spacing: 8) {
                Button("Voltar", systemImage: "chevron.left") { sair() }
                    .labelStyle(.iconOnly)
                    .foregroundStyle(Color.texto)
                    .frame(width: 44, height: 44)
                    .disabled(gravando)
                Text(titulo).font(.headline).foregroundStyle(Color.texto)
                if temDados { Selo(texto: "Não salvo", tom: Modulo.estoque.tinta) }
                Spacer()
            }
            .padding(.horizontal, 8)
            .padding(.vertical, 6)
        } else {
            cabecalhoEstreito
        }
    }

    private func sair() {
        if temDados { confirmandoSaida = true } else { fechar() }
    }

    /// Rodapé do desktop: Cancelar e o botão de registrar, no meio.
    private var rodapeAmplo: some View {
        VStack(spacing: 6) {
            if let motivo {
                Text(motivo).font(.footnote).foregroundStyle(Color.suave).multilineTextAlignment(.center)
            }
            HStack(spacing: 16) {
                Button { sair() } label: {
                    Label { Text("Cancelar") } icon: { Icone("icone-fechar", tamanho: 16) }
                        .font(.subheadline.weight(.medium))
                        .foregroundStyle(Color.texto)
                        .padding(.horizontal, 12)
                        .frame(minHeight: 46)
                }
                .buttonStyle(.plain)
                .disabled(gravando)
                Button(action: gravar) {
                    Group {
                        if gravando { ProgressView().tint(.white) } else { Label(acao, systemImage: "checkmark") }
                    }
                    .font(.subheadline.weight(.semibold))
                    .foregroundStyle(.white)
                    .padding(.horizontal, 26)
                    .frame(minHeight: 46)
                    .background(modulo.cor.opacity(motivo == nil ? 1 : 0.45), in: .capsule)
                }
                .buttonStyle(.plain)
                .disabled(motivo != nil || gravando)
            }
        }
        .padding(.vertical, 10)
        .frame(maxWidth: .infinity)
        .background(Color.cartao)
        .overlay(alignment: .top) { Color.bordaCampo.frame(height: 0.5) }
    }

    private var cabecalhoEstreito: some View {
        ZStack {
            Text(titulo).font(.headline).foregroundStyle(Color.texto)
            HStack {
                Button("Cancelar") {
                    if temDados { confirmandoSaida = true } else { fechar() }
                }
                .frame(minHeight: 44)
                .disabled(gravando)
                Spacer()
            }
        }
        .padding(.horizontal, 16)
        .padding(.vertical, 4)
        .background(Color.cartao)
        .overlay(alignment: .bottom) { modulo.cor.frame(height: 2) }
    }

    private var rodape: some View {
        VStack(spacing: 8) {
            HStack(alignment: .firstTextBaseline) {
                Text(pecas == 1 ? "1 peça" : "\(pecas) peças").foregroundStyle(Color.suave)
                Spacer()
                Text(Dinheiro.formatar(centavos: total))
                    .font(.title2.weight(.bold))
                    .foregroundStyle(Color.texto)
                    .contentTransition(.numericText())
            }
            .animation(.easeOut(duration: 0.2), value: total)
            if let motivo {
                Label(motivo, systemImage: "info.circle")
                    .font(.footnote)
                    .foregroundStyle(Color.suave)
                    .frame(maxWidth: .infinity, alignment: .leading)
            }
            Button(action: gravar) {
                Group {
                    if gravando {
                        ProgressView().tint(.white)
                    } else {
                        Label(acao, systemImage: "checkmark").font(.headline)
                    }
                }
                .foregroundStyle(.white)
                .frame(maxWidth: .infinity, minHeight: 52)
                .background(modulo.cor.opacity(motivo == nil ? 1 : 0.45), in: .capsule)
            }
            .buttonStyle(.plain)
            .disabled(motivo != nil || gravando)
        }
        .frame(maxWidth: ampla ? 720 : 620)
        .padding(.horizontal, 16)
        .padding(.vertical, 12)
        .frame(maxWidth: .infinity)
        .background(Color.cartao)
    }
}

/// Um passo do lançamento. No iPhone é um cartão numerado, que ganha um visto quando preenchido; no iPad, um bloco
/// recolhível do painel de resumo do desktop.
struct Secao<Conteudo: View>: View {
    var passo: Int?
    let titulo: String
    var icone: String?
    var pronto = false
    @ViewBuilder let conteudo: Conteudo

    @Environment(\.telaAmpla) private var ampla
    @State private var aberta = true

    var body: some View {
        if ampla { bloco } else { cartao }
    }

    private var bloco: some View {
        VStack(alignment: .leading, spacing: 12) {
            Button {
                withAnimation(.easeOut(duration: 0.2)) { aberta.toggle() }
            } label: {
                HStack(spacing: 12) {
                    if let icone {
                        Icone(icone, tamanho: 18)
                            .foregroundStyle(.tint)
                            .frame(width: 34, height: 34)
                            .background(.tint.opacity(0.12), in: .rect(cornerRadius: 10))
                    }
                    Text(titulo).font(.subheadline.weight(.bold))
                    Spacer()
                    Image(systemName: aberta ? "chevron.down" : "chevron.right").font(.caption).foregroundStyle(Color.suave)
                }
                .frame(minHeight: 44)
                .contentShape(.rect)
            }
            .buttonStyle(.plain)
            if aberta { conteudo }
        }
        .foregroundStyle(Color.texto)
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(.vertical, 14)
        .overlay(alignment: .bottom) { Color.bordaCampo.frame(height: 0.5) }
    }

    private var cartao: some View {
        VStack(alignment: .leading, spacing: 12) {
            HStack(spacing: 8) {
                if let passo {
                    Group {
                        if pronto { Image(systemName: "checkmark") } else { Text("\(passo)") }
                    }
                    .font(.footnote.weight(.bold))
                    .foregroundStyle(.white)
                    .frame(width: 24, height: 24)
                    .background(pronto ? Color.green : Color.gray, in: .circle)
                }
                if let icone { Icone(icone, tamanho: 20).foregroundStyle(.tint) }
                Text(titulo).font(.headline)
            }
            .accessibilityElement(children: .combine)
            conteudo
        }
        .foregroundStyle(Color.texto)
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(14)
        .background(Color.cartao, in: .rect(cornerRadius: 16))
    }
}

/// O bloco "Resumo" do painel do desktop (só no iPad; no iPhone o total está no rodapé).
struct ResumoDoLancamento<Extra: View>: View {
    let pecas: Int
    let total: Int
    var rotuloDoTotal = "Total"
    @ViewBuilder var extra: Extra

    var body: some View {
        Secao(titulo: "Resumo", icone: "icone-nota") {
            linha("Peças", "\(pecas)")
            extra
            Divider()
            linha(rotuloDoTotal, Dinheiro.formatar(centavos: total)).font(.headline)
        }
    }

    private func linha(_ rotulo: String, _ valor: String) -> some View {
        HStack {
            Text(rotulo).foregroundStyle(Color.suave)
            Spacer()
            Text(valor)
        }
    }
}

/// Uma escolha grande: o que está escolhido e para onde o toque leva.
struct LinhaDeEscolha: View {
    let texto: String
    var detalhe: String?
    let escolher: () -> Void

    var body: some View {
        Button(action: escolher) {
            HStack {
                VStack(alignment: .leading, spacing: 2) {
                    Text(texto).font(.body.weight(.medium))
                    if let detalhe { Text(detalhe).font(.caption).foregroundStyle(Color.suave) }
                }
                Spacer()
                Image(systemName: "chevron.right").foregroundStyle(Color.suave)
            }
            .padding(12)
            .frame(maxWidth: .infinity, minHeight: 52)
            .background(Color.fundo, in: .rect(cornerRadius: 12))
            .contentShape(.rect)
        }
        .buttonStyle(.plain)
    }
}

/// Valor em reais digitado como no caixa: os dígitos entram pelos centavos.
struct CampoDeValor: View {
    let titulo: String
    @Binding var centavos: Int

    var body: some View {
        HStack {
            Text(titulo)
            Spacer()
            TextField("R$ 0,00", text: Binding(
                get: { centavos == 0 ? "" : Dinheiro.formatar(centavos: centavos) },
                set: { centavos = Dinheiro.centavos(digitados: $0) }))
                .keyboardType(.numberPad)
                .multilineTextAlignment(.trailing)
                .padding(.horizontal, 10)
                .frame(maxWidth: 160, minHeight: 44)
                .background(Color.campo, in: .rect(cornerRadius: 10))
        }
    }
}
