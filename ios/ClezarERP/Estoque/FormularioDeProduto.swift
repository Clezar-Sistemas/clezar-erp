import Nucleo
import PhotosUI
import SwiftUI

/// O cadastro completo do produto, novo ou em edição.
struct FormularioDeProduto: View {
    var produto: ProdutoCompleto?
    let gravado: () -> Void

    @Environment(\.dismiss) private var fechar
    @Environment(\.repositorio) private var repositorio
    @Environment(ModeloDaSessao.self) private var modelo
    @State private var dados = PedidoDeProduto()
    @State private var varejo = 0
    @State private var atacado = 0
    @State private var custo = 0
    @State private var marcas: [Opcao] = []
    @State private var colecoes: [Opcao] = []
    @State private var composicoes: [Opcao] = []
    @State private var categorias: [Categoria] = []
    @State private var grades: [GradeComTamanhos] = []
    @State private var estoque: [String: String] = [:]
    @State private var precos: [String: Int] = [:]
    @State private var precosDeAtacado: [String: Int] = [:]
    @State private var fotos: [PhotosPickerItem] = []
    @State private var chave = ChaveDeEnvio()
    @State private var carregado = false

    private var tamanhos: [String] {
        produto?.skus.map(\.tamanho) ?? grades.first { $0.id == dados.gradeId }?.tamanhos ?? []
    }

    private var motivo: String? {
        if dados.nome.trimmingCharacters(in: .whitespaces).count < 2 { return "Informe o nome." }
        if dados.marcaId == nil { return "Escolha a marca." }
        if dados.gradeId == nil { return "Escolha a grade." }
        return nil
    }

    var body: some View {
        FormularioDeCadastro(titulo: produto == nil ? "Novo produto" : "Editar produto", modulo: .estoque,
                             acao: produto == nil ? "Cadastrar produto" : "Salvar", motivo: motivo, gravar: gravar) {
            Secao(titulo: "Produto", icone: "icone-produto") {
                CampoDeCadastro(rotulo: "Nome", texto: $dados.nome)
                CampoDeCadastro(rotulo: "Referência (em branco, o sistema numera)", texto: $dados.referencia, maiusculas: .characters)
                EscolhaDeCadastro(rotulo: "Marca", marcada: $dados.marcaId, opcoes: marcas.map { ($0.id, $0.nome) })
                EscolhaDeCadastro(rotulo: "Coleção", marcada: $dados.colecaoId, opcoes: colecoes.map { ($0.id, $0.nome) }, vazio: "Sem coleção")
                EscolhaDeCadastro(rotulo: "Composição", marcada: $dados.composicaoId, opcoes: composicoes.map { ($0.id, $0.nome) }, vazio: "Sem composição")
                EscolhaDeCadastro(rotulo: "Categoria", marcada: $dados.categoriaId, opcoes: categorias.map { ($0.id, $0.caminho) }, vazio: "Sem categoria")
                Picker("Modalidade", selection: $dados.fechado) {
                    Text("Aberto").tag(false)
                    Text("Fechado").tag(true)
                }
                .pickerStyle(.segmented)
                if let produto {
                    LinhaDeConsulta(rotulo: "Grade (não muda)", valor: produto.grade)
                } else {
                    EscolhaDeCadastro(rotulo: "Grade (tamanhos)", marcada: $dados.gradeId, opcoes: grades.map { ($0.id, $0.nome) })
                }
            }
            Secao(titulo: "Preços", icone: "icone-financeiro") {
                CampoDeValor(titulo: "Varejo", centavos: $varejo)
                CampoDeValor(titulo: "Atacado", centavos: $atacado)
                CampoDeValor(titulo: "Custo", centavos: $custo)
                Toggle("Preço por tamanho", isOn: $dados.precoPorTamanho)
                if dados.precoPorTamanho {
                    ForEach(tamanhos, id: \.self) { tamanho in
                        CampoDeValor(titulo: "\(tamanho) varejo", centavos: centavos($precos, tamanho))
                        CampoDeValor(titulo: "\(tamanho) atacado", centavos: centavos($precosDeAtacado, tamanho))
                    }
                }
            }
            if produto == nil {
                if !tamanhos.isEmpty {
                    Secao(titulo: "Estoque inicial", icone: "icone-estoque") {
                        ForEach(tamanhos, id: \.self) { tamanho in
                            HStack {
                                Text("Tamanho \(tamanho)")
                                Spacer()
                                TextField("0", text: Binding(get: { estoque[tamanho] ?? "" }, set: { estoque[tamanho] = $0.filter(\.isNumber) }))
                                    .keyboardType(.numberPad)
                                    .multilineTextAlignment(.trailing)
                                    .frame(width: 90, height: 44)
                                    .padding(.horizontal, 10)
                                    .background(Color.campo, in: .rect(cornerRadius: 10))
                            }
                        }
                    }
                }
                Secao(titulo: "Fotos", icone: "icone-produto") {
                    PhotosPicker(selection: $fotos, maxSelectionCount: 6, matching: .images) {
                        Label(fotos.isEmpty ? "Escolher fotos" : "\(fotos.count) foto(s) escolhida(s)", systemImage: "camera")
                            .frame(maxWidth: .infinity, minHeight: 44)
                    }
                }
            }
        }
        .task { await carregar() }
    }

