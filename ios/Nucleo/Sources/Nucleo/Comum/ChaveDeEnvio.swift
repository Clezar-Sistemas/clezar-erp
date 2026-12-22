import Foundation

/// A `Idempotency-Key` de um formulário: igual enquanto o pedido é o mesmo (reenvio não duplica),
/// nova quando ele muda (o servidor recusa a mesma chave com outro conteúdo).
public struct ChaveDeEnvio: Sendable {
    private var corpo: Data?
    private var chave = UUID()

    public init() {}

    public mutating func para(_ pedido: some Encodable) -> UUID {
        let novo = try? Self.codificar(pedido)
        if let corpo, corpo != novo { chave = UUID() }
        corpo = novo
        return chave
    }

    /// Chaves do JSON em ordem fixa: o servidor compara os bytes do reenvio.
    static func codificar(_ valor: some Encodable) throws -> Data {
        let codificador = JSONEncoder()
        codificador.outputFormatting = .sortedKeys
        return try codificador.encode(valor)
    }
}
