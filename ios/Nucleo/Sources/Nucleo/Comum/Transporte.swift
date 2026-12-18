import Foundation

/// Como as requisições saem do app. Os testes trocam a rede por respostas prontas.
public protocol Transporte: Sendable {
    func enviar(_ requisicao: URLRequest) async throws -> (Data, Int)
}

public struct TransportePorURLSession: Transporte {
    private let sessao: URLSession

    public init() {
        let configuracao = URLSessionConfiguration.ephemeral
        configuracao.timeoutIntervalForRequest = 30
        sessao = URLSession(configuration: configuracao)
    }

    public func enviar(_ requisicao: URLRequest) async throws -> (Data, Int) {
        let (dados, resposta) = try await sessao.data(for: requisicao)
        guard let http = resposta as? HTTPURLResponse else { throw URLError(.badServerResponse) }
        return (dados, http.statusCode)
    }
}
