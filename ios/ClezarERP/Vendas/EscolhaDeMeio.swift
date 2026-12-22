import Nucleo
import SwiftUI

/// Os meios de pagamento à vista, um toque cada; parcelas só aparecem em quem aceita.
struct EscolhaDeMeio: View {
    let caminho: String
    @Binding var meio: MeioDePagamento?
    @Binding var parcelas: Int
    /// Sinal opcional: tocar de novo no meio marcado desmarca.
    var opcional = false

    @Environment(\.repositorio) private var repositorio
    @Environment(ModeloDaSessao.self) private var modelo
    @State private var meios: [MeioDePagamento] = []

    var body: some View {
        VStack(spacing: 8) {
            LazyVGrid(columns: [GridItem(.flexible(), spacing: 8), GridItem(.flexible())], spacing: 8) {
                ForEach(meios) { opcao in
                    Button {
                        meio = opcional && meio == opcao ? nil : opcao
                        parcelas = 1
                    } label: {
                        Label { Text(opcao.nome).lineLimit(1).minimumScaleFactor(0.8) } icon: { Icone(opcao.icone, tamanho: 20) }
                    }
                    .buttonStyle(Ficha(marcada: meio == opcao))
                    .accessibilityAddTraits(meio == opcao ? .isSelected : [])
                }
            }
            if meio?.aceitaParcelas == true {
                HStack {
                    Text("Parcelas").font(.subheadline)
                    Spacer()
                    Picker("Parcelas", selection: $parcelas) {
                        ForEach(1...24, id: \.self) { Text($0 == 1 ? "À vista" : "\($0)×").tag($0) }
                    }
                }
                .frame(minHeight: 44)
            }
        }
        .task {
            await modelo.executar {
                let pagina: Pagina<MeioDePagamento> = try await repositorio.pagina(caminho, tamanho: 100, ordenar: "nome:asc",
                                                                                   filtros: ["ativo:true"])
                meios = pagina.itens
            }
        }
    }
}
