import Nucleo
import SwiftUI

/// Um produto e os tamanhos dele: cada toque soma uma peça, e o "−" ao lado desfaz.
struct ProdutoComTamanhos: View {
    let produto: ProdutoParaVenda
    @Binding var carrinho: Carrinho
    var aoArrastar: (Int) -> Void = { _ in }

    private var escolhidas: Int { produto.tamanhos.reduce(0) { $0 + carrinho.quantidade(do: $1.skuId) } }

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            HStack(spacing: 12) {
                FotoDoProduto(endereco: produto.imagemUrl, lado: 64)
                VStack(alignment: .leading, spacing: 2) {
                    Text(produto.nome).font(.body.weight(.medium)).fixedSize(horizontal: false, vertical: true)
                    Text(produto.referencia).font(.caption).foregroundStyle(Color.suave)
                }
                Spacer(minLength: 4)
                VStack(alignment: .trailing, spacing: 2) {
                    Text(produto.tamanhos.first.map { Dinheiro.formatar(carrinho.preco($0)) } ?? "").font(.body.weight(.semibold))
                    if escolhidas > 0 { Text("×\(escolhidas)").font(.subheadline.weight(.bold)).foregroundStyle(.tint) }
                }
            }
            .foregroundStyle(Color.texto)
            .contentShape(.rect)
            // Só no alto do produto: os tamanhos já rolam de lado.
            .arrastarParaOLado(aoArrastar)
            ScrollView(.horizontal, showsIndicators: false) {
                HStack(spacing: 8) {
                    ForEach(produto.tamanhos) { botao($0) }
                }
            }
        }
    }

    private func botao(_ tamanho: ProdutoParaVenda.Tamanho) -> some View {
        let quantas = carrinho.quantidade(do: tamanho.skuId)
        return HStack(spacing: 0) {
            if quantas > 0 {
                Button { carrinho.tirar(do: tamanho.skuId) } label: {
                    Image(systemName: "minus").font(.headline).frame(width: 44, height: 50).contentShape(.rect)
                }
                .buttonStyle(.borderless)
                .accessibilityLabel("Tirar uma do tamanho \(tamanho.tamanho)")
                Color.white.opacity(0.35).frame(width: 1, height: 30)
            }
            Button { carrinho.adicionar(produto, tamanho) } label: {
                VStack(spacing: 2) {
                    Text(tamanho.tamanho).font(.callout.weight(.semibold))
                    Text(quantas > 0 ? "×\(quantas)" : "\(tamanho.disponivel) disp.").font(.caption2)
                }
                .padding(.horizontal, 8)
                .frame(minWidth: 52, minHeight: 50)
                .contentShape(.rect)
            }
            .buttonStyle(.borderless)
        }
        .foregroundStyle(quantas > 0 ? Color.primariaTexto : Color.texto)
        .background(quantas > 0 ? Color.primaria : Color.fundo, in: .rect(cornerRadius: 10))
        .animation(.rapida, value: quantas)
        .sensoryFeedback(.selection, trigger: quantas)
    }
}

/// Busca o produto e toca no tamanho para somar uma peça.
struct PassoDePecas: View {
    @Binding var carrinho: Carrinho

    @Environment(\.repositorio) private var repositorio
    @Environment(ModeloDaSessao.self) private var modelo
    @State private var colecoes: [Opcao] = []
    @State private var colecao: UUID?
    @State private var busca = ""
    @State private var produtos: [ProdutoParaVenda] = []
    @State private var buscando = true

    private var opcoes: [(valor: UUID?, nome: String)] {
        [(nil, "Todos")] + colecoes.map { ($0.id, $0.nome) }
    }

    private func passar(_ lado: Int) {
        guard let atual = opcoes.firstIndex(where: { $0.valor == colecao }), opcoes.indices.contains(atual + lado) else { return }
        withAnimation(.rapida) { colecao = opcoes[atual + lado].valor }
    }

    var body: some View {
        VStack(spacing: 0) {
            CampoDeBusca(dica: "Nome ou referência", texto: $busca)
                .padding(.horizontal, 16)
                .padding(.vertical, 10)
            if !colecoes.isEmpty {
                Abas(opcoes: opcoes, escolhida: $colecao)
                    .padding(.horizontal, 16)
                    .padding(.bottom, 10)
            }
            List(produtos) { produto in
                ProdutoComTamanhos(produto: produto, carrinho: $carrinho, aoArrastar: passar)
                    .listRowBackground(Color.cartao)
            }
            .scrollContentBackground(.hidden)
            .contentMargins(.top, 0, for: .scrollContent)
            .overlay {
                if buscando && produtos.isEmpty {
                    ProgressView()
                } else if produtos.isEmpty {
                    ContentUnavailableView("Nenhum produto", systemImage: "hanger")
                }
            }
        }
        .task(id: "\(busca)|\(colecao?.uuidString ?? "")") {
            if !busca.isEmpty { try? await Task.sleep(for: .milliseconds(300)) }
            guard !Task.isCancelled else { return }
            buscando = true
            defer { buscando = false }
            await modelo.executar {
                var parametros = [URLQueryItem(name: "busca", value: busca)]
                if let colecao { parametros.append(URLQueryItem(name: "colecaoId", value: colecao.uuidString)) }
                produtos = try await repositorio.obter("api/vendas/produtos", parametros)
                // As abas só aparecem quando há produto em coleção (e o servidor já as informa).
                if colecoes.isEmpty, produtos.contains(where: { $0.colecaoId != nil }) {
                    let pagina: Pagina<Opcao> = try await repositorio.pagina("api/estoque/colecoes", tamanho: 100,
                                                                              ordenar: "nome:asc", filtros: ["ativo:true"])
                    colecoes = pagina.itens
                }
            }
        }
    }
}
