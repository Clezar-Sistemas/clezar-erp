import Foundation

/// Cliente ou revendedor, como aparecem nas listas.
public struct Pessoa: Decodable, Sendable, Identifiable, Hashable {
    public let id: UUID
    public let nome: String
    public let telefone: String?
    public let cidade: String?
    public let uf: String?
    public let comissaoPadrao: Decimal?

    /// Link de conversa no WhatsApp; número brasileiro sem o 55 ganha o código do país.
    public var whatsapp: URL? {
        let digitos = (telefone ?? "").filter(\.isNumber)
        guard digitos.count >= 10 else { return nil }
        return URL(string: "https://wa.me/\(digitos.count <= 11 ? "55" + digitos : digitos)")
    }
}

public struct ClienteNovo: Encodable, Sendable {
    let nome: String
    let telefone: String?

    public init(nome: String, telefone: String) {
        self.nome = nome.trimmingCharacters(in: .whitespaces)
        self.telefone = telefone.isEmpty ? nil : telefone
    }
}
