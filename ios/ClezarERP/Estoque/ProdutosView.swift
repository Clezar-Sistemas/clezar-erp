import Nucleo
import SwiftUI

struct ProdutosView: View {
    @State private var porTamanho = false

    var body: some View {
        // Tocar na aba de novo alterna entre a lista e a consulta por tamanho.
        PilhaDaAba(aoTocarDeNovo: { withAnimation(.rapida) { porTamanho.toggle() } }) { ListaDeProdutos(porTamanho: $porTamanho) }
            .tint(Modulo.estoque.tinta)
    }
}

struct ListaDeProdutos: View {
    @Binding var porTamanho: Bool
    @State private var busca = ""
    @Environment(\.telaAmpla) private var ampla
    @State private var criando = false
    @State private var recarga = 0
    @State private var ordem = OrdemDosProdutos.nome
    @State private var saldos: [UUID: Int] = [:]
    @Environment(\.repositorio) private var repositorio
    @Environment(\.revisao) private var revisao
    @Environment(ModeloDaSessao.self) private var modelo

    var body: some View {
        Group {
            if porTamanho { PorTamanhoView { titulo } } else { lista }
        }
        .sheet(isPresented: $criando) { FormularioDeProduto { recarga += 1 } }
        // O que rola para cima some antes do relógio, sem faixa cortando o degradê.
        .clipped()
        .background(FundoDoModulo(modulo: .estoque))
        .navigationTitle("Produtos")
        .navigationBarTitleDisplayMode(.inline)
    }

    /// Título e a troca entre a lista completa e a consulta por tamanho.
    private var titulo: some View {
        VStack(spacing: 12) {
            if !ampla {
                HStack {
                    TituloDoModulo(modulo: .estoque, icone: "icone-produto", texto: "Produtos")
                    BotaoDeNovo(rotulo: "Novo produto", modulo: .estoque) { criando = true }
                }
                .padding(.top, 10)
                .padding(.horizontal, 6)
            }
            Picker("Visualização", selection: $porTamanho) {
                Text("Todos").tag(false)
                Text("Por tamanho").tag(true)
            }
            .pickerStyle(.segmented)
        }
    }

    private var lista: some View {
        ListaPaginada(caminho: "api/estoque/produtos", ordenar: ordem.rawValue, vazio: "Nenhum produto", busca: busca,
                      cabecalho: {
                          VStack(spacing: 12) {
                              titulo
                              HStack(spacing: 8) {
                                  CampoDeBusca(dica: "Nome ou referência", texto: $busca)
                                  Menu {
                                      Picker("Ordenar", selection: $ordem) {
                                          ForEach(OrdemDosProdutos.allCases, id: \.self) { Text($0.nome).tag($0) }
                                      }
                                  } label: {
                                      Image(systemName: "arrow.up.arrow.down").frame(width: 44, height: 44)
                                  }
                                  .accessibilityLabel("Ordenar")
                              }
                          }
                          .textCase(nil)
                      }) { (p: ProdutoResumo) in
            NavigationLink(value: Destino.produto(id: p.id, nome: p.nome, referencia: p.referencia, varejo: p.precoVarejo, atacado: p.precoAtacado)) {
                HStack(spacing: 12) {
                    FotoDoProduto(endereco: p.imagemUrl)
                    VStack(alignment: .leading, spacing: 3) {
                        Text(p.nome).font(.body.weight(.medium)).foregroundStyle(Color.texto)
                        Text([p.referencia, p.marca, p.colecao].compactMap { $0 }.joined(separator: " · "))
                            .font(.caption).foregroundStyle(Color.suave).lineLimit(1)
                        HStack {
                            Text(Dinheiro.formatar(p.precoVarejo)).font(.body.weight(.semibold)).foregroundStyle(Color.texto)
                            Spacer(minLength: 8)
                            if let saldo = saldos[p.id] {
                                Text("\(saldo) un.")
                                    .font(.subheadline.weight(.medium))
                                    .foregroundStyle(saldo > 0 ? Color.suave : .red)
                                    .accessibilityLabel("\(saldo) em estoque")
                            }
                        }
                    }
                }
            }
        }
        .contentMargins(.top, 0, for: .scrollContent)
        .id("\(recarga)|\(ordem.rawValue)")
        .task(id: "\(busca)|\(recarga)|\(revisao)") { await buscarSaldos() }
    }
}

extension ListaDeProdutos {
    /// O saldo vem de outra consulta, com a mesma busca, e é casado pelo produto.
    private func buscarSaldos() async {
        if !busca.isEmpty { try? await Task.sleep(for: .milliseconds(300)) }
        guard !Task.isCancelled else { return }
        await modelo.executar {
            var achados: [UUID: Int] = [:]
            for numero in 1...10 {
                let pagina: Pagina<SaldoDoProduto> = try await repositorio.pagina("api/estoque/saldos", pagina: numero,
                                                                                   tamanho: 100, busca: busca)
                for saldo in pagina.itens { achados[saldo.produtoId] = saldo.total }
                if achados.count >= pagina.total || pagina.itens.isEmpty { break }
            }
            saldos = achados
        }
    }
}

enum OrdemDosProdutos: String, CaseIterable {
    case nome = "nome:asc"
    case referencia = "referencia:asc"
    case recentes = "criadoEm:desc"
    case maiorPreco = "precoVarejo:desc"
    case menorPreco = "precoVarejo:asc"

    var nome: String {
        switch self {
        case .nome: "Nome"
        case .referencia: "Referência"
        case .recentes: "Mais novos"
        case .maiorPreco: "Maior preço"
        case .menorPreco: "Menor preço"
        }
    }
}
