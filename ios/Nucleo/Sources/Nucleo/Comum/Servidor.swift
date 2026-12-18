import Foundation

public enum Servidor {
    /// Produção (ADR 0027). Só responde dentro do Tailscale.
    public static let producao = URL(string: "https://clezarerp.clezarhub.com.br")!

    /// O usuário não escolhe o servidor. Em desenvolvimento, a variável `CLEZAR_SERVIDOR` aponta para a API local.
    public static func doApp(desenvolvimento: Bool, ambiente: [String: String]) -> URL {
        guard desenvolvimento, let valor = ambiente["CLEZAR_SERVIDOR"], let url = URL(string: valor) else { return producao }
        return url
    }
}
