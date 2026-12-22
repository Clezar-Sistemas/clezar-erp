import Foundation

public struct Conversa: Decodable, Sendable, Identifiable, Hashable {
    public let id: UUID
    public let telefone: String
    public let nome: String?
    public let clienteNome: String?
    public let revendedorNome: String?
    public let previa: String
    public let naoLidas: Int
    public let fotoDoPerfilUrl: String?

    public var titulo: String { clienteNome ?? revendedorNome ?? nome ?? telefone }
}

public struct Balao: Decodable, Sendable, Identifiable {
    public let id: UUID
    public let direcao: String
    public let texto: String
    public let fotoUrl: String?
    public let em: String
    public let status: String
    public let erro: String?

    public var enviada: Bool { direcao != "Recebida" }
}

public struct Resposta: Encodable, Sendable {
    let texto: String
    public init(texto: String) { self.texto = texto }
}
