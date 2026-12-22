import Nucleo
import SwiftUI

struct NovoClienteView: View {
    var caminho = "api/vendas/clientes"
    var nomeInicial = ""
    let cadastrado: (UUID) -> Void

    @Environment(\.dismiss) private var fechar
    @Environment(\.repositorio) private var repositorio
    @Environment(ModeloDaSessao.self) private var modelo
    @State private var nome = ""
    @State private var telefone = ""
    @State private var chave = ChaveDeEnvio()

    var body: some View {
        FormularioDeCadastro(titulo: "Novo cliente", modulo: .cadastros, acao: "Cadastrar cliente",
                             motivo: nome.trimmingCharacters(in: .whitespaces).count < 2 ? "Informe o nome." : nil,
                             gravar: gravar) {
            Secao(titulo: "Cliente", icone: "icone-usuario") {
                CampoDeEntrada(rotulo: "Nome", texto: $nome)
                CampoDeEntrada(rotulo: "Telefone com DDD (opcional)", texto: $telefone)
                    .keyboardType(.phonePad)
            }
        }
        .onAppear { if nome.isEmpty { nome = nomeInicial } }
    }

    private func gravar() async {
        let novo = ClienteNovo(nome: nome, telefone: telefone)
        await modelo.executar {
            let gravado = try await repositorio.criar(caminho, novo, chave: chave.para(novo))
            cadastrado(gravado.id)
            fechar()
        }
    }
}
