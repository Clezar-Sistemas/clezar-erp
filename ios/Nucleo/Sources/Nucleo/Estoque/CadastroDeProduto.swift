import Foundation

/// O produto inteiro, como a API o devolve.
public struct ProdutoCompleto: Decodable, Sendable {
    public struct Sku: Decodable, Sendable, Identifiable {
        public let id: UUID
        public let tamanho: String
        public let saldo: Int
        public let precoVarejo: Decimal?
        public let precoAtacado: Decimal?
    }

    public struct Imagem: Decodable, Sendable, Identifiable {
        public let id: UUID
        public let url: String
        public let principal: Bool
    }

    public struct Selo: Decodable, Sendable, Identifiable {
        public let id: UUID
        public let nome: String
    }

    public let id: UUID
    public let referencia: String
    public let nome: String
    public let marcaId: UUID
    public let marca: String
    public let categoriaId: UUID?
    public let categoria: String?
    public let colecaoId: UUID?
    public let colecao: String?
    public let composicaoId: UUID?
    public let composicao: String?
    public let fechado: Bool
    public let gradeId: UUID
    public let grade: String
    public let precoVarejo: Decimal
    public let precoAtacado: Decimal
    public let precoPorTamanho: Bool
    public let custo: Decimal?
    public let ativo: Bool
    public let skus: [Sku]
    public let imagens: [Imagem]
    public let selos: [Selo]
    public let versao: Int
}

public struct PrecoDoTamanho: Encodable, Sendable {
    public let tamanho: String
    public var precoVarejo: Decimal?
    public var precoAtacado: Decimal?

    public init(tamanho: String, precoVarejo: Decimal?, precoAtacado: Decimal?) {
        self.tamanho = tamanho
        self.precoVarejo = precoVarejo
        self.precoAtacado = precoAtacado
    }
}

public struct EstoqueDoTamanho: Encodable, Sendable {
    let tamanho: String
    let quantidade: Int
    public init(tamanho: String, quantidade: Int) {
        self.tamanho = tamanho
        self.quantidade = quantidade
    }
}

public struct PedidoDeProduto: Encodable, Sendable {
    public var referencia = ""
    public var nome = ""
    public var marcaId: UUID?
    public var categoriaId: UUID?
    public var colecaoId: UUID?
    public var composicaoId: UUID?
    public var fechado = false
    public var gradeId: UUID?
    public var precoVarejo: Decimal = 0
    public var precoAtacado: Decimal = 0
    public var custo: Decimal?
    public var precoPorTamanho = false
    public var seloIds: [UUID] = []
    public var precosDosTamanhos: [PrecoDoTamanho]?
    public var versao: Int?
    /// Só no cadastro novo.
    public var estoqueInicial: [EstoqueDoTamanho]?

    public init() {}

    /// Parte do que está gravado: o que a tela não mexe (selos, preços por tamanho) volta igual.
    public init(_ p: ProdutoCompleto) {
        referencia = p.referencia
        nome = p.nome
        marcaId = p.marcaId
        categoriaId = p.categoriaId
        colecaoId = p.colecaoId
        composicaoId = p.composicaoId
        fechado = p.fechado
        gradeId = p.gradeId
        precoVarejo = p.precoVarejo
        precoAtacado = p.precoAtacado
        custo = p.custo
        precoPorTamanho = p.precoPorTamanho
        seloIds = p.selos.map(\.id)
        precosDosTamanhos = p.precoPorTamanho
            ? p.skus.map { PrecoDoTamanho(tamanho: $0.tamanho, precoVarejo: $0.precoVarejo, precoAtacado: $0.precoAtacado) }
            : nil
        versao = p.versao
    }
}

public struct FotoNova: Encodable, Sendable {
    let dadosBase64: String
    public init(_ dados: Data) { dadosBase64 = dados.base64EncodedString() }
}

public struct Movimentacao: Encodable, Sendable {
    public struct Item: Encodable, Sendable, Equatable {
        public let skuId: UUID
        public let quantidade: Int
        public init(skuId: UUID, quantidade: Int) {
            self.skuId = skuId
            self.quantidade = quantidade
        }
    }

    let produtoId: UUID
    let tipo: String
    let observacao: String?
    let itens: [Item]

    public init(produtoId: UUID, tipo: String, observacao: String, itens: [Item]) {
        self.produtoId = produtoId
        self.tipo = tipo
        self.observacao = observacao.isEmpty ? nil : observacao
        self.itens = itens
    }
}
