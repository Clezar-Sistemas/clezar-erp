import Foundation

public struct ProdutoResumo: Decodable, Sendable, Identifiable {
    public let id: UUID
    public let referencia: String
    public let nome: String
    public let marca: String
    public let colecao: String?
    public let precoVarejo: Decimal
    public let precoAtacado: Decimal
    public let imagemUrl: String?
}

/// Quantas peças há de um produto, somando os tamanhos.
public struct SaldoDoProduto: Decodable, Sendable, Identifiable {
    public let produtoId: UUID
    public let referencia: String
    public let produto: String
    public let grade: String
    public let imagemUrl: String?
    public let total: Int
    public let ativo: Bool
    public let tamanhos: [Tamanho]
    public var id: UUID { produtoId }

    public struct Tamanho: Decodable, Sendable {
        public let tamanho: String
        public let quantidade: Int
        public let reservado: Int
        /// O que dá para vender: fora o que já está separado.
        public var livres: Int { max(0, quantidade - reservado) }
    }

    public func livres(no tamanho: String) -> Int {
        tamanhos.filter { $0.tamanho == tamanho }.reduce(0) { $0 + $1.livres }
    }
}

/// Marca, grade ou coleção para escolher.
public struct Opcao: Decodable, Sendable, Identifiable, Hashable {
    public let id: UUID
    public let nome: String
}

/// Grade com os nomes dos tamanhos, na ordem dela.
public struct GradeComTamanhos: Decodable, Sendable, Identifiable, Hashable {
    public let id: UUID
    public let nome: String
    public let tamanhos: [String]
}

public struct Categoria: Decodable, Sendable, Identifiable, Hashable {
    public let id: UUID
    public let caminho: String
}
