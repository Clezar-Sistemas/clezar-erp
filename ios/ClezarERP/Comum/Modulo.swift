import SwiftUI
import UIKit

/// As cores dos módulos do desktop (`global.css`). `cor` preenche; `tinta` é texto e ícone, mais clara no escuro.
enum Modulo {
    case inicio, encomendas, vendas, fichas, estoque, cadastros, financeiro, whatsapp

    private var tons: (cor: UInt32, clara: UInt32) {
        switch self {
        case .inicio: (0x2B5ADF, 0x9EBDFE)
        case .encomendas: (0x0068D5, 0x52B2FF)
        case .vendas: (0xD01D21, 0xFF685D)
        case .fichas: (0xBF2374, 0xFF71B7)
        case .estoque: (0x8A5618, 0xE5A059)
        case .cadastros: (0x007474, 0x4FCDCC)
        case .financeiro: (0x007047, 0x53CF94)
        case .whatsapp: (0x21763C, 0x6FD086)
        }
    }

    var cor: Color { Color(uiColor: .hex(tons.cor)) }

    var tinta: Color {
        let tons = tons
        return Color(uiColor: UIColor { $0.userInterfaceStyle == .dark ? .hex(tons.clara) : .hex(tons.cor) })
    }
}

private extension UIColor {
    static func hex(_ v: UInt32) -> UIColor {
        UIColor(red: CGFloat(v >> 16 & 0xFF) / 255, green: CGFloat(v >> 8 & 0xFF) / 255,
                blue: CGFloat(v & 0xFF) / 255, alpha: 1)
    }
}
