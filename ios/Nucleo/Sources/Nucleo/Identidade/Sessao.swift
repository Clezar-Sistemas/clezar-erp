import Foundation

public struct Empresa: Codable, Sendable, Hashable, Identifiable {
    public let id: UUID
    public let nome: String
    public let logoUrl: String?
    public let cor: String?
}

/// Espelha `SessaoAutenticada` do contrato OpenAPI.
public struct SessaoAutenticada: Codable, Sendable, Equatable {
    public let accessToken: String
    public let refreshToken: String
    public let expiraEmSegundos: Int
    public let deveTrocarSenha: Bool
    public let administrador: Bool
    public let usuarioNome: String
    public let usuarioLogin: String
    public let usuarioFotoUrl: String?
    public let empresaAtivaId: UUID?
    public let empresas: [Empresa]

    public var empresaAtiva: Empresa? { empresas.first { $0.id == empresaAtivaId } }
}
