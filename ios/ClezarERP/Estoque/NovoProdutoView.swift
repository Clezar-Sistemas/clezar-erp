import Nucleo
import SwiftUI

/// O essencial de um produto. Fotos, coleção e os demais dados ficam no computador e no iPad.
struct NovoProdutoView: View {
    let cadastrado: () -> Void

    @Environment(\.dismiss) private var fechar
    @Environment(\.repositorio) private var repositorio
    @Environment(ModeloDaSessao.self) private var modelo
    @State private var nome = ""
    @State private var referencia = ""
    @State private var marcas: [Opcao] = []
    @State private var grades: [Opcao] = []
    @State private var marca: UUID?
    @State private var grade: UUID?
    @State private var varejo = 0
    @State private var atacado = 0
    @State private var chave = ChaveDeEnvio()

    private var motivo: String? {
        if nome.trimmingCharacters(in: .whitespaces).count < 2 { return "Informe o nome." }
        if marca == nil { return "Escolha a marca." }
        if grade == nil { return "Escolha a grade." }
        return nil
    }

    var body: some View {
        FormularioDeCadastro(titulo: "Novo produto", modulo: .estoque, acao: "Cadastrar produto",
                             motivo: motivo, gravar: gravar) {
            Secao(titulo: "Produto", icone: "icone-produto") {
                CampoDeEntrada(rotulo: "Nome", texto: $nome)
                CampoDeEntrada(rotulo: "Referência (em branco, o sistema numera)", texto: $referencia)
                escolha("Marca", $marca, marcas)
                escolha("Grade (tamanhos)", $grade, grades)
            }
            Secao(titulo: "Preços", icone: "icone-financeiro") {
                CampoDeValor(titulo: "Varejo", centavos: $varejo)
                CampoDeValor(titulo: "Atacado", centavos: $atacado)
            }
        }
        .task {
            await modelo.executar {
                marcas = try await opcoes("api/estoque/marcas")
                grades = try await opcoes("api/estoque/grades")
                // Com uma só, já vem escolhida.
                if marcas.count == 1 { marca = marcas.first?.id }
                if grades.count == 1 { grade = grades.first?.id }
            }
        }
    }

    private func escolha(_ rotulo: String, _ marcada: Binding<UUID?>, _ opcoes: [Opcao]) -> some View {
        HStack {
            Text(rotulo)
            Spacer()
            Picker(rotulo, selection: marcada) {
                Text("Escolher").tag(UUID?.none)
                ForEach(opcoes) { Text($0.nome).tag(UUID?.some($0.id)) }
            }
            .labelsHidden()
        }
        .frame(minHeight: 44)
    }

    private func opcoes(_ caminho: String) async throws -> [Opcao] {
        let pagina: Pagina<Opcao> = try await repositorio.pagina(caminho, tamanho: 100, ordenar: "nome:asc")
        return pagina.itens
    }

    private func gravar() async {
        guard let marca, let grade else { return }
        let novo = ProdutoNovo(nome: nome, referencia: referencia, marcaId: marca, gradeId: grade,
                               varejo: varejo, atacado: atacado)
        await modelo.executar {
            _ = try await repositorio.criar("api/estoque/produtos", novo, chave: chave.para(novo))
            modelo.aviso = "\(novo.nome) cadastrado."
            cadastrado()
            fechar()
        }
    }
}
