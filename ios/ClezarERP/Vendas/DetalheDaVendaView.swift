import Nucleo
import SwiftUI

struct DetalheDaVendaView: View {
    let id: UUID

    var body: some View {
        Carregado(caminho: "api/vendas/\(id)") { (v: VendaDetalhe) in
            List {
                Section("Venda") {
                    LabeledContent("Cliente", value: v.pessoa)
                    LabeledContent("Data", value: Datas.formatar(v.data))
                    LabeledContent("Situação", value: v.status)
                    if let observacao = v.observacao { Text(observacao) }
                }
                Section("Itens") {
                    ForEach(v.itens) { item in
                        LinhaDeRegistro(titulo: item.produto, subtitulo: "Tam. \(item.tamanho) · \(item.quantidade) pç",
                                        valor: Dinheiro.formatar(item.total))
                    }
                }
                Section("Pagamento") {
                    ForEach(Array(v.pagamentos.enumerated()), id: \.offset) { _, p in
                        LinhaDeRegistro(titulo: p.meio ?? "A receber",
                                        subtitulo: "\(p.parcela)/\(p.totalDeParcelas) · vence \(Datas.formatar(p.vencimento))",
                                        valor: Dinheiro.formatar(p.valor), selo: p.status)
                    }
                    if v.desconto > 0 { LabeledContent("Desconto", value: Dinheiro.formatar(v.desconto)) }
                    LabeledContent("Total", value: Dinheiro.formatar(v.total))
                }
            }
            .navigationTitle(v.referencia)
            .cancelavel(.vendas, id: id, situacao: v.status)
        }
        .scrollContentBackground(.hidden)
        .background(Color.fundo.ignoresSafeArea())
    }
}
