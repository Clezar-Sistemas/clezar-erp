import Nucleo
import SwiftUI

struct NovaVendaView: View {
    let gravada: (RegistroGravado) -> Void

    @Environment(\.fecharLancamento) private var fechar
    @Environment(\.telaAmpla) private var ampla
    @Environment(\.repositorio) private var repositorio
    @Environment(ModeloDaSessao.self) private var modelo
    @State private var cliente: Pessoa?
    @State private var escolhendoCliente = false
    @State private var carrinho = Carrinho()
    @State private var desconto = 0
    @State private var pagamentos: [PagamentoLancado] = []
    @State private var observacao = ""
    @State private var passo = 0
    @State private var data = Date.now
    @State private var meio: MeioDePagamento?
    @State private var parcelas = 1
    /// Pagamento em mais de um meio: aí cada parte é lançada com o seu valor.
    @State private var dividido = false
    @State private var desfazer = Desfazer()
    @State private var gravando = false
    @State private var chave = ChaveDeEnvio()

    private var total: Int { max(carrinho.total - desconto, 0) }

    var body: some View {
        Group {
            if ampla { formularioAmplo } else { fluxo }
        }
        .sheet(isPresented: $escolhendoCliente) {
            SeletorDePessoa(titulo: "Cliente", caminho: "api/vendas/clientes", permiteCriar: true) { cliente = $0 }
        }
        .avisos(Bindable(modelo).aviso)
    }

    private var temDados: Bool { !carrinho.vazio || cliente != nil }

    private var formularioAmplo: some View {
        FormularioPadrao(titulo: "Nova venda", modulo: .vendas, pecas: carrinho.pecas, total: total,
                         acao: "Registrar venda", motivo: motivo, gravando: gravando, temDados: temDados,
                         desfazer: desfazer, gravar: { Task { await gravar() } }) {
            EmptyView()
        } principal: {
            SecaoDeItens(carrinho: $carrinho, desfazer: desfazer)
        } depois: {
            dadosDaVenda
            ResumoDoLancamento(pecas: carrinho.pecas, total: total) {
                CampoDeValor(titulo: "Desconto", centavos: $desconto)
            }
            pagamentoDividido
        }
    }

    private var dadosDaVenda: some View {
        Secao(titulo: "Venda", icone: "icone-usuario") {
            LinhaDeEscolha(texto: cliente?.nome ?? "Consumidor", detalhe: cliente == nil ? "Cliente (opcional)" : "Cliente") {
                escolhendoCliente = true
            }
            TextField("Observação (opcional)", text: $observacao, axis: .vertical)
                .lineLimit(3...)
                .padding(12)
                .background(Color.campo, in: .rect(cornerRadius: 12))
        }
    }

    private var pagamentoDividido: some View {
        SecaoDePagamento(titulo: "Pagamento", caminhoDosMeios: "api/vendas/meios-de-pagamento", total: total,
                         pagamentos: $pagamentos, desfazer: desfazer)
    }

    /// No iPad a venda sempre soma os pagamentos lançados; no celular, um meio só paga o total.
    private var emPartes: Bool { ampla || dividido }

    private var pago: Int { emPartes ? pagamentos.pago : (meio == nil ? 0 : total) }

    private var motivo: String? {
        if !emPartes && meio == nil && !carrinho.vazio && total > 0 { return "Escolha como vai pagar." }
        return Lancamento.motivoDaVenda(carrinho, total: total, pago: pago)
    }

    private var botao: BotaoDoPasso {
        if passo == 0 {
            let pecas = carrinho.pecas == 1 ? "1 peça" : "\(carrinho.pecas) peças"
            return BotaoDoPasso(titulo: "\(pecas) · \(Dinheiro.formatar(centavos: carrinho.total))",
                                motivo: carrinho.vazio ? "Toque no tamanho para somar a peça." : nil) {
                withAnimation(.rapida) { passo = 1 }
            }
        }
        let onde = emPartes ? "" : meio.map { " · \($0.nome)" } ?? ""
        return BotaoDoPasso(titulo: "Registrar venda\(onde)", icone: "checkmark", motivo: motivo) {
            Task { await gravar() }
        }
    }

    private var fluxo: some View {
        FluxoDeLancamento(titulo: passo == 0 ? "Nova venda" : "Finalizar", modulo: .vendas, passo: $passo,
                          temDados: temDados, gravando: gravando, desfazer: desfazer, botao: botao) {
            if passo == 0 { PassoDePecas(carrinho: $carrinho) } else { finalizar }
        }
    }

    private var finalizar: some View {
        ScrollView {
            VStack(spacing: 12) {
                ItensDoCarrinho(carrinho: $carrinho, desfazer: desfazer)
                GrupoDeCampos {
                    HStack {
                        Label("Cliente", systemImage: "person")
                        Spacer()
                        Button(cliente?.nome ?? "Consumidor") { escolhendoCliente = true }.lineLimit(1)
                        if cliente != nil {
                            Button("Tirar cliente", systemImage: "xmark.circle.fill") { cliente = nil }
                                .labelStyle(.iconOnly).foregroundStyle(Color.suave)
                        }
                    }
                    .frame(minHeight: 52)
                    Divider()
                    CampoDeData(titulo: "Data", data: $data, ate: .now)
                    Divider()
                    CampoDeValor(titulo: "Desconto", centavos: $desconto).frame(minHeight: 52)
                    Divider()
                    CampoDeObservacao(texto: $observacao)
                }
                HStack(alignment: .firstTextBaseline) {
                    Text("Total").foregroundStyle(Color.suave)
                    Spacer()
                    Text(Dinheiro.formatar(centavos: total))
                        .font(.largeTitle.weight(.bold))
                        .foregroundStyle(Color.texto)
                        .contentTransition(.numericText())
                }
                .padding(.horizontal, 4)
                if dividido {
                    pagamentoDividido
                } else {
                    EscolhaDeMeio(caminho: "api/vendas/meios-de-pagamento", meio: $meio, parcelas: $parcelas)
                        .padding(12)
                        .background(Color.cartao, in: .rect(cornerRadius: 16))
                }
                Button(dividido ? "Pagar com um meio só" : "Dividir o pagamento") {
                    dividido.toggle()
                    pagamentos = []
                }
                .font(.subheadline)
                .frame(minHeight: 44)
            }
            .padding(16)
        }
    }

    private func gravar() async {
        gravando = true
        defer { gravando = false }
        let lancados = emPartes ? pagamentos.map(\.novo)
            : meio.map { [PagamentoNovo(meio: $0, centavos: total, parcelas: parcelas)] } ?? []
        let venda = VendaNova(clienteId: cliente?.id, data: MesDoCalendario.hoje(data), carrinho: carrinho,
                              desconto: desconto, pagamentos: lancados, observacao: observacao)
        if await modelo.executar({
            gravada(try await repositorio.criar("api/vendas", venda, chave: chave.para(venda)))
        }) {
            fechar()
        }
    }
}
