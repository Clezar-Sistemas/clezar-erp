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
    @State private var desfazer = Desfazer()
    @State private var gravando = false
    @State private var chave = ChaveDeEnvio()

    var body: some View {
        FormularioPadrao(titulo: "Nova encomenda", modulo: .encomendas, pecas: carrinho.pecas, total: carrinho.total,
                         acao: "Registrar encomenda",
                         motivo: Lancamento.motivoDaEncomenda(temCliente: cliente != nil, carrinho, sinal: sinal.pago),
                         gravando: gravando, temDados: !carrinho.vazio || cliente != nil, desfazer: desfazer,
                         gravar: { Task { await gravar() } }) {
            Secao(passo: 1, titulo: "Cliente e entrega", icone: "icone-usuario", pronto: cliente != nil) {
                LinhaDeEscolha(texto: cliente?.nome ?? "Escolher cliente", detalhe: cliente?.telefone) { escolhendoCliente = true }
                DatePicker("Previsão de entrega", selection: $previsao, in: Date.now..., displayedComponents: .date)
                    .environment(\.locale, Locale(identifier: "pt_BR"))
                    .frame(minHeight: 44)
            }
        } principal: {
            SecaoDeItens(passo: 2, carrinho: $carrinho, desfazer: desfazer, escolheOrigem: true)
        } depois: {
            if ampla { ResumoDoLancamento(pecas: carrinho.pecas, total: carrinho.total, rotuloDoTotal: "Total da encomenda") { EmptyView() } }
            SecaoDePagamento(passo: 3, titulo: "Sinal (opcional)", caminhoDosMeios: "api/encomendas/meios-de-pagamento",
                             total: carrinho.total, restanteFicaAReceber: true, pagamentos: $sinal, desfazer: desfazer)
            Secao(titulo: "Observação (opcional)", icone: "icone-nota") {
                TextField("Cores, detalhes, combinados", text: $observacao, axis: .vertical)
                    .padding(12)
                    .background(Color.campo, in: .rect(cornerRadius: 12))
            }
        }
        .sheet(isPresented: $escolhendoCliente) {
            SeletorDePessoa(titulo: "Cliente", caminho: "api/encomendas/clientes", permiteCriar: true) { cliente = $0 }
        }
        .avisos(Bindable(modelo).aviso)
    }

    private func gravar() async {
        guard let cliente else { return }
        gravando = true
        defer { gravando = false }
        let entrega = MesDoCalendario.hoje(previsao)
        let encomenda = EncomendaNova(clienteId: cliente.id, dataDoPedido: MesDoCalendario.hoje(), previsao: entrega,
                                      carrinho: carrinho, pagamentos: sinal.map(\.novo),
                                      vencimentoDoRestante: sinal.pago < carrinho.total ? entrega : nil,
                                      observacao: observacao)
        if await modelo.executar({
            gravada(try await repositorio.criar("api/encomendas", encomenda, chave: chave.para(encomenda)))
        }) {
            fechar()
        }
    }
}
