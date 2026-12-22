import Foundation

/// O que a pessoa lê quando o servidor recusa. Nenhum texto técnico passa daqui para a tela.
public enum MensagemDeErro {
    public static let generica = "Não foi possível concluir. Tente de novo em instantes."

    private struct Problema: Decodable {
        let title: String?
        let errors: [String: [String]]?
    }

    public static func paraUsuario(status: Int, corpo: Data) -> String {
        let problema = try? JSONDecoder().decode(Problema.self, from: corpo)
        switch status {
        case 400:
            // O motivo de verdade está no campo recusado; o título só diz que algo está errado.
            let primeiro = problema?.errors?.sorted { $0.key < $1.key }.first?.value.first
            return primeiro ?? problema?.title ?? "Confira os dados e tente de novo."
        case 401: return problema?.title ?? "Sua sessão expirou. Entre novamente."
        case 403: return "Seu usuário não tem acesso a isto. Procure o administrador."
        case 404: return "Este registro não existe mais ou foi removido."
        case 409, 422, 429: return problema?.title ?? generica
        default: return "Algo deu errado. Tente de novo em instantes; se continuar, avise o suporte."
        }
    }
}
