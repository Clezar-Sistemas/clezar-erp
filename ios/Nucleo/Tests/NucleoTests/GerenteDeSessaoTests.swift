import Foundation
import Testing
@testable import Nucleo

private final class CofreEmMemoria: CofreDoToken, @unchecked Sendable {
    private let trava = NSLock()
    private var token: String?

    init(_ token: String? = nil) { self.token = token }
    func ler() -> String? { trava.withLock { token } }
    func gravar(_ novo: String?) { trava.withLock { token = novo } }
}

private actor ServidorFalso: Transporte {
    private var respostas: [(Int, String)]
    private(set) var pedidos: [URLRequest] = []

    init(_ respostas: [(Int, String)]) { self.respostas = respostas }

    func enviar(_ requisicao: URLRequest) async throws -> (Data, Int) {
        pedidos.append(requisicao)
        guard !respostas.isEmpty else { throw URLError(.notConnectedToInternet) }
        let (status, corpo) = respostas.removeFirst()
        return (Data(corpo.utf8), status)
    }
}

private func sessao(_ refresh: String) -> String {
    """
    {"accessToken":"acesso-\(refresh)","refreshToken":"\(refresh)","expiraEmSegundos":900,"deveTrocarSenha":false,
     "administrador":false,"usuarioNome":"Teste","usuarioLogin":"teste","usuarioFotoUrl":null,"empresaAtivaId":null,
     "empresas":[]}
    """
}

private func gerente(_ servidor: ServidorFalso, _ cofre: CofreEmMemoria) -> GerenteDeSessao {
    GerenteDeSessao(servidor: URL(string: "http://localhost:8080")!, transporte: servidor, cofre: cofre)
}

@Test func entrarGuardaORefreshToken() async throws {
    let cofre = CofreEmMemoria()
    let servidor = ServidorFalso([(200, sessao("r1"))])
    let g = gerente(servidor, cofre)

    try await g.entrar(login: "teste", senha: "x")

    #expect(cofre.ler() == "r1")
    #expect(await g.sessao?.usuarioNome == "Teste")
    #expect(await servidor.pedidos.first?.url?.path == "/api/auth/login")
}

@Test func senhaErradaNaoCriaSessao() async {
    let g = gerente(ServidorFalso([(401, "{}")]), CofreEmMemoria())

    await #expect(throws: FalhaDeSessao.recusada("Usuário ou senha inválidos.")) {
        try await g.entrar(login: "teste", senha: "x")
    }
    #expect(await g.sessao == nil)
}

@Test func semRedeMantemOTokenGuardado() async {
    let cofre = CofreEmMemoria("r1")
    let g = gerente(ServidorFalso([]), cofre)

    await #expect(throws: FalhaDeSessao.semConexao) { try await g.restaurar() }
    #expect(cofre.ler() == "r1")
}

@Test func refreshRecusadoEncerraASessao() async throws {
    let cofre = CofreEmMemoria("r1")
    let g = gerente(ServidorFalso([(401, "{}")]), cofre)

    try await g.restaurar()

    #expect(cofre.ler() == nil)
    #expect(await g.sessao == nil)
}

@Test func acaoAutenticadaRenovaAntesEUsaOTokenNovo() async throws {
    let cofre = CofreEmMemoria("r1")
    let servidor = ServidorFalso([(200, sessao("r2")), (200, sessao("r3"))])
    let g = gerente(servidor, cofre)

    try await g.selecionarEmpresa(UUID())

    #expect(cofre.ler() == "r3")
    #expect(await servidor.pedidos.last?.value(forHTTPHeaderField: "Authorization") == "Bearer acesso-r2")
}

@Test func sairApagaOTokenMesmoSemRede() async throws {
    let cofre = CofreEmMemoria("r1")
    let g = gerente(ServidorFalso([]), cofre)

    await g.sair()

    #expect(cofre.ler() == nil)
}

@Test func servidorLocalSoEmDesenvolvimento() {
    let ambiente = ["CLEZAR_SERVIDOR": "http://localhost:8080"]

    #expect(Servidor.doApp(desenvolvimento: true, ambiente: ambiente).absoluteString == "http://localhost:8080")
    #expect(Servidor.doApp(desenvolvimento: false, ambiente: ambiente) == Servidor.producao)
}

@Test func consultaRenovaNo401ERepete() async throws {
    let cofre = CofreEmMemoria("r1")
    let servidor = ServidorFalso([(200, sessao("r2")), (401, "{}"), (200, sessao("r3")), (200, #"{"itens":[],"total":0}"#)])
    let g = gerente(servidor, cofre)
    try await g.restaurar()

    let itens = try await Repositorio(gerente: g).encomendasPrevistas(de: "2026-12-01", ate: "2026-12-31")

    #expect(itens.isEmpty)
    let ultimo = await servidor.pedidos.last
    #expect(ultimo?.value(forHTTPHeaderField: "Authorization") == "Bearer acesso-r3")
    #expect(ultimo?.url?.query()?.contains("filtro=previsao:2026-12-01..2026-12-31") == true)
}

private struct TransporteCancelado: Transporte {
    func enviar(_ requisicao: URLRequest) async throws -> (Data, Int) { throw URLError(.cancelled) }
}

@Test func consultaCancelada_naoViraFaltaDeConexao() async {
    let g = GerenteDeSessao(servidor: URL(string: "http://localhost:8080")!, transporte: TransporteCancelado(),
                            cofre: CofreEmMemoria("r1"))

    await #expect(throws: CancellationError.self) {
        let _: [String] = try await g.consultar("api/x", [])
    }
}
