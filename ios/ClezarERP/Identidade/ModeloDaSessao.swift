import Foundation
import Nucleo
import Observation

/// Liga as telas ao gerente de sessão: estado observável, ocupado e avisos.
@MainActor
@Observable
final class ModeloDaSessao {
    private let gerente: GerenteDeSessao

    private(set) var sessao: SessaoAutenticada?
    private(set) var abrindo = true
    private(set) var ocupado = false
    /// Há sessão guardada, mas o servidor não respondeu.
    private(set) var semServidor = false
    var aviso: String?

    init(gerente: GerenteDeSessao) {
        self.gerente = gerente
    }

    func abrir() async {
        await executar { try await $0.restaurar() }
        semServidor = await gerente.temSessaoGuardada && sessao == nil
        abrindo = false
    }

    func entrar(login: String, senha: String) async {
        await executar { try await $0.entrar(login: login, senha: senha) }
    }

    func trocarSenha(atual: String, nova: String) async {
        await executar { try await $0.trocarSenha(atual: atual, nova: nova) }
    }

    func selecionarEmpresa(_ id: UUID) async {
        await executar { try await $0.selecionarEmpresa(id) }
    }

    /// Depois de uma consulta que falhou: se o servidor encerrou a sessão, a tela volta para o login.
    func sincronizar() async {
        sessao = await gerente.sessao
    }

    /// Roda uma chamada à API mostrando a falha como aviso. Devolve se deu certo.
    @discardableResult
    func executar(_ acao: () async throws -> Void) async -> Bool {
        do {
            try await acao()
            return true
        } catch is CancellationError {
            return false
        } catch {
            aviso = (error as? FalhaDeSessao)?.mensagem ?? MensagemDeErro.generica
            await sincronizar()
            return false
        }
    }

    func sair() async {
        await gerente.sair()
        sessao = nil
        semServidor = false
    }

    private func executar(_ acao: (GerenteDeSessao) async throws -> Void) async {
        ocupado = true
        defer { ocupado = false }
        do {
            try await acao(gerente)
        } catch let falha as FalhaDeSessao {
            aviso = falha.mensagem
        } catch {
            aviso = error.localizedDescription
        }
        sessao = await gerente.sessao
    }
}
