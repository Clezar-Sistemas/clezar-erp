import Foundation

/// Os campos de `EncomendaResumoDto` que o app usa.
public struct EncomendaResumo: Decodable, Sendable, Identifiable {
    public let id: UUID
    public let referencia: String
    public let cliente: String
    /// `AAAA-MM-DD`.
    public let previsaoDeEntrega: String
    public let horaDeEntrega: String?
    public let status: String
    public let prazo: String
    public let pedidas: Int
    public let fabricadas: Int
    public let total: Decimal

    /// Mesmas regras do calendário do desktop (`calendario.ts`). Nulo para o que não espera mais entrega.
    public var situacao: SituacaoDaEntrega? {
        if status == "Entregue" || status == "Cancelada" { return nil }
        if prazo == "Atrasada" { return .atrasada }
        if status == "Pronta" { return .pronta }
        if status == "EmProducao" { return fabricadas > 0 && fabricadas < pedidas ? .parcial : .producao }
        return .novo
    }
}

public enum SituacaoDaEntrega: Sendable {
    case novo, producao, parcial, pronta, atrasada

    public var rotulo: String {
        switch self {
        case .novo: "Novo"
        case .producao: "Em produção"
        case .parcial: "Fabricado parcialmente"
        case .pronta: "Pronta"
        case .atrasada: "Atrasada"
        }
    }
}
