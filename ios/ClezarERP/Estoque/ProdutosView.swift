import Nucleo
import SwiftUI

struct ProdutosView: View {
    var body: some View {
        PilhaDaAba { ListaDeProdutos() }
            .tint(Modulo.estoque.tinta)
    }
}

struct ListaDeProdutos: View {
    @State private var busca = ""
    @Environment(\.telaAmpla) private var ampla
    @State private var criando = false
    @State private var recarga = 0

    var body: some View {
        ListaPaginada(caminho: "api/estoque/produtos", ordenar: "nome:asc", vazio: "Nenhum produto", busca: busca,
                      cabecalho: {
                          VStack(spacing: 12) {
                              if !ampla {
                                  HStack {
                                      TituloDoModulo(modulo: .estoque, icone: "icone-produto", texto: "Produtos")
                                      BotaoDeNovo(rotulo: "Novo produto", modulo: .estoque) { criando = true }
                                  }
                                  .padding(.top, 10)
                                  .padding(.horizontal, 6)
                              }
                              CampoDeBusca(dica: "Nome ou referência", texto: $busca)
                          }
                          .textCase(nil)
                      }) { (p: ProdutoResumo) in
            NavigationLink(value: Destino.produto(id: p.id, nome: p.nome, referencia: p.referencia, varejo: p.precoVarejo, atacado: p.precoAtacado)) {
                LinhaDeRegistro(titulo: p.nome, subtitulo: [p.referencia, p.marca, p.colecao].compactMap { $0 }.joined(separator: " · "),
                                valor: Dinheiro.formatar(p.precoVarejo))
            }
        }
        .contentMargins(.top, 0, for: .scrollContent)
        .id(recarga)
        .sheet(isPresented: $criando) { NovoProdutoView { recarga += 1 } }
        // O que rola para cima some antes do relógio, sem faixa cortando o degradê.
        .clipped()
        .background(FundoDoModulo(modulo: .estoque))
        .navigationTitle("Produtos")
        .navigationBarTitleDisplayMode(.inline)
    }
}

/// Preços e o saldo de cada tamanho.
struct DetalheDoProdutoView: View {
    let id: UUID
    let nome: String
    let referencia: String
    let varejo: Decimal
    let atacado: Decimal

    var body: some View {
        Carregado(caminho: "api/vendas/produtos", parametros: [URLQueryItem(name: "busca", value: referencia)]) { (achados: [ProdutoParaVenda]) in
            List {
                Section("Preços") {
                    LabeledContent("Varejo", value: Dinheiro.formatar(varejo))
                    LabeledContent("Atacado", value: Dinheiro.formatar(atacado))
                }
                Section("Estoque por tamanho") {
                    ForEach(achados.first { $0.produtoId == id }?.tamanhos ?? []) { t in
                        LabeledContent("Tamanho \(t.tamanho)") {
                            Text(t.reservado > 0 ? "\(t.saldo) (\(t.reservado) reservadas)" : "\(t.saldo)")
                                .foregroundStyle(t.disponivel > 0 ? Color.texto : .red)
                        }
                    }
                }
            }
        }
        .scrollContentBackground(.hidden)
        .background(Color.fundo.ignoresSafeArea())
        .navigationTitle(nome)
    }
}