    private func centavos(_ valores: Binding<[String: Int]>, _ tamanho: String) -> Binding<Int> {
        Binding(get: { valores.wrappedValue[tamanho] ?? 0 }, set: { valores.wrappedValue[tamanho] = $0 })
    }

    private func emCentavos(_ valor: Decimal?) -> Int { valor.map { NSDecimalNumber(decimal: $0 * 100).intValue } ?? 0 }

    private func carregar() async {
        guard !carregado else { return }
        carregado = true
        if let produto {
            dados = PedidoDeProduto(produto)
            varejo = emCentavos(produto.precoVarejo)
            atacado = emCentavos(produto.precoAtacado)
            custo = emCentavos(produto.custo)
            for sku in produto.skus {
                precos[sku.tamanho] = emCentavos(sku.precoVarejo)
                precosDeAtacado[sku.tamanho] = emCentavos(sku.precoAtacado)
            }
        }
        await modelo.executar {
            marcas = try await lista("api/estoque/marcas")
            colecoes = try await lista("api/estoque/colecoes")
            composicoes = try await lista("api/estoque/composicoes")
            grades = try await lista("api/estoque/grades")
            categorias = try await repositorio.obter("api/estoque/categorias/arvore")
            // Com uma só, já vem escolhida.
            if produto == nil {
                if marcas.count == 1 { dados.marcaId = marcas.first?.id }
                if grades.count == 1 { dados.gradeId = grades.first?.id }
            }
        }
    }

    private func lista<Item: Decodable & Sendable>(_ caminho: String) async throws -> [Item] {
        let pagina: Pagina<Item> = try await repositorio.pagina(caminho, tamanho: 100, ordenar: "nome:asc")
        return pagina.itens
    }

    private func gravar() async {
        var envio = dados
        envio.precoVarejo = Decimal(varejo) / 100
        envio.precoAtacado = Decimal(atacado) / 100
        envio.custo = custo == 0 ? nil : Decimal(custo) / 100
        // Em branco, o tamanho usa o preço do produto.
        envio.precosDosTamanhos = envio.precoPorTamanho ? tamanhos.map {
            PrecoDoTamanho(tamanho: $0,
                           precoVarejo: precos[$0].flatMap { $0 == 0 ? nil : Decimal($0) / 100 },
                           precoAtacado: precosDeAtacado[$0].flatMap { $0 == 0 ? nil : Decimal($0) / 100 })
        } : nil
        if produto == nil {
            envio.estoqueInicial = tamanhos.compactMap { tamanho in
                estoque[tamanho].flatMap(Int.init).map { EstoqueDoTamanho(tamanho: tamanho, quantidade: $0) }
            }
        }
        await modelo.executar {
            if let produto {
                _ = try await repositorio.alterar("api/estoque/produtos/\(produto.id)", envio)
            } else {
                let novo = try await repositorio.criar("api/estoque/produtos", envio, chave: chave.para(envio))
                var falhas = 0
                for foto in fotos {
                    guard let bytes = await FotoEscolhida.preparar(foto) else { falhas += 1; continue }
                    let enviada: RegistroGravado? = try? await repositorio.enviar("api/estoque/produtos/\(novo.id)/imagens", FotoNova(bytes))
                    if enviada == nil { falhas += 1 }
                }
                modelo.aviso = falhas == 0 ? "\(envio.nome) cadastrado." : "Cadastrado, mas \(falhas) foto(s) não subiram."
            }
            gravado()
            fechar()
        }
    }
}
