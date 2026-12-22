import Foundation

public struct Pagina<Item: Decodable & Sendable>: Decodable, Sendable {
    public let itens: [Item]
    public let total: Int
}

/// Registro gravado: o app só precisa do id e do número para avisar.
public struct RegistroGravado: Decodable, Sendable {
    public let id: UUID
    public let referencia: String?
}

/// As chamadas à API. Cada assunto diz só a rota e o formato.
public struct Repositorio: Sendable {
    private let gerente: GerenteDeSessao

    public init(gerente: GerenteDeSessao) {
        self.gerente = gerente
    }

    public func obter<Resposta: Decodable & Sendable>(_ caminho: String,
                                                      _ parametros: [URLQueryItem] = []) async throws -> Resposta {
        try await gerente.consultar(caminho, parametros)
    }

    public func pagina<Item: Decodable & Sendable>(_ caminho: String, pagina: Int = 1, tamanho: Int = 30,
                                                   busca: String = "", ordenar: String? = nil,
                                                   filtros: [String] = []) async throws -> Pagina<Item> {
        var parametros = [URLQueryItem(name: "pagina", value: String(pagina)),
                          URLQueryItem(name: "tamanho", value: String(tamanho))]
        let texto = busca.trimmingCharacters(in: .whitespaces)
        if !texto.isEmpty { parametros.append(URLQueryItem(name: "busca", value: texto)) }
        if let ordenar { parametros.append(URLQueryItem(name: "ordenar", value: ordenar)) }
        parametros += filtros.map { URLQueryItem(name: "filtro", value: $0) }
        return try await obter(caminho, parametros)
    }

    public func criar<Corpo: Encodable & Sendable>(_ caminho: String, _ corpo: Corpo, chave: UUID) async throws -> RegistroGravado {
        try await gerente.gravar(caminho, corpo, chave: chave)
    }

    /// Regrava um registro. O `versao` no corpo impede passar por cima do que outra pessoa mudou.
    public func alterar<Corpo: Encodable & Sendable>(_ caminho: String, _ corpo: Corpo) async throws -> RegistroGravado {
        try await gerente.gravar(caminho, corpo, chave: UUID(), metodo: "PUT")
    }

    /// POST que responde com algo além do registro gravado (ou nada que importe).
    public func enviar<Corpo: Encodable & Sendable, Resposta: Decodable & Sendable>(_ caminho: String, _ corpo: Corpo,
                                                                                   chave: UUID = UUID()) async throws -> Resposta {
        try await gerente.gravar(caminho, corpo, chave: chave)
    }

    /// Todas as encomendas previstas no período (`AAAA-MM-DD`), mesmo que passem de uma página.
    public func encomendasPrevistas(de: String, ate: String) async throws -> [EncomendaResumo] {
        var itens: [EncomendaResumo] = []
        var numero = 1
        while true {
            let resposta: Pagina<EncomendaResumo> = try await pagina("api/encomendas", pagina: numero, tamanho: 100,
                                                                     ordenar: "previsao:asc",
                                                                     filtros: ["previsao:\(de)..\(ate)"])
            itens += resposta.itens
            if resposta.itens.count < 100 || itens.count >= resposta.total { return itens }
            numero += 1
        }
    }
}
