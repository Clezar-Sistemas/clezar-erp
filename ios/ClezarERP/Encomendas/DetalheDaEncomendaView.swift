import Nucleo
import SwiftUI

struct DetalheDaEncomendaView: View {
    let id: UUID

    var body: some View {
        Carregado(caminho: "api/encomendas/\(id)") { (e: EncomendaDetalhe) in
            List {
                Section("Encomenda") {
                    LabeledContent("Cliente", value: e.cliente)
                    if let telefone = e.clienteTelefone { LabeledContent("Telefone", value: telefone) }
                    LabeledContent("Pedido", value: Datas.formatar(e.dataDoPedido))
                    LabeledContent("Entrega", value: Datas.formatar(e.previsaoDeEntrega))
                    LabeledContent("Situação", value: e.status)
                    if let observacao = e.observacao { Text(observacao) }
                }
                Section("Itens") {
                    ForEach(e.itens) { item in
                        LinhaDeRegistro(titulo: item.produto,
                                        subtitulo: "Tam. \(item.tamanho) · \(item.solicitada) pedidas, \(item.fabricada) feitas, \(item.entregue) entregues",
                                        valor: Dinheiro.formatar(item.total))
                    }
                }
                Section("Valores") {
                    LabeledContent("Total", value: Dinheiro.formatar(e.total))
                    LabeledContent("Recebido", value: Dinheiro.formatar(e.recebido))
                }
            }
            .navigationTitle(e.referencia)
            .cancelavel(.encomendas, id: id, situacao: e.status)
        }
        .scrollContentBackground(.hidden)
        .background(Color.fundo.ignoresSafeArea())
    }
}
