import Foundation

/// Um mês como grade de semanas começando no domingo.
public struct MesDoCalendario: Sendable, Equatable {
    public let ano: Int
    public let mes: Int

    public init(ano: Int, mes: Int) {
        self.ano = ano
        self.mes = mes
    }

    public init(de data: Date) {
        let partes = Self.calendario.dateComponents([.year, .month], from: data)
        self.init(ano: partes.year ?? 2000, mes: partes.month ?? 1)
    }

    private static var calendario: Calendar {
        var calendario = Calendar(identifier: .gregorian)
        calendario.firstWeekday = 1
        return calendario
    }

    /// Meio-dia: a conta de dias não escorrega com horário de verão.
    private var primeiroDia: Date {
        Self.calendario.date(from: DateComponents(year: ano, month: mes, day: 1, hour: 12)) ?? .distantPast
    }

    public var quantidadeDeDias: Int { Self.calendario.range(of: .day, in: .month, for: primeiroDia)?.count ?? 30 }
    /// Casas vazias antes do dia 1.
    public var vaziosNoInicio: Int { Self.calendario.component(.weekday, from: primeiroDia) - 1 }

    public func iso(dia: Int) -> String { String(format: "%04d-%02d-%02d", ano, mes, dia) }

    public func somando(_ meses: Int) -> MesDoCalendario {
        MesDoCalendario(de: Self.calendario.date(byAdding: .month, value: meses, to: primeiroDia) ?? primeiroDia)
    }

    public var titulo: String {
        let texto = primeiroDia.formatted(.dateTime.month(.wide).year().locale(Locale(identifier: "pt_BR")))
        return texto.prefix(1).uppercased() + texto.dropFirst()
    }

    public static func hoje(_ data: Date = .now) -> String {
        let p = calendario.dateComponents([.year, .month, .day], from: data)
        return String(format: "%04d-%02d-%02d", p.year ?? 0, p.month ?? 0, p.day ?? 0)
    }
}
