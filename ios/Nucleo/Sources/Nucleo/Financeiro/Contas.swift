import Foundation

/// Título a receber (tem `pessoa`) ou a pagar (tem `fornecedor`).
public struct Conta: Decodable, Sendable, Identifiable {
    public let id: UUID
    public let referencia: String
    public let descricao: String
    public let parcela: Int
    public let totalDeParcelas: Int
    public let vencimento: String
    public let saldo: Decimal
    public let atrasado: Bool
    public let status: String
    public let pessoa: String?
    public let fornecedor: String?

}
