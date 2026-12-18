import Foundation

public struct FichaResumo: Decodable, Sendable, Identifiable {
    public let id: UUID
    public let referencia: String
    public let dataDeEnvio: String
    public let prazoDeAcerto: String?
    public let revendedor: String
    public let status: String
    public let atrasada: Bool
    public let emPoder: Int
    public let valorEmPoder: Decimal
}

public struct FichaDetalhe: Decodable, Sendable {
    public struct Item: Decodable, Sendable, Identifiable {
        public let id: UUID
        public let produto: String
        public let tamanho: String
        public let enviada: Int
        public let vendida: Int
        public let devolvida: Int
        public let saldo: Int
        public let precoUnitario: Decimal
    }

    public let referencia: String
    public let dataDeEnvio: String
    public let prazoDeAcerto: String?
    public let comissaoPercentual: Decimal
    public let revendedor: String
    public let status: String
    public let observacao: String?
    public let emPoder: Int
    public let valorEmPoder: Decimal
    public let itens: [Item]
}

public struct FichaNova: Encodable, Sendable {
    struct Item: Encodable, Sendable {
        let skuId: UUID
        let quantidade: Int
    }

    let revendedorId: UUID
    let dataDeEnvio: String
    let prazoDeAcerto: String?
    let comissaoPercentual: Decimal
    let itens: [Item]
    let observacao: String?

    public init(revendedorId: UUID, dataDeEnvio: String, prazo: String?,
                carrinho: Carrinho, observacao: String) {
        self.revendedorId = revendedorId
        self.dataDeEnvio = dataDeEnvio
        prazoDeAcerto = prazo
        comissaoPercentual = 0
        itens = carrinho.linhas.compactMap { linha in linha.skuId.map { Item(skuId: $0, quantidade: linha.quantidade) } }
        let texto = observacao.trimmingCharacters(in: .whitespacesAndNewlines)
        self.observacao = texto.isEmpty ? nil : texto
    }
}
