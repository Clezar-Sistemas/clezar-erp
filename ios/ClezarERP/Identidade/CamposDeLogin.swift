import SwiftUI

struct CamposDeLogin: View {
    enum Campo { case login, senha }

    @Environment(ModeloDaSessao.self) private var modelo
    @FocusState.Binding var foco: Campo?
    @State private var login = ""
    @State private var senha = ""

    private var podeEntrar: Bool { !login.isEmpty && !senha.isEmpty && !modelo.ocupado }

    var body: some View {
        VStack(spacing: 18) {
            CampoDeEntrada(rotulo: "Usuário", texto: $login)
                .textContentType(.username)
                .focused($foco, equals: .login)
                .submitLabel(.next)
                .onSubmit { foco = .senha }
            CampoDeEntrada(rotulo: "Senha", texto: $senha, senha: true)
                .textContentType(.password)
                .focused($foco, equals: .senha)
                .submitLabel(.go)
                .onSubmit(entrar)

            Button(action: entrar) {
                // Os dois ocupam o mesmo lugar: o botão não muda de tamanho.
                ZStack {
                    Text("Entrar").opacity(modelo.ocupado ? 0 : 1)
                    if modelo.ocupado { ProgressView().tint(Color.primariaTexto) }
                }
                .font(.headline)
                .foregroundStyle(Color.primariaTexto)
                .frame(maxWidth: .infinity, minHeight: 50)
                .background(Color.primaria, in: .rect(cornerRadius: 12))
            }
            .buttonStyle(.plain)
            .opacity(podeEntrar || modelo.ocupado ? 1 : 0.7)
            .disabled(!podeEntrar)
        }
        // O contorno dos campos não pode ser cortado pelo recorte da animação.
        .padding(.vertical, 1)
    }

    private func entrar() {
        guard podeEntrar else { return }
        foco = nil
        Task { await modelo.entrar(login: login, senha: senha) }
    }
}
