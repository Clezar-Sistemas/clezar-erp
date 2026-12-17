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
