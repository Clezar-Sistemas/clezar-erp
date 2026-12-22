import Foundation

/// O recorte de datas da lista de vendas e dos totais dela.
public enum Periodo: CaseIterable, Sendable, Hashable {
    case hoje, seteDias, mes, tudo

    public var nome: String {
        switch self {
        case .hoje: "Hoje"
        case .seteDias: "7 dias"
        case .mes: "Este mês"
        case .tudo: "Tudo"
        }
    }

    /// O filtro `data:de..ate` da API; vazio quando não recorta.
    public func filtros(hoje: Date = .now, calendario: Calendar = .current) -> [String] {
        let inicio: Date? = switch self {
        case .hoje: hoje
        case .seteDias: calendario.date(byAdding: .day, value: -6, to: hoje)
        case .mes: calendario.dateInterval(of: .month, for: hoje)?.start
        case .tudo: nil
        }
        guard let inicio else { return [] }
        return ["data:\(Self.dia(inicio, calendario))..\(Self.dia(hoje, calendario))"]
    }

    private static func dia(_ data: Date, _ calendario: Calendar) -> String {
        let c = calendario.dateComponents([.year, .month, .day], from: data)
        return String(format: "%04d-%02d-%02d", c.year ?? 0, c.month ?? 0, c.day ?? 0)
    }
}
