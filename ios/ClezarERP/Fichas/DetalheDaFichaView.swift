import Nucleo
import SwiftUI

struct DetalheDaFichaView: View {
    let id: UUID

    var body: some View {
        Carregado(caminho: "api/fichas/\(id)") { (f: FichaDetalhe) in
            List {
                Section("Ficha") {
                    LabeledContent("Revendedor", value: f.revendedor)
                    LabeledContent("Envio", value: Datas.formatar(f.dataDeEnvio))
                    LabeledContent("Acertar até", value: Datas.formatar(f.prazoDeAcerto))
                    LabeledContent("Comissão", value: "\(f.comissaoPercentual.formatted())%")
                    LabeledContent("Situação", value: f.status)
                    if let observacao = f.observacao { Text(observacao) }
                }
                Section("Itens") {
                    ForEach(f.itens) { item in
                        LinhaDeRegistro(titulo: item.produto,
                                        subtitulo: "Tam. \(item.tamanho) · \(item.enviada) enviadas, \(item.vendida) vendidas, \(item.devolvida) devolvidas",
                                        valor: "\(item.saldo) em poder")
                    }
                }
                Section("Em poder do revendedor") {
                    LabeledContent("Peças", value: "\(f.emPoder)")
                    LabeledContent("Valor", value: Dinheiro.formatar(f.valorEmPoder))
                }
            }
            .navigationTitle(f.referencia)
            .cancelavel(.fichas, id: id, situacao: f.status)
        }
        .scrollContentBackground(.hidden)
        .background(Color.fundo.ignoresSafeArea())
    }
}
