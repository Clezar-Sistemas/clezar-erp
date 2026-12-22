import Foundation

public enum FalhaDeSessao: Error, Equatable, Sendable {
    case semConexao
    case recusada(String)

    public var mensagem: String {
        switch self {
        case .semConexao: "Não foi possível conectar ao servidor. Confira se o Tailscale está ligado."
        case .recusada(let texto): texto
        }
    }
}

/// Sessão do usuário, com as mesmas regras do desktop (`desktop/src/main/sessao.ts`): o refresh token gira a cada uso,
/// só um 401 encerra a sessão e falta de rede não derruba ninguém.
public actor GerenteDeSessao {
    private let servidor: URL
    private let transporte: any Transporte
    private let cofre: any CofreDoToken
    private var renovacao: Task<Void, Error>?

    public private(set) var sessao: SessaoAutenticada?

    public init(servidor: URL, transporte: any Transporte, cofre: any CofreDoToken) {
        self.servidor = servidor
        self.transporte = transporte
        self.cofre = cofre
    }

    public var temSessaoGuardada: Bool { cofre.ler() != nil }

    /// Ao abrir o app: continua a sessão anterior.
    public func restaurar() async throws {
        guard cofre.ler() != nil else { return }
        try await renovar()
    }

    public func entrar(login: String, senha: String) async throws {
        try await acao("api/auth/login", ["login": login, "senha": senha], autenticada: false, mensagens: [
            401: "Usuário ou senha inválidos.",
        ])
    }

    public func trocarSenha(atual: String, nova: String) async throws {
        try await acao("api/auth/trocar-senha", ["senhaAtual": atual, "novaSenha": nova], autenticada: true, mensagens: [
            401: "A senha atual está incorreta.",
        ])
    }

    public func selecionarEmpresa(_ id: UUID) async throws {
        try await acao("api/auth/empresa", ["empresaId": id.uuidString], autenticada: true, mensagens: [
            403: "Você não tem acesso a esta empresa.",
        ])
    }

    public func sair() async {
        let token = cofre.ler()
        limpar()
        guard let token else { return }
        // Sem rede: a sessão local já foi apagada e o token expira sozinho no servidor.
        _ = try? await enviar("api/auth/logout", ["refreshToken": token], bearer: nil)
    }

    public func servidorDisponivel() async -> Bool {
        var requisicao = URLRequest(url: servidor.appending(path: "health/live"))
        requisicao.timeoutInterval = 2
        return (try? await transporte.enviar(requisicao))?.1 == 200
    }

    /// Chamada pedida pela interface web (iPad), com as regras de `requisitar` do desktop: só `/api/`, fora a
    /// autenticação, e o token anexado aqui.
    public func requisitar(metodo: String, caminho: String, cabecalhos: [String: String],
                           corpo: Data?) async -> RespostaHTTP {
        guard Self.caminhoPermitido(caminho), let url = URL(string: servidor.absoluteString + caminho) else {
            return Self.problema(403, "Caminho não permitido.")
        }
        var requisicao = URLRequest(url: url)
        requisicao.httpMethod = metodo
        if metodo != "GET", metodo != "HEAD" { requisicao.httpBody = corpo }
        for (nome, valor) in cabecalhos where !["authorization", "host", "cookie"].contains(nome.lowercased()) {
            requisicao.setValue(valor, forHTTPHeaderField: nome)
        }
        do {
            var resposta = try await transporte.responder(comToken(requisicao))
            if resposta.status == 401 {
                try await renovar()
                resposta = try await transporte.responder(comToken(requisicao))
            }
            return resposta
        } catch {
            return Self.problema(503, "Não foi possível conectar ao servidor.")
        }
    }

    static func caminhoPermitido(_ caminho: String) -> Bool {
        guard !caminho.unicodeScalars.contains(where: { $0.value < 32 }),
              let rota = caminho.prefix(while: { $0 != "?" && $0 != "#" }).description.removingPercentEncoding
        else { return false }
        return rota.hasPrefix("/api/") && !rota.hasPrefix("/api/auth/") && !rota.contains("..") && !rota.contains("\\")
    }

    private func comToken(_ requisicao: URLRequest) -> URLRequest {
        var requisicao = requisicao
        if let token = sessao?.accessToken { requisicao.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization") }
        return requisicao
    }

    private static func problema(_ status: Int, _ titulo: String) -> RespostaHTTP {
        let corpo = (try? JSONSerialization.data(withJSONObject: ["status": status, "title": titulo])) ?? Data()
        return RespostaHTTP(status: status, cabecalhos: ["content-type": "application/json"], dados: corpo)
    }

    /// Leitura em nome do usuário.
    public func consultar<Resposta: Decodable & Sendable>(_ caminho: String,
                                                          _ parametros: [URLQueryItem] = []) async throws -> Resposta {
        try await chamar(URLRequest(url: servidor.appending(path: caminho).appending(queryItems: parametros)))
    }

    /// Gravação em nome do usuário. A `chave` faz o servidor não repetir o que já fez se o envio for refeito.
    public func gravar<Corpo: Encodable & Sendable, Resposta: Decodable & Sendable>(_ caminho: String,
                                                                                    _ corpo: Corpo,
                                                                                    chave: UUID,
                                                                                    metodo: String = "POST") async throws -> Resposta {
        var requisicao = URLRequest(url: servidor.appending(path: caminho))
        requisicao.httpMethod = metodo
        requisicao.setValue("application/json", forHTTPHeaderField: "Content-Type")
        requisicao.setValue(chave.uuidString, forHTTPHeaderField: "Idempotency-Key")
        requisicao.httpBody = try ChaveDeEnvio.codificar(corpo)
        return try await chamar(requisicao)
    }

    /// O access token vencido é renovado e a chamada repetida uma vez.
    private func chamar<Resposta: Decodable>(_ requisicao: URLRequest) async throws -> Resposta {
        var (dados, status) = try await autenticada(requisicao)
        if status == 401 {
            try await renovar()
            (dados, status) = try await autenticada(requisicao)
        }
        guard (200...299).contains(status) else { throw falha(dados, status) }
        guard let resposta = try? JSONDecoder().decode(Resposta.self, from: dados) else {
            throw FalhaDeSessao.recusada("Não foi possível mostrar esta informação. Atualize o aplicativo.")
        }
        return resposta
    }

    private func autenticada(_ requisicao: URLRequest) async throws -> (Data, Int) {
        var requisicao = requisicao
        if let token = sessao?.accessToken { requisicao.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization") }
        do {
            return try await transporte.enviar(requisicao)
        } catch let cancelada as CancellationError {
            throw cancelada
        } catch let erro as URLError where erro.code == .cancelled {
            // A tela saiu antes da resposta: não é falta de conexão.
            throw CancellationError()
        } catch {
            throw FalhaDeSessao.semConexao
        }
    }

    /// Uma renovação por vez: chamadas simultâneas esperam a mesma.
    private func renovar() async throws {
        if let renovacao { return try await renovacao.value }
        let tarefa = Task { try await executarRenovacao() }
        renovacao = tarefa
        defer { renovacao = nil }
        try await tarefa.value
    }

    private func executarRenovacao() async throws {
        guard let token = cofre.ler() else { return limpar() }
        let (dados, status) = try await enviar("api/auth/refresh", ["refreshToken": token], bearer: nil)
        // Quem saiu enquanto a resposta vinha não volta a entrar.
        guard cofre.ler() == token else { return }
        switch status {
        case 200: try aplicar(dados)
        case 401: limpar()
        default: throw falha(dados, status)
        }
    }

    private func acao(_ caminho: String, _ corpo: [String: String], autenticada: Bool,
                      mensagens: [Int: String]) async throws {
        // O access token dura pouco: renovar antes evita confundir token vencido com senha errada.
        if autenticada { try await renovar() }
        let (dados, status) = try await enviar(caminho, corpo, bearer: autenticada ? sessao?.accessToken : nil)
        if status == 200 { return try aplicar(dados) }
        if status == 429 { throw FalhaDeSessao.recusada("Muitas tentativas. Aguarde um minuto e tente novamente.") }
        if let mensagem = mensagens[status] { throw FalhaDeSessao.recusada(mensagem) }
        throw falha(dados, status)
    }

    private func enviar(_ caminho: String, _ corpo: [String: String], bearer: String?) async throws -> (Data, Int) {
        var requisicao = URLRequest(url: servidor.appending(path: caminho))
        requisicao.httpMethod = "POST"
        requisicao.setValue("application/json", forHTTPHeaderField: "Content-Type")
        if let bearer { requisicao.setValue("Bearer \(bearer)", forHTTPHeaderField: "Authorization") }
        requisicao.httpBody = try JSONEncoder().encode(corpo)
        do {
            return try await transporte.enviar(requisicao)
        } catch let cancelada as CancellationError {
            throw cancelada
        } catch let erro as URLError where erro.code == .cancelled {
            // A tela saiu antes da resposta: não é falta de conexão.
            throw CancellationError()
        } catch {
            throw FalhaDeSessao.semConexao
        }
    }

    private func aplicar(_ dados: Data) throws {
        guard let nova = try? JSONDecoder().decode(SessaoAutenticada.self, from: dados) else {
            throw FalhaDeSessao.recusada("Não foi possível mostrar esta informação. Atualize o aplicativo.")
        }
        cofre.gravar(nova.refreshToken)
        sessao = nova
    }

    private func limpar() {
        cofre.gravar(nil)
        sessao = nil
    }

    private func falha(_ dados: Data, _ status: Int) -> FalhaDeSessao {
        .recusada(MensagemDeErro.paraUsuario(status: status, corpo: dados))
    }
}
