import SwiftUI

/// Os mesmos tokens do desktop (`styles/global.css`), convertidos para sRGB, nos temas claro e escuro.
extension Color {
    static let fundo = tema(0xF5F8FA, 0x121214)
    static let cartao = tema(0xFFFFFF, 0x1B1B1E)
    static let texto = tema(0x161B22, 0xEFEFF3)
    static let suave = tema(0x535961, 0xADADB9)
    static let bordaCampo = tema(0xD5D8DB, 0x353539)
    static let campo = tema(0xEBECEF, 0x26262A)
    static let primaria = tema(0x27231F, 0xE3E4E6)
    static let primariaTexto = tema(0xFCFCFC, 0x161618)
    static let marca = tema(0xD01840, 0xF16F78)

    /// Cor da empresa no formato `#RRGGBB`.
    init?(hex: String?) {
        guard let hex, hex.hasPrefix("#"), hex.count == 7, let valor = UInt32(hex.dropFirst(), radix: 16) else { return nil }
        self.init(
            red: Double((valor >> 16) & 0xFF) / 255,
            green: Double((valor >> 8) & 0xFF) / 255,
            blue: Double(valor & 0xFF) / 255
        )
    }

    private static func tema(_ claro: UInt32, _ escuro: UInt32) -> Color {
        Color(UIColor { ambiente in
            let cor = ambiente.userInterfaceStyle == .dark ? escuro : claro
            return UIColor(
                red: CGFloat((cor >> 16) & 0xFF) / 255,
                green: CGFloat((cor >> 8) & 0xFF) / 255,
                blue: CGFloat(cor & 0xFF) / 255,
                alpha: 1
            )
        })
    }
}
