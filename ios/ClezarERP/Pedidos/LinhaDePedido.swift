import SwiftUI

/// Uma venda, encomenda ou ficha: no iPad é uma linha de tabela; no iPhone, duas linhas com o selo.
struct LinhaDePedido: View {
    let numero: String
    let data: String
    let pessoa: String
    let pecas: Int
    let total: String
    let selo: String
    let tom: Color

    @Environment(\.telaAmpla) private var ampla

    var body: some View {
        if ampla {
            ColunasDoPedido {
                Text(numero)
                Text(data)
                Text(pessoa).fontWeight(.medium)
                Text("\(pecas)")
                Text(total).fontWeight(.semibold)
                Selo(texto: selo, tom: tom)
            }
            .font(.subheadline)
            .foregroundStyle(Color.texto)
            .frame(minHeight: 44)
        } else {
            HStack(spacing: 12) {
                VStack(alignment: .leading, spacing: 4) {
                    Text(pessoa).font(.body.weight(.medium)).foregroundStyle(Color.texto)
                    Text("\(numero) · \(data) · \(pecas) pç").font(.caption).foregroundStyle(Color.suave)
                }
                Spacer()
                VStack(alignment: .trailing, spacing: 4) {
                    Text(total).font(.callout.weight(.semibold)).foregroundStyle(Color.texto)
                    Selo(texto: selo, tom: tom)
                }
            }
        }
    }
}

/// As larguras das colunas, iguais no cabeçalho e nas linhas.
struct ColunasDoPedido<N: View, D: View, P: View, Q: View, T: View, S: View>: View {
    @ViewBuilder let conteudo: TupleView<(N, D, P, Q, T, S)>

    var body: some View {
        let (numero, data, pessoa, pecas, total, selo) = conteudo.value
        HStack(spacing: 8) {
            numero.frame(width: 92, alignment: .leading)
            data.frame(width: 84, alignment: .leading)
            pessoa.frame(maxWidth: .infinity, alignment: .leading)
            pecas.frame(width: 50, alignment: .trailing)
            total.frame(width: 100, alignment: .trailing)
            selo.frame(width: 134, alignment: .leading)
        }
        .lineLimit(1)
    }
}
