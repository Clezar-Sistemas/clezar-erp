import Foundation

/// Valores em centavos, como no desktop: soma sem erro de arredondamento.
public enum Dinheiro {
    public static func centavos(_ valor: Decimal) -> Int {
        var origem = valor * 100
        var redondo = Decimal()
        NSDecimalRound(&redondo, &origem, 0, .plain)
        return NSDecimalNumber(decimal: redondo).intValue
    }

    public static func decimal(_ centavos: Int) -> Decimal { Decimal(centavos) / 100 }

    public static func formatar(_ valor: Decimal) -> String {
        valor.formatted(.currency(code: "BRL").locale(Locale(identifier: "pt_BR")))
    }

    public static func formatar(centavos: Int) -> String { formatar(decimal(centavos)) }

    /// Os dígitos digitados são centavos: "1250" vira R$ 12,50.
    public static func centavos(digitados texto: String) -> Int {
        Int(String(texto.filter(\.isNumber).prefix(11))) ?? 0
    }
}

public enum Datas {
    /// "2026-12-05" vira "05/12/2026".
    public static func formatar(_ iso: String?) -> String {
        guard let partes = iso?.prefix(10).split(separator: "-"), partes.count == 3 else { return "—" }
        return "\(partes[2])/\(partes[1])/\(partes[0])"
    }
}
