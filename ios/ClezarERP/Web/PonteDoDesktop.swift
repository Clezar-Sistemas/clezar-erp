import Nucleo
import UIKit
import WebKit

/// O papel do processo principal do Electron (`desktop/src/main`): atende o `window.clezar` da interface.
/// Os tokens ficam no Swift; a página pede ações e requisições.
@MainActor
final class PonteDoDesktop: NSObject, WKScriptMessageHandlerWithReply {
    private let gerente: GerenteDeSessao
    private lazy var restauracao = Task { [gerente] in _ = try? await gerente.restaurar() }
    private var ultimoEstado = ""
    weak var pagina: WKWebView?

    init(gerente: GerenteDeSessao) {
        self.gerente = gerente
    }

    func userContentController(_ controlador: WKUserContentController,
                               didReceive mensagem: WKScriptMessage) async -> (Any?, String?) {
        guard mensagem.frameInfo.isMainFrame, mensagem.frameInfo.securityOrigin.protocol == "clezar",
              let corpo = mensagem.body as? [String: Any], let canal = corpo["canal"] as? String else {
            return (nil, "Pedido não reconhecido.")
        }
        let args = corpo["args"] as? [Any] ?? []
        let texto = { (i: Int) in i < args.count ? args[i] as? String ?? "" : "" }

        switch canal {
        case "servidor:disponivel":
            let disponivel = await gerente.servidorDisponivel()
            if disponivel, await gerente.sessao == nil { _ = try? await gerente.restaurar() }
            await avisarSeMudou()
            return (disponivel, nil)
        case "sessao:estado":
            await restauracao.value
            return (await estado(), nil)
        case "sessao:login":
            return (await acao { try await $0.entrar(login: texto(0), senha: texto(1)) }, nil)
        case "sessao:selecionar-empresa":
            guard let id = UUID(uuidString: texto(0)) else { return (["ok": false, "erro": "Empresa inválida."], nil) }
            return (await acao { try await $0.selecionarEmpresa(id) }, nil)
        case "sessao:trocar-senha":
            return (await acao { try await $0.trocarSenha(atual: texto(0), nova: texto(1)) }, nil)
        case "sessao:sair":
            await gerente.sair()
            await avisarSeMudou()
        case "sessao:recarregar":
            _ = try? await gerente.restaurar()
            await avisarSeMudou()
        case "api:requisitar":
            let resposta = await requisitar(args.first as? [String: Any] ?? [:])
            await avisarSeMudou()
            return (resposta, nil)
        case "app:versao":
            return (Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String ?? "", nil)
        case "janela:tema":
            pagina?.window?.overrideUserInterfaceStyle = texto(0) == "escuro" ? .dark : .light
        case "impressao:imprimir", "impressao:salvar-pdf":
            return (imprimir(), nil)
        default:
            return (nil, "Ainda não disponível no iPad.")
        }
        return (nil, nil)
    }

    private func acao(_ executar: (GerenteDeSessao) async throws -> Void) async -> [String: Any] {
        do {
            try await executar(gerente)
            await avisarSeMudou()
            return ["ok": true]
        } catch {
            await avisarSeMudou()
            return ["ok": false, "erro": (error as? FalhaDeSessao)?.mensagem ?? MensagemDeErro.generica]
        }
    }

    private func requisitar(_ pedido: [String: Any]) async -> [String: Any] {
        let resposta = await gerente.requisitar(
            metodo: pedido["metodo"] as? String ?? "GET",
            caminho: pedido["caminho"] as? String ?? "",
            cabecalhos: pedido["cabecalhos"] as? [String: String] ?? [:],
            corpo: (pedido["corpo"] as? String).map { Data($0.utf8) })
        return ["status": resposta.status, "cabecalhos": resposta.cabecalhos,
                "corpo": String(decoding: resposta.dados, as: UTF8.self)]
    }

    private func imprimir() -> [String: Any] {
        guard let pagina else { return ["ok": false, "erro": "Nada para imprimir."] }
        let impressao = UIPrintInteractionController.shared
        impressao.printFormatter = pagina.viewPrintFormatter()
        impressao.present(animated: true)
        return ["ok": true]
    }

    private func estado() async -> [String: Any] {
        let s = await gerente.sessao
        let id = { (uuid: UUID?) -> Any in uuid.map { $0.uuidString.lowercased() as Any } ?? NSNull() }
        let ou = { (texto: String?) -> Any in texto.map { $0 as Any } ?? NSNull() }
        return [
            "servidor": "app",
            "autenticado": s != nil,
            "usuarioNome": s?.usuarioNome ?? "",
            "usuarioLogin": s?.usuarioLogin ?? "",
            "usuarioFotoUrl": ou(s?.usuarioFotoUrl),
            "deveTrocarSenha": s?.deveTrocarSenha ?? false,
            "administrador": s?.administrador ?? false,
            "empresaAtivaId": id(s?.empresaAtivaId),
            "empresas": (s?.empresas ?? []).map { empresa -> [String: Any] in
                ["id": id(empresa.id), "nome": empresa.nome, "logoUrl": ou(empresa.logoUrl), "cor": ou(empresa.cor)]
            },
        ]
    }

    private func avisarSeMudou() async {
        let novo = await estado()
        guard let dados = try? JSONSerialization.data(withJSONObject: novo, options: .sortedKeys) else { return }
        let json = String(decoding: dados, as: UTF8.self)
        guard json != ultimoEstado else { return }
        ultimoEstado = json
        pagina?.evaluateJavaScript("window.__clezarSessao?.(\(json))", completionHandler: nil)
    }

    /// O `window.clezar` da página, com o mesmo formato do preload do desktop.
    static let script = """
    (() => {
      document.documentElement.dataset.plataforma = "ipad";
      const chamar = (canal, ...args) => window.webkit.messageHandlers.clezar.postMessage({ canal, args });
      const ouvintes = new Set();
      window.__clezarSessao = (estado) => ouvintes.forEach((ouvinte) => ouvinte(estado));
      const nada = () => () => {};
      const fora = async () => ({ ok: false, erro: "Ainda não disponível no iPad." });
      window.clezar = {
        app: { versao: () => chamar("app:versao") },
        janela: { tema: (tema) => chamar("janela:tema", tema) },
        servidor: {
          disponivel: () => chamar("servidor:disponivel"),
          // O iPad é instalado pelo Mac e não se atualiza sozinho. Sem resposta aqui, o login nunca aparece.
          versao: async () => ({ exigeAtualizar: false, atual: "", minima: "", link: "" }),
          baixarNovaVersao: async () => {},
        },
        sessao: {
          estado: () => chamar("sessao:estado"),
          login: (login, senha) => chamar("sessao:login", login, senha),
          selecionarEmpresa: (id) => chamar("sessao:selecionar-empresa", id),
          trocarSenha: (atual, nova) => chamar("sessao:trocar-senha", atual, nova),
          sair: () => chamar("sessao:sair"),
          recarregar: () => chamar("sessao:recarregar"),
          aoMudar: (ouvinte) => { ouvintes.add(ouvinte); return () => ouvintes.delete(ouvinte); },
        },
        api: { requisitar: (requisicao) => chamar("api:requisitar", requisicao) },
        impressao: { salvarPdf: () => chamar("impressao:salvar-pdf"), imprimir: () => chamar("impressao:imprimir") },
        endereco: { consultarCep: fora, localizar: fora, cidades: fora },
        whatsapp: { aoReceberEvento: nada },
        atualizacao: { estado: async () => ({ status: "nenhuma" }), instalar: async () => {}, verificar: async () => {}, aoMudar: nada },
      };
    })();
    """
}
