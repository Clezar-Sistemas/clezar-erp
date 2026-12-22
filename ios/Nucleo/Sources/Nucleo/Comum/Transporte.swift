import Foundation

/// Como as requisições saem do app. Os testes trocam a rede por respostas prontas.
public protocol Transporte: Sendable {
    func enviar(_ requisicao: URLRequest) async throws -> (Data, Int)
    /// Como `enviar`, com os cabeçalhos da resposta.
    func responder(_ requisicao: URLRequest) async throws -> RespostaHTTP
}

public struct RespostaHTTP: Sendable {
    public let status: Int
    public let cabecalhos: [String: String]
    public let dados: Data

    public init(status: Int, cabecalhos: [String: String], dados: Data) {
        self.status = status
        self.cabecalhos = cabecalhos
        self.dados = dados
    }
}

public extension Transporte {
    func responder(_ requisicao: URLRequest) async throws -> RespostaHTTP {
        let (dados, status) = try await enviar(requisicao)
        return RespostaHTTP(status: status, cabecalhos: ["content-type": "application/json"], dados: dados)
    }
}

public struct TransportePorURLSession: Transporte {
    private let sessao: URLSession

    public init() {
        let configuracao = URLSessionConfiguration.ephemeral
        configuracao.timeoutIntervalForRequest = 30
        sessao = URLSession(configuration: configuracao)
    }

    public func enviar(_ requisicao: URLRequest) async throws -> (Data, Int) {
        let resposta = try await responder(requisicao)
        return (resposta.dados, resposta.status)
    }

    public func responder(_ requisicao: URLRequest) async throws -> RespostaHTTP {
        let (dados, resposta) = try await sessao.data(for: requisicao)
        guard let http = resposta as? HTTPURLResponse else { throw URLError(.badServerResponse) }
        let cabecalhos = http.allHeaderFields.reduce(into: [String: String]()) { lista, item in
            lista["\(item.key)".lowercased()] = "\(item.value)"
        }
        return RespostaHTTP(status: http.statusCode, cabecalhos: cabecalhos, dados: dados)
    }
}
