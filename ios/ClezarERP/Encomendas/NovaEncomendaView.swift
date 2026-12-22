import Nucleo
import SwiftUI

struct NovaEncomendaView: View {
    let gravada: (RegistroGravado) -> Void

    @Environment(\.fecharLancamento) private var fechar
    @Environment(\.telaAmpla) private var ampla
    @Environment(\.repositorio) private var repositorio
    @Environment(ModeloDaSessao.self) private var modelo
    @State private var cliente: Pessoa?
    @State private var escolhendoCliente = false
    @State private var previsao = Calendar.current.date(byAdding: .day, value: 7, to: .now) ?? .now
    @State private var carrinho = Carrinho(separaProducao: true)
    @State private var sinal: [PagamentoLancado] = []
    @State private var observacao = ""
    @State private var passo = 0
    @State private var dataDoPedido = Date.now
    @State private var meio: MeioDePagamento?
    @State private var parcelas = 1
    @State private var valorDoSinal = 0
    @State private var desfazer = Desfazer()
    @State private var gravando = false
    @State private var chave = ChaveDeEnvio()

    var body: some View {
        Group {
            if ampla { formularioAmplo } else { fluxo }
        }
        .sheet(isPresented: $escolhendoCliente) {
            SeletorDePessoa(titulo: "Cliente", caminho: "api/encomendas/clientes", permiteCriar: true) { cliente = $0 }
        }
        .avisos(Bindable(modelo).aviso)
    }

    private var temDados: Bool { !carrinho.vazio || cliente != nil }

    /// No celular o sinal é um meio e um valor; no iPad, a lista de pagamentos.
    private var pagamentos: [PagamentoNovo] {
        if ampla { return sinal.map(\.novo) }
        guard let meio, valorDoSinal > 0 else { return [] }
        return [PagamentoNovo(meio: meio, centavos: valorDoSinal, parcelas: parcelas)]
    }

    private var pago: Int { ampla ? sinal.pago : (meio == nil ? 0 : valorDoSinal) }

    private var motivo: String? {
        if !ampla && meio != nil && valorDoSinal == 0 { return "Informe o valor do sinal ou desmarque o meio." }
        return Lancamento.motivoDaEncomenda(temCliente: cliente != nil, carrinho, sinal: pago)
    }

    private var formularioAmplo: some View {
        FormularioPadrao(titulo: "Nova encomenda", modulo: .encomendas, pecas: carrinho.pecas, total: carrinho.total,
                         acao: "Registrar encomenda", motivo: motivo, gravando: gravando, temDados: temDados,
                         desfazer: desfazer, gravar: { Task { await gravar() } }) {
            Secao(titulo: "Cliente e entrega", icone: "icone-usuario") {
                LinhaDeEscolha(texto: cliente?.nome ?? "Escolher cliente", detalhe: cliente?.telefone) { escolhendoCliente = true }
                CampoDeData(titulo: "Entrega", data: $previsao, de: dataDoPedido)
            }
        } principal: {
            SecaoDeItens(carrinho: $carrinho, desfazer: desfazer, escolheOrigem: true)
        } depois: {
            ResumoDoLancamento(pecas: carrinho.pecas, total: carrinho.total, rotuloDoTotal: "Total da encomenda") { EmptyView() }
            SecaoDePagamento(titulo: "Sinal (opcional)", caminhoDosMeios: "api/encomendas/meios-de-pagamento",
                             total: carrinho.total, restanteFicaAReceber: true, pagamentos: $sinal, desfazer: desfazer)
            Secao(titulo: "Observação (opcional)", icone: "icone-nota") {
                CampoDeObservacao(texto: $observacao)
            }
        }
    }

    private var botao: BotaoDoPasso? {
        switch passo {
        case 0:
            return cliente.map { escolhido in BotaoDoPasso(titulo: "Continuar com \(escolhido.nome)") { irPara(1) } }
        case 1:
            let pecas = carrinho.pecas == 1 ? "1 peça" : "\(carrinho.pecas) peças"
            return BotaoDoPasso(titulo: "\(pecas) · \(Dinheiro.formatar(centavos: carrinho.total))",
                                motivo: carrinho.vazio ? "Toque no tamanho para somar a peça." : nil) { irPara(2) }
        default:
            return BotaoDoPasso(titulo: "Registrar encomenda", icone: "checkmark", motivo: motivo) { Task { await gravar() } }
        }
    }

    private func irPara(_ destino: Int) { withAnimation(.rapida) { passo = destino } }

    private var fluxo: some View {
        FluxoDeLancamento(titulo: ["Cliente", "Peças", "Entrega e sinal"][passo], modulo: .encomendas, passo: $passo,
                          temDados: temDados, gravando: gravando, desfazer: desfazer, botao: botao) {
            switch passo {
            case 0:
                PassoDePessoa(caminho: "api/encomendas/clientes", permiteCriar: true) {
                    cliente = $0
                    irPara(1)
                }
            case 1: PassoDePecas(carrinho: $carrinho)
            default: finalizar
            }
        }
    }

    private var finalizar: some View {
        ScrollView {
            VStack(spacing: 12) {
                ItensDoCarrinho(carrinho: $carrinho, desfazer: desfazer, escolheOrigem: true)
                GrupoDeCampos {
                    HStack {
                        Label("Cliente", systemImage: "person")
                        Spacer()
                        Button(cliente?.nome ?? "Escolher") { escolhendoCliente = true }.lineLimit(1)
                    }
                    .frame(minHeight: 52)
                    Divider()
                    CampoDeData(titulo: "Entrega", data: $previsao, de: dataDoPedido)
                    AtalhosDePrazo(data: $previsao, partida: dataDoPedido, dias: [7, 15, 30])
                    Divider()
                    CampoDeData(titulo: "Data do pedido", data: $dataDoPedido, ate: .now)
                    Divider()
                    CampoDeObservacao(texto: $observacao)
                }
                VStack(alignment: .leading, spacing: 10) {
                    Text("Sinal (opcional)").font(.headline).foregroundStyle(Color.texto)
                    EscolhaDeMeio(caminho: "api/encomendas/meios-de-pagamento", meio: $meio, parcelas: $parcelas, opcional: true)
                    if meio != nil {
                        CampoDeValor(titulo: "Valor do sinal", centavos: $valorDoSinal)
                        HStack(spacing: 8) {
                            Button("Metade") { valorDoSinal = carrinho.total / 2 }.buttonStyle(Ficha(marcada: false))
                            Button("Tudo") { valorDoSinal = carrinho.total }.buttonStyle(Ficha(marcada: false))
                        }
                        Text("Fica a receber \(Dinheiro.formatar(centavos: max(carrinho.total - valorDoSinal, 0)))")
                            .font(.subheadline).foregroundStyle(Color.suave)
                    }
                }
                .padding(14)
                .background(Color.cartao, in: .rect(cornerRadius: 16))
            }
            .padding(16)
        }
    }

    private func gravar() async {
        guard let cliente else { return }
        gravando = true
        defer { gravando = false }
        let entrega = MesDoCalendario.hoje(previsao)
        let encomenda = EncomendaNova(clienteId: cliente.id, dataDoPedido: MesDoCalendario.hoje(dataDoPedido), previsao: entrega,
                                      carrinho: carrinho, pagamentos: pagamentos,
                                      vencimentoDoRestante: pago < carrinho.total ? entrega : nil,
                                      observacao: observacao)
        if await modelo.executar({
            gravada(try await repositorio.criar("api/encomendas", encomenda, chave: chave.para(encomenda)))
        }) {
            fechar()
        }
    }
}
