import Nucleo
import SwiftUI

/// Um produto e os tamanhos dele: cada toque soma uma peça.
struct ProdutoComTamanhos: View {
    let produto: ProdutoParaVenda
    @Binding var carrinho: Carrinho

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            LinhaDeRegistro(titulo: produto.nome, subtitulo: produto.referencia,
                            valor: produto.tamanhos.first.map { Dinheiro.formatar(carrinho.preco($0)) })
                .environment(\.telaAmpla, false)
            ScrollView(.horizontal, showsIndicators: false) {
                HStack(spacing: 8) {
                    ForEach(produto.tamanhos) { botao(produto, $0) }
                }
            }
        }
    }

    private func botao(_ produto: ProdutoParaVenda, _ tamanho: ProdutoParaVenda.Tamanho) -> some View {
        let escolhidas = carrinho.quantidade(do: tamanho.skuId)
        return Button {
            carrinho.adicionar(produto, tamanho)
        } label: {
            VStack(spacing: 2) {
                Text(tamanho.tamanho).font(.callout.weight(.semibold))
                Text(escolhidas > 0 ? "+\(escolhidas)" : "\(tamanho.disponivel) disp.").font(.caption2)
            }
            .foregroundStyle(escolhidas > 0 ? Color.primariaTexto : Color.texto)
            .frame(minWidth: 52, minHeight: 46)
            .background(escolhidas > 0 ? Color.primaria : Color.fundo, in: .rect(cornerRadius: 10))
        }
        .buttonStyle(.plain)
        .sensoryFeedback(.selection, trigger: escolhidas)
    }
}

/// Busca o produto e toca no tamanho para somar uma peça.
struct SeletorDeProdutos: View {
    @Binding var carrinho: Carrinho

    @Environment(\.dismiss) private var fechar
    @Environment(\.repositorio) private var repositorio
    @Environment(ModeloDaSessao.self) private var modelo
    @State private var busca = ""
    @State private var produtos: [ProdutoParaVenda] = []
    @State private var buscando = true

    var body: some View {
        NavigationStack {
            List(produtos) { produto in
                ProdutoComTamanhos(produto: produto, carrinho: $carrinho)
                    .listRowBackground(Color.cartao)
            }
            .scrollContentBackground(.hidden)
            .background(Color.fundo.ignoresSafeArea())
            .overlay {
                if buscando && produtos.isEmpty {
                    ProgressView()
                } else if produtos.isEmpty {
                    ContentUnavailableView("Nenhum produto", systemImage: "hanger")
                }
            }
            .navigationTitle("Adicionar produto")
            .navigationBarTitleDisplayMode(.inline)
            .searchable(text: $busca, placement: .navigationBarDrawer(displayMode: .always), prompt: "Nome ou referência")
            .toolbar {
                ToolbarItem(placement: .confirmationAction) {
                    Button(carrinho.vazio ? "Fechar" : "Pronto (\(carrinho.pecas))") { fechar() }
                }
            }
            .task(id: busca) {
                if !busca.isEmpty { try? await Task.sleep(for: .milliseconds(300)) }
                guard !Task.isCancelled else { return }
                buscando = true
                defer { buscando = false }
                await modelo.executar {
                    produtos = try await repositorio.obter("api/vendas/produtos", [URLQueryItem(name: "busca", value: busca)])
                }
            }
        }
    }
}
