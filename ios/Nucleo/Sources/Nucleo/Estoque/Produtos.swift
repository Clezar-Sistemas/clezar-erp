import Foundation

public struct ProdutoResumo: Decodable, Sendable, Identifiable {
    public let id: UUID
    public let referencia: String
    public let nome: String
    public let marca: String
    public let colecao: String?
    public let precoVarejo: Decimal
    public let precoAtacado: Decimal
}

/// Marca ou grade para escolher no cadastro.
public struct Opcao: Decodable, Sendable, Identifiable, Hashable {
    public let id: UUID
    public let nome: String
}

public struct ProdutoNovo: Encodable, Sendable {
    public let nome: String
    let referencia: String
    let marcaId: UUID
    let gradeId: UUID
    let precoVarejo: Decimal
    let precoAtacado: Decimal
    var fechado = false

    public init(nome: String, referencia: String, marcaId: UUID, gradeId: UUID, varejo: Int, atacado: Int) {
        self.nome = nome.trimmingCharacters(in: .whitespaces)
        self.referencia = referencia.trimmingCharacters(in: .whitespaces)
        self.marcaId = marcaId
        self.gradeId = gradeId
        precoVarejo = Decimal(varejo) / 100
        precoAtacado = Decimal(atacado) / 100
    }
}
