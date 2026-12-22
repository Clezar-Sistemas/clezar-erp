import Foundation

public struct ProdutoParaVenda: Decodable, Sendable, Identifiable {
    public struct Tamanho: Decodable, Sendable, Identifiable {
        public let skuId: UUID
        public let tamanho: String
        public let saldo: Int
        public let reservado: Int
        public let precoVarejo: Decimal
        public let precoAtacado: Decimal

        public var id: UUID { skuId }
        public var disponivel: Int { max(saldo - reservado, 0) }
    }

    public let produtoId: UUID
    public let referencia: String
    public let nome: String
    public let precoVarejo: Decimal
    public var imagemUrl: String?
    public var colecaoId: UUID?
    public let tamanhos: [Tamanho]

    public var id: UUID { produtoId }
}

public enum TipoDePreco: Sendable {
    case varejo, atacado

    public func de(_ tamanho: ProdutoParaVenda.Tamanho) -> Decimal {
        self == .varejo ? tamanho.precoVarejo : tamanho.precoAtacado
    }
}

public struct LinhaDoCarrinho: Sendable, Identifiable, Equatable {
    public let id = UUID()
    public let skuId: UUID?
    public let referencia: String
    public let nome: String
    public let tamanho: String
    public var quantidade: Int
    /// Em centavos.
    public var preco: Int
    public let disponivel: Int
    /// Só na encomenda: a peça sai do estoque ou vai para a produção.
    public var doEstoque: Bool
    public var imagemUrl: String?

    public var total: Int { quantidade * preco }
}

/// As peças escolhidas numa venda, encomenda ou ficha.
public struct Carrinho: Sendable {
    public private(set) var linhas: [LinhaDoCarrinho] = []
    private let tipoDePreco: TipoDePreco
    private let separaProducao: Bool

    /// Como no desktop: venda e encomenda a varejo, ficha a atacado; só a encomenda manda para a produção.
    public init(tipoDePreco: TipoDePreco = .varejo, separaProducao: Bool = false) {
        self.tipoDePreco = tipoDePreco
        self.separaProducao = separaProducao
    }

    public var total: Int { linhas.reduce(0) { $0 + $1.total } }
    public var pecas: Int { linhas.reduce(0) { $0 + $1.quantidade } }
    public var vazio: Bool { linhas.isEmpty }

    public func preco(_ tamanho: ProdutoParaVenda.Tamanho) -> Decimal { tipoDePreco.de(tamanho) }

    public mutating func adicionar(_ produto: ProdutoParaVenda, _ tamanho: ProdutoParaVenda.Tamanho) {
        // Na encomenda, o que passa do disponível entra como linha de produção.
        let doEstoque = !separaProducao || linhas.filter { $0.skuId == tamanho.skuId && $0.doEstoque }
            .reduce(0) { $0 + $1.quantidade } < tamanho.disponivel
        if let i = linhas.firstIndex(where: { $0.skuId == tamanho.skuId && $0.doEstoque == doEstoque }) {
            linhas[i].quantidade += 1
        } else {
            linhas.append(LinhaDoCarrinho(skuId: tamanho.skuId, referencia: produto.referencia, nome: produto.nome,
                                          tamanho: tamanho.tamanho, quantidade: 1,
                                          preco: Dinheiro.centavos(preco(tamanho)),
                                          disponivel: tamanho.disponivel, doEstoque: doEstoque, imagemUrl: produto.imagemUrl))
        }
    }

    public mutating func alterar(_ id: UUID, quantidade: Int? = nil, preco: Int? = nil, doEstoque: Bool? = nil) {
        guard let i = linhas.firstIndex(where: { $0.id == id }) else { return }
        if let quantidade { linhas[i].quantidade = max(quantidade, 1) }
        if let preco { linhas[i].preco = preco }
        if let doEstoque { linhas[i].doEstoque = doEstoque }
    }

    /// Desfaz um toque no tamanho: tira uma peça, primeiro a que ia para a produção.
    public mutating func tirar(do sku: UUID) {
        guard let i = linhas.lastIndex(where: { $0.skuId == sku }) else { return }
        if linhas[i].quantidade > 1 { linhas[i].quantidade -= 1 } else { linhas.remove(at: i) }
    }

    /// Devolve a linha e a posição, para poder desfazer.
    public mutating func remover(_ id: UUID) -> (linha: LinhaDoCarrinho, posicao: Int)? {
        guard let i = linhas.firstIndex(where: { $0.id == id }) else { return nil }
        return (linhas.remove(at: i), i)
    }

    public mutating func restaurar(_ linha: LinhaDoCarrinho, na posicao: Int) {
        linhas.insert(linha, at: min(posicao, linhas.count))
    }

    public func quantidade(do sku: UUID) -> Int { linhas.filter { $0.skuId == sku }.reduce(0) { $0 + $1.quantidade } }
}
