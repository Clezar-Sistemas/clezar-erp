import SwiftUI

struct TrocarSenhaView: View {
    @Environment(ModeloDaSessao.self) private var modelo
    @State private var atual = ""
    @State private var nova = ""
    @State private var confirmacao = ""

    var body: some View {
        Form {
            Section("Troque sua senha para continuar") {
                SecureField("Senha atual", text: $atual).textContentType(.password)
                SecureField("Nova senha", text: $nova).textContentType(.newPassword)
                SecureField("Repita a nova senha", text: $confirmacao).textContentType(.newPassword)
            }
            Button("Trocar senha", systemImage: "key", action: trocar)
                .disabled(atual.isEmpty || nova.isEmpty || confirmacao.isEmpty || modelo.ocupado)
            Button("Sair", systemImage: "rectangle.portrait.and.arrow.right", role: .destructive) {
                Task { await modelo.sair() }
            }
        }
        .larguraDeFormulario()
    }

    private func trocar() {
        guard nova == confirmacao else {
            modelo.aviso = "As senhas novas não são iguais."
            return
        }
        Task { await modelo.trocarSenha(atual: atual, nova: nova) }
    }
}
