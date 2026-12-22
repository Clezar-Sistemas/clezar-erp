import Foundation
import Security

/// Onde o refresh token sobrevive ao fechamento do app.
public protocol CofreDoToken: Sendable {
    func ler() -> String?
    func gravar(_ token: String?)
}

/// Keychain do aparelho: não vai para backup nem para outro aparelho (ADR 0003).
public struct CofreNoKeychain: CofreDoToken {
    private let servico: String

    public init(servico: String = "br.com.clezarhub.erp") {
        self.servico = servico
    }

    private var consulta: [String: Any] {
        [kSecClass as String: kSecClassGenericPassword,
         kSecAttrService as String: servico,
         kSecAttrAccount as String: "refreshToken"]
    }

    public func ler() -> String? {
        var busca = consulta
        busca[kSecReturnData as String] = true
        var achado: CFTypeRef?
        guard SecItemCopyMatching(busca as CFDictionary, &achado) == errSecSuccess,
              let dados = achado as? Data else { return nil }
        return String(data: dados, encoding: .utf8)
    }

    public func gravar(_ token: String?) {
        SecItemDelete(consulta as CFDictionary)
        guard let token else { return }
        var item = consulta
        item[kSecValueData as String] = Data(token.utf8)
        item[kSecAttrAccessible as String] = kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly
        SecItemAdd(item as CFDictionary, nil)
    }
}
