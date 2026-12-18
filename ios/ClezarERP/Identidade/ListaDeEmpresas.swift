import Nucleo
import SwiftUI

/// Aparece quando o usuário tem mais de uma empresa (com uma só, a API já entra nela).
struct ListaDeEmpresas: View {
    @Environment(ModeloDaSessao.self) private var modelo
    let sessao: SessaoAutenticada

    var body: some View {
        VStack(spacing: 10) {
            Text("Escolha a empresa")
                .font(.headline)

            if sessao.empresas.isEmpty {
                Text(sessao.administrador
                    ? "A administração é feita no computador."
                    : "Seu usuário não está vinculado a nenhuma empresa ativa. Procure o administrador.")
                    .foregroundStyle(Color.suave)
                    .multilineTextAlignment(.center)
            }
            // Com muitas empresas a lista rola dentro do próprio espaço.
            ScrollView {
                VStack(spacing: 10) {
                    ForEach(sessao.empresas) { empresa in
                        BotaoDeEmpresa(empresa: empresa) {
                            Task { await modelo.selecionarEmpresa(empresa.id) }
                        }
                        .disabled(modelo.ocupado)
                    }
                }
                .padding(.vertical, 1)
            }
            .scrollBounceBehavior(.basedOnSize)

            Button("Sair") { Task { await modelo.sair() } }
                .foregroundStyle(Color.suave)
                .frame(minHeight: 44)
        }
    }
}

private struct BotaoDeEmpresa: View {
    let empresa: Empresa
    let aoEscolher: () -> Void

    var body: some View {
        Button(action: aoEscolher) {
            HStack(spacing: 12) {
                Text(empresa.nome.prefix(1).uppercased())
                    .font(.headline)
                    .foregroundStyle(.white)
                    .frame(width: 36, height: 36)
                    .background(Color(hex: empresa.cor) ?? Color.suave, in: .circle)
                    .accessibilityHidden(true)
                Text(empresa.nome)
                    .multilineTextAlignment(.leading)
                Spacer()
                Image(systemName: "chevron.right")
                    .foregroundStyle(Color.suave)
                    .accessibilityHidden(true)
            }
            .padding(.horizontal, 14)
            .frame(minHeight: 60)
            .contentShape(.rect)
            .overlay(RoundedRectangle(cornerRadius: 12).stroke(Color.bordaCampo))
        }
        .buttonStyle(.plain)
    }
}
