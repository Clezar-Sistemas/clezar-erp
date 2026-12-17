import Nucleo
import SwiftUI

/// Escolhe um cliente ou revendedor; cliente pode ser cadastrado na hora.
struct SeletorDePessoa: View {
    let titulo: String
    let caminho: String
    var permiteCriar = false
    let escolher: (Pessoa) -> Void

    @Environment(\.dismiss) private var fechar
    @Environment(\.repositorio) private var repositorio
    @Environment(ModeloDaSessao.self) private var modelo
    @State private var busca = ""
    @State private var criando = false
    @State private var nome = ""
    @State private var telefone = ""
    @State private var chave = ChaveDeEnvio()

    var body: some View {
        NavigationStack {
            ListaPaginada(caminho: caminho, ordenar: "nome:asc", vazio: "Ninguém encontrado", busca: busca) { (p: Pessoa) in
                Button {
                    escolher(p)
                    fechar()
                } label: {
                    LinhaDeRegistro(titulo: p.nome, subtitulo: [p.telefone, p.cidade].compactMap { $0 }.joined(separator: " · "))
                }
            }
            .background(Color.fundo.ignoresSafeArea())
            .navigationTitle(titulo)
            .navigationBarTitleDisplayMode(.inline)
            .searchable(text: $busca, placement: .navigationBarDrawer(displayMode: .always), prompt: "Nome ou telefone")
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Cancelar") { fechar() } }
                if permiteCriar {
                    ToolbarItem(placement: .primaryAction) {
                        Button("Novo cliente", systemImage: "person.badge.plus") { nome = busca; criando = true }
                    }
                }
            }
            .alert("Novo cliente", isPresented: $criando) {
                TextField("Nome", text: $nome)
                TextField("Telefone com DDD", text: $telefone).keyboardType(.phonePad)
                Button("Cadastrar") { Task { await cadastrar() } }
                Button("Cancelar", role: .cancel) {}
            }
        }
    }

    private func cadastrar() async {
        let novo = ClienteNovo(nome: nome, telefone: telefone)
        await modelo.executar {
            let gravado = try await repositorio.criar(caminho, novo, chave: chave.para(novo))
            let pessoa: Pessoa = try await repositorio.obter("\(caminho)/\(gravado.id)")
            escolher(pessoa)
            fechar()
        }
    }
}
