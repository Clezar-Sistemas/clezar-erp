import Nucleo
import SwiftUI

struct Total: Identifiable {
    let rotulo: String
    let valor: String
    var detalhe = ""
    var tom: Color = .texto
    var id: String { rotulo }
}

/// Os números no alto da listagem do desktop, sobre o que está filtrado.
struct FaixaDeTotais: View {
    let tipo: TipoDePedido
    let busca: String
    let filtros: [String]

    @Environment(\.repositorio) private var repositorio
    @Environment(\.revisao) private var revisao
    @Environment(ModeloDaSessao.self) private var modelo
    @State private var totais: [Total] = []

    var body: some View {
        ScrollView(.horizontal) {
            HStack(alignment: .top, spacing: 32) {
                ForEach(totais) { total in
                    VStack(alignment: .leading, spacing: 2) {
                        Text(total.rotulo).font(.caption).foregroundStyle(Color.suave)
                        HStack(alignment: .firstTextBaseline, spacing: 5) {
                            Text(total.valor).font(.headline).foregroundStyle(total.tom)
                            Text(total.detalhe).font(.caption).foregroundStyle(Color.suave)
                        }
                    }
                    .accessibilityElement(children: .combine)
                }
            }
        }
        .scrollIndicators(.hidden)
        .frame(minHeight: 40)
        .task(id: "\(tipo)|\(busca)|\(filtros)|\(revisao)") {
            if !busca.isEmpty { try? await Task.sleep(for: .milliseconds(300)) }
            guard !Task.isCancelled else { return }
            await modelo.executar { totais = try await buscar() }
        }
    }

    private var parametros: [URLQueryItem] {
        (busca.isEmpty ? [] : [URLQueryItem(name: "busca", value: busca)]) + filtros.map { URLQueryItem(name: "filtro", value: $0) }
    }

    private func buscar() async throws -> [Total] {
        let caminho = "api/\(tipo.caminho)/totais"
        switch tipo {
        case .vendas:
            let t: TotaisDeVendas = try await repositorio.obter(caminho, parametros)
            return [Total(rotulo: "Vendido", valor: Dinheiro.formatar(t.vendido), detalhe: "\(t.vendas) vendas · \(t.pecas) peças"),
                    Total(rotulo: "Cancelado", valor: Dinheiro.formatar(t.cancelado), detalhe: "\(t.canceladas) vendas")]
        case .encomendas:
            let t: TotaisDeEncomendas = try await repositorio.obter(caminho, parametros)
            return [Total(rotulo: "Em andamento", valor: "\(t.emAndamento)"),
                    Total(rotulo: "Atrasadas", valor: "\(t.atrasadas)", tom: t.atrasadas > 0 ? .red : .texto),
                    Total(rotulo: "Próximas do prazo", valor: "\(t.proximas)", tom: t.proximas > 0 ? .orange : .texto),
                    Total(rotulo: "A entregar", valor: Dinheiro.formatar(t.valorAEntregar), detalhe: "\(t.pecasAEntregar) peças")]
        case .fichas:
            let t: TotaisDeFichas = try await repositorio.obter(caminho, parametros)
            return [Total(rotulo: "Em aberto", valor: "\(t.emAberto)"),
                    Total(rotulo: "Atrasadas", valor: "\(t.atrasadas)", tom: t.atrasadas > 0 ? .red : .texto),
                    Total(rotulo: "Em poder", valor: Dinheiro.formatar(t.valorEmPoder), detalhe: "\(t.pecasEmPoder) peças")]
        }
    }
}

private struct TotaisDeVendas: Decodable, Sendable { let vendido: Decimal; let vendas: Int; let pecas: Int; let cancelado: Decimal; let canceladas: Int }
private struct TotaisDeEncomendas: Decodable, Sendable { let emAndamento: Int; let atrasadas: Int; let proximas: Int; let pecasAEntregar: Int; let valorAEntregar: Decimal }
private struct TotaisDeFichas: Decodable, Sendable { let emAberto: Int; let atrasadas: Int; let pecasEmPoder: Int; let valorEmPoder: Decimal }
