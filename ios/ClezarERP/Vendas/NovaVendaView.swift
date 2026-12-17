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
    @State private var desfazer = Desfazer()
    @State private var gravando = false
    @State private var chave = ChaveDeEnvio()

    private var total: Int { max(carrinho.total - desconto, 0) }

    var body: some View {
        FormularioPadrao(titulo: "Nova venda", modulo: .vendas, pecas: carrinho.pecas, total: total,
                         acao: "Registrar venda",
                         motivo: Lancamento.motivoDaVenda(carrinho, total: total, pago: pagamentos.pago),
                         gravando: gravando, temDados: !carrinho.vazio || cliente != nil, desfazer: desfazer,
                         gravar: { Task { await gravar() } }) {
            EmptyView()
        } principal: {
            SecaoDeItens(passo: 1, carrinho: $carrinho, desfazer: desfazer)
        } depois: {
            if ampla {
                dadosDaVenda
                ResumoDoLancamento(pecas: carrinho.pecas, total: total) {
                    CampoDeValor(titulo: "Desconto", centavos: $desconto)
                }
                pagamento
            } else {
                pagamento
                dadosDaVenda
            }
        }
        .sheet(isPresented: $escolhendoCliente) {
            SeletorDePessoa(titulo: "Cliente", caminho: "api/vendas/clientes", permiteCriar: true) { cliente = $0 }
        }
        .avisos(Bindable(modelo).aviso)
    }

    private var pagamento: some View {
        SecaoDePagamento(passo: 2, titulo: "Pagamento", caminhoDosMeios: "api/vendas/meios-de-pagamento", total: total,
                         pagamentos: $pagamentos, desfazer: desfazer)
    }

    private var dadosDaVenda: some View {
        Secao(titulo: "Venda", icone: "icone-usuario") {
            LinhaDeEscolha(texto: cliente?.nome ?? "Consumidor", detalhe: cliente == nil ? "Cliente (opcional)" : "Cliente") {
                escolhendoCliente = true
            }
            if let atual = cliente {
                Button("Tirar cliente", systemImage: "xmark") {
                    cliente = nil
                    desfazer.oferecer("\(atual.nome) removido da venda.") { cliente = atual }
                }
                .frame(minHeight: 44)
            }
            if !ampla { CampoDeValor(titulo: "Desconto", centavos: $desconto) }
            TextField("Observação (opcional)", text: $observacao, axis: .vertical)
                .lineLimit(ampla ? 3... : 1...)
                .padding(12)
                .background(Color.campo, in: .rect(cornerRadius: 12))
        }
    }

    private func gravar() async {
        gravando = true
        defer { gravando = false }
        let venda = VendaNova(clienteId: cliente?.id, data: MesDoCalendario.hoje(), carrinho: carrinho,
                              desconto: desconto, pagamentos: pagamentos.map(\.novo), observacao: observacao)
        if await modelo.executar({
            gravada(try await repositorio.criar("api/vendas", venda, chave: chave.para(venda)))
        }) {
            fechar()
        }
    }
}
