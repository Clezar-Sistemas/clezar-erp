import Foundation

/// O que ficou pronto na oficina.
public struct Producao: Encodable, Sendable {
    public struct Item: Encodable, Sendable {
        let itemDeEncomendaId: UUID
        let quantidade: Int
        public init(itemDeEncomendaId: UUID, quantidade: Int) {
            self.itemDeEncomendaId = itemDeEncomendaId
            self.quantidade = quantidade
        }
    }

    let itens: [Item]
    public init(itens: [Item]) { self.itens = itens }
}
