import Foundation

/// Por que ainda não dá para registrar, com as mesmas frases do desktop. Nulo quando pode.
public enum Lancamento {
    public static func motivoDaVenda(_ carrinho: Carrinho, total: Int, pago: Int) -> String? {
        if carrinho.vazio { return "Adicione um produto à venda." }
        if total <= 0 { return "O total da venda está zerado. Confira os preços." }
        if pago < total { return "Falta \(Dinheiro.formatar(centavos: total - pago)) no pagamento." }
        if pago > total { return "Sobra \(Dinheiro.formatar(centavos: pago - total)) no pagamento." }
        return nil
    }

    public static func motivoDaEncomenda(temCliente: Bool, _ carrinho: Carrinho, sinal: Int) -> String? {
        if !temCliente { return "Escolha o cliente da encomenda." }
        if carrinho.vazio { return "Adicione pelo menos uma peça à encomenda." }
        if carrinho.total <= 0 { return "O total da encomenda está zerado. Confira os preços." }
        if sinal > carrinho.total {
            return "O sinal passa do total da encomenda em \(Dinheiro.formatar(centavos: sinal - carrinho.total))."
        }
        return nil
    }

    public static func motivoDaFicha(temRevendedor: Bool, _ carrinho: Carrinho) -> String? {
        if !temRevendedor { return "Escolha o revendedor que vai receber a ficha." }
        if carrinho.vazio { return "Adicione pelo menos uma peça à ficha." }
        return nil
    }
}

/// Cancelamento de venda, encomenda ou ficha (o registro continua no histórico).
public struct Cancelamento: Encodable, Sendable {
    let motivo: String
    let gerarEstoque: Bool?

    /// `gerarEstoque` só existe na encomenda.
    public init(motivo: String, gerarEstoque: Bool? = nil) {
        self.motivo = motivo
        self.gerarEstoque = gerarEstoque
    }
}
