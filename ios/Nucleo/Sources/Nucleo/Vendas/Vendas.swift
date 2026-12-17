import Foundation

public struct VendaResumo: Decodable, Sendable, Identifiable {
    public let id: UUID
    public let referencia: String
    public let data: String
    public let pessoa: String
    public let origem: String
    public let pecas: Int
    public let total: Decimal
    public let status: String
}

public struct VendaDetalhe: Decodable, Sendable {
    public struct Item: Decodable, Sendable, Identifiable {
        public let id: UUID
        public let produto: String
        public let tamanho: String
        public let quantidade: Int
        public let total: Decimal
    }

    public struct Pagamento: Decodable, Sendable {
        public let meio: String?
        public let parcela: Int
        public let totalDeParcelas: Int
        public let vencimento: String
        public let valor: Decimal
        public let status: String
    }

    public let referencia: String
    public let data: String
    public let pessoa: String
    public let status: String
    public let desconto: Decimal
    public let total: Decimal
    public let observacao: String?
    public let itens: [Item]
    public let pagamentos: [Pagamento]
}

public struct MeioDePagamento: Decodable, Sendable, Identifiable, Hashable {
    public let id: UUID
    public let nome: String
    public let tipo: String
    public let aceitaParcelas: Bool

    public var deCartao: Bool { tipo == "CartaoDeCredito" || tipo == "CartaoDeDebito" }
}

public struct PagamentoNovo: Encodable, Sendable, Equatable {
    public let meioDePagamentoId: UUID
    public let valor: Decimal
    public let parcelas: Int
    public let bandeira: String?

    public init(meio: MeioDePagamento, centavos: Int, parcelas: Int) {
        meioDePagamentoId = meio.id
        valor = Dinheiro.decimal(centavos)
        self.parcelas = meio.aceitaParcelas ? max(1, parcelas) : 1
        bandeira = meio.deCartao ? "Qualquer" : nil
    }
}

public struct VendaNova: Encodable, Sendable {
    public struct Item: Encodable, Sendable {
        public let skuId: UUID
        public let quantidade: Int
        public let precoUnitario: Decimal
        public let desconto: Decimal
    }

    let clienteId: UUID?
    let data: String
    let origem = "Balcao"
    let tipoDePreco = "Varejo"
    public let itens: [Item]
    let desconto: Decimal
    let pagamentos: [PagamentoNovo]
    let observacao: String?

    public init(clienteId: UUID?, data: String, carrinho: Carrinho, desconto: Int,
                pagamentos: [PagamentoNovo], observacao: String) {
        self.clienteId = clienteId
        self.data = data
        itens = carrinho.linhas.compactMap { linha in
            linha.skuId.map { Item(skuId: $0, quantidade: linha.quantidade,
                                   precoUnitario: Dinheiro.decimal(linha.preco), desconto: 0) }
        }
        self.desconto = Dinheiro.decimal(desconto)
        self.pagamentos = pagamentos
        let texto = observacao.trimmingCharacters(in: .whitespacesAndNewlines)
        self.observacao = texto.isEmpty ? nil : texto
    }
}
