import Foundation

public struct EncomendaDetalhe: Decodable, Sendable {
    public struct Item: Decodable, Sendable, Identifiable {
        public let id: UUID
        public let produto: String
        public let tamanho: String
        public let solicitada: Int
        public let fabricada: Int
        public let entregue: Int
        public let total: Decimal
        public let referencia: String?
        public let doEstoque: Bool?
    }

    public let referencia: String
    public let dataDoPedido: String
    public let previsaoDeEntrega: String
    public let horaDeEntrega: String?
    public let cliente: String
    public let clienteTelefone: String?
    public let status: String
    public let observacao: String?
    public let total: Decimal
    public let recebido: Decimal
    public let itens: [Item]
}

public struct EncomendaNova: Encodable, Sendable {
    public struct Item: Encodable, Sendable, Equatable {
        public let skuId: UUID?
        public let quantidade: Int
        public let precoUnitario: Decimal
        public let doEstoque: Bool
    }

    let clienteId: UUID
    let dataDoPedido: String
    let previsaoDeEntrega: String
    public let itens: [Item]
    let pagamentos: [PagamentoNovo]
    let vencimentoDoRestante: String?
    let observacao: String?

    public init(clienteId: UUID, dataDoPedido: String, previsao: String, carrinho: Carrinho,
                pagamentos: [PagamentoNovo], vencimentoDoRestante: String?, observacao: String) {
        self.clienteId = clienteId
        self.dataDoPedido = dataDoPedido
        previsaoDeEntrega = previsao
        itens = carrinho.linhas.map {
            Item(skuId: $0.skuId, quantidade: $0.quantidade, precoUnitario: Dinheiro.decimal($0.preco), doEstoque: $0.doEstoque)
        }
        self.pagamentos = pagamentos
        self.vencimentoDoRestante = vencimentoDoRestante
        let texto = observacao.trimmingCharacters(in: .whitespacesAndNewlines)
        self.observacao = texto.isEmpty ? nil : texto
    }
}
