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
            .arrastarPelaBorda(voltar: { fechar() })
            .background(Color.fundo.ignoresSafeArea())
            .navigationTitle(titulo)
            .navigationBarTitleDisplayMode(.inline)
            .searchable(text: $busca, placement: .navigationBarDrawer(displayMode: .always), prompt: "Nome ou telefone")
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { SetaDeVoltar { fechar() } }
                if permiteCriar {
                    ToolbarItem(placement: .primaryAction) {
                        Button("Novo cliente", systemImage: "person.badge.plus") { criando = true }
                    }
                }
            }
            .sheet(isPresented: $criando) {
                NovoClienteView(caminho: caminho, nomeInicial: busca) { id in Task { await usar(id) } }
            }
        }
    }

    private func usar(_ id: UUID) async {
        await modelo.executar {
            let pessoa: Pessoa = try await repositorio.obter("\(caminho)/\(id)")
            escolher(pessoa)
            fechar()
        }
    }
}

/// A pessoa como primeiro passo do lançamento: um toque escolhe e segue.
struct PassoDePessoa: View {
    let caminho: String
    var permiteCriar = false
    let escolher: (Pessoa) -> Void

    @Environment(\.repositorio) private var repositorio
    @Environment(ModeloDaSessao.self) private var modelo
    @State private var busca = ""
    @State private var criando = false

    var body: some View {
        VStack(spacing: 0) {
            HStack(spacing: 10) {
                CampoDeBusca(dica: "Nome ou telefone", texto: $busca)
                if permiteCriar { BotaoDeNovo(rotulo: "Novo cliente", modulo: .cadastros) { criando = true } }
            }
            .padding(.horizontal, 16)
            .padding(.vertical, 10)
            ListaPaginada(caminho: caminho, ordenar: "nome:asc", vazio: "Ninguém encontrado", busca: busca) { (p: Pessoa) in
                Button { escolher(p) } label: {
                    LinhaDeRegistro(titulo: p.nome, subtitulo: [p.telefone, p.cidade].compactMap { $0 }.joined(separator: " · "))
                }
            }
            .contentMargins(.top, 0, for: .scrollContent)
        }
        .sheet(isPresented: $criando) {
            NovoClienteView(caminho: caminho, nomeInicial: busca) { id in
                Task {
                    await modelo.executar { escolher(try await repositorio.obter("\(caminho)/\(id)")) }
                }
            }
        }
    }
}
