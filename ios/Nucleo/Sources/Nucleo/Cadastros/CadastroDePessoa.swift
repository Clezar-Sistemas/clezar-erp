import Foundation

/// Todos os dados de um cliente ou revendedor, como a API os lê e grava.
/// Campo nulo não vai no envio; a foto, por isso, fica como está.
public struct CadastroDePessoa: Codable, Sendable, Equatable {
    public var nome = ""
    public var documento: String?
    public var telefone: String?
    public var email: String?
    public var cep: String?
    public var logradouro: String?
    public var numero: String?
    public var complemento: String?
    public var bairro: String?
    public var cidade: String?
    public var uf: String?
    public var latitude: Double?
    public var longitude: Double?
    public var observacao: String?
    public var versao: Int?
    /// Só o revendedor tem.
    public var comissaoPadrao: Decimal?

    public init() {}
}
