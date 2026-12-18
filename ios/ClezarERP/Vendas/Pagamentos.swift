import Nucleo
import SwiftUI

struct PagamentoLancado: Identifiable {
    let id = UUID()
    let meio: MeioDePagamento
    var centavos: Int
    var parcelas: Int

    var novo: PagamentoNovo { PagamentoNovo(meio: meio, centavos: centavos, parcelas: parcelas) }
}

extension [PagamentoLancado] {
    var pago: Int { reduce(0) { $0 + $1.centavos } }
}

extension MeioDePagamento {
    /// O mesmo desenho do desktop para cada tipo.
    var icone: String {
        ["Dinheiro", "Pix", "CartaoDeCredito", "CartaoDeDebito", "Boleto", "Transferencia"].contains(tipo) ? "meio-\(tipo)" : "meio-Outros"
    }
}

/// Os pagamentos, um por linha, e quanto falta. Lançar acontece na janela de pagamento (meio, depois valor).
struct SecaoDePagamento: View {
    let passo: Int
    let titulo: String
    let caminhoDosMeios: String
    let total: Int
    /// Sinal de encomenda: o que faltar fica a receber.
    var restanteFicaAReceber = false
    @Binding var pagamentos: [PagamentoLancado]
    let desfazer: Desfazer

    @State private var lancando = false

    private var restante: Int { total - pagamentos.pago }

    var body: some View {
        Secao(passo: passo, titulo: titulo, icone: "icone-cartao",
              pronto: total > 0 && (restante == 0 || (restanteFicaAReceber && restante >= 0))) {
            ForEach(pagamentos) { pagamento in
                HStack(spacing: 10) {
                    Icone(pagamento.meio.icone).foregroundStyle(.tint)
                    VStack(alignment: .leading) {
                        Text(pagamento.meio.nome).font(.body.weight(.medium))
                        if pagamento.meio.aceitaParcelas {
                            Text(pagamento.parcelas > 1 ? "\(pagamento.parcelas)×" : "À vista").font(.caption).foregroundStyle(Color.suave)
                        }
                    }
                    Spacer()
                    Text(Dinheiro.formatar(centavos: pagamento.centavos)).font(.body.weight(.semibold))
                    Button { remover(pagamento) } label: {
                        Icone("icone-fechar", tamanho: 18).frame(width: 44, height: 44).contentShape(.rect)
                    }
                    .buttonStyle(.plain)
                    .accessibilityLabel("Remover o pagamento \(pagamento.meio.nome)")
                }
            }
            if total <= 0 {
                Text("Adicione um produto para informar o pagamento.").font(.subheadline).foregroundStyle(Color.suave)
            } else {
                situacao
                if restante > 0 {
                    Button { lancando = true } label: {
                        Label { Text("Adicionar pagamento") } icon: { Icone("icone-mais", tamanho: 18) }
                            .font(.body.weight(.semibold))
                            .frame(maxWidth: .infinity, minHeight: 50)
                            .background(Color.fundo, in: .rect(cornerRadius: 12))
                    }
                    .buttonStyle(.plain)
                    .foregroundStyle(.tint)
                }
            }
        }
        .animation(.easeOut(duration: 0.2), value: pagamentos.count)
        .sheet(isPresented: $lancando) {
            JanelaDePagamento(caminhoDosMeios: caminhoDosMeios, restante: restante) { pagamentos.append($0) }
        }
    }

    private var situacao: some View {
        let (texto, cor): (String, Color) =
            if restante == 0 { ("Pago por inteiro", .green) }
            else if restante < 0 { ("Sobra \(Dinheiro.formatar(centavos: -restante))", .red) }
            else if restanteFicaAReceber { ("Fica a receber \(Dinheiro.formatar(centavos: restante))", .suave) }
            else { ("Falta \(Dinheiro.formatar(centavos: restante))", .orange) }
        return Text(texto).font(.subheadline.weight(.semibold)).foregroundStyle(cor)
    }

    private func remover(_ pagamento: PagamentoLancado) {
        guard let i = pagamentos.firstIndex(where: { $0.id == pagamento.id }) else { return }
        pagamentos.remove(at: i)
        desfazer.oferecer("Pagamento em \(pagamento.meio.nome) removido.") {
            pagamentos.insert(pagamento, at: min(i, pagamentos.count))
        }
    }
}

struct JanelaDePagamento: View {
    let caminhoDosMeios: String
    let restante: Int
    let lancar: (PagamentoLancado) -> Void

    @Environment(\.dismiss) private var fechar
    @Environment(\.repositorio) private var repositorio
    @Environment(ModeloDaSessao.self) private var modelo
    @State private var meios: [MeioDePagamento] = []
    @State private var meio: MeioDePagamento?
    @State private var centavos = 0
    @State private var parcelas = 1

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 16) {
                    Text("Como o cliente está pagando?").font(.headline)
                    LazyVGrid(columns: [GridItem(.adaptive(minimum: 140), spacing: 10)], spacing: 10) {
                        ForEach(meios) { opcao in
                            Button { meio = opcao } label: {
                                VStack(spacing: 8) {
                                    Icone(opcao.icone, tamanho: 28)
                                    Text(opcao.nome).font(.subheadline.weight(.medium)).multilineTextAlignment(.center)
                                }
                                .foregroundStyle(meio == opcao ? Color.white : Color.texto)
                                .frame(maxWidth: .infinity, minHeight: 84)
                                .background(meio == opcao ? Modulo.inicio.cor : Color.cartao, in: .rect(cornerRadius: 14))
                            }
                            .buttonStyle(Afundar())
                            .accessibilityAddTraits(meio == opcao ? .isSelected : [])
                        }
                    }
                    if let meio {
                        CampoDeValor(titulo: "Valor", centavos: $centavos)
                        if meio.aceitaParcelas {
                            Stepper("Parcelas: \(parcelas)×", value: $parcelas, in: 1...24)
                        }
                        Button {
                            lancar(PagamentoLancado(meio: meio, centavos: centavos, parcelas: parcelas))
                            fechar()
                        } label: {
                            Label("Lançar \(Dinheiro.formatar(centavos: centavos))", systemImage: "checkmark")
                                .font(.headline)
                                .foregroundStyle(.white)
                                .frame(maxWidth: .infinity, minHeight: 52)
                                .background(Modulo.inicio.cor, in: .rect(cornerRadius: 14))
                        }
                        .buttonStyle(.plain)
                        .disabled(centavos <= 0)
                    }
                }
                .foregroundStyle(Color.texto)
                .padding(16)
            }
            .background(Color.fundo.ignoresSafeArea())
            .navigationTitle("Pagamento")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Voltar") { fechar() } }
            }
        }
        .presentationDetents([.medium, .large])
        .task {
            centavos = restante
            await modelo.executar {
                let pagina: Pagina<MeioDePagamento> = try await repositorio.pagina(caminhoDosMeios, tamanho: 100, ordenar: "nome:asc",
                                                                                   filtros: ["ativo:true"])
                meios = pagina.itens
            }
        }
    }
}
