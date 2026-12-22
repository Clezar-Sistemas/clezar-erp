import Nucleo
import SwiftUI

/// O cadastro completo de cliente ou revendedor, novo ou em edição.
struct FormularioDePessoa: View {
    let caminho: String
    var id: UUID?
    var inicial = CadastroDePessoa()
    let gravado: (UUID) -> Void

    @Environment(\.dismiss) private var fechar
    @Environment(\.repositorio) private var repositorio
    @Environment(ModeloDaSessao.self) private var modelo
    @State private var dados = CadastroDePessoa()
    @State private var comissao = ""
    @State private var chave = ChaveDeEnvio()
    @State private var carregado = false

    private var revendedor: Bool { caminho.contains("revendedores") }
    private var quem: String { revendedor ? "revendedor" : "cliente" }

    var body: some View {
        FormularioDeCadastro(titulo: id == nil ? "Novo \(quem)" : "Editar \(quem)", modulo: revendedor ? .fichas : .cadastros,
                             acao: id == nil ? "Cadastrar \(quem)" : "Salvar",
                             motivo: dados.nome.trimmingCharacters(in: .whitespaces).count < 2 ? "Informe o nome." : nil,
                             gravar: gravar) {
            Secao(titulo: "Dados", icone: "icone-usuario") {
                CampoDeCadastro(rotulo: "Nome", texto: $dados.nome, maiusculas: .words)
                campo("CPF ou CNPJ", \.documento, .numbersAndPunctuation)
                campo("Telefone com DDD", \.telefone, .phonePad)
                campo("E-mail", \.email, .emailAddress, .never)
                if revendedor {
                    CampoDeCadastro(rotulo: "Comissão padrão (%)", texto: $comissao, teclado: .decimalPad)
                }
            }
            Secao(titulo: "Endereço", icone: "icone-cadastros") {
                campo("CEP", \.cep, .numberPad)
                campo("Rua", \.logradouro)
                campo("Número", \.numero, .numbersAndPunctuation)
                campo("Complemento", \.complemento)
                campo("Bairro", \.bairro)
                campo("Cidade", \.cidade)
                campo("UF", \.uf, .default, .characters)
            }
            Secao(titulo: "Observação", icone: "icone-produto") {
                campo("Anotações", \.observacao)
            }
        }
        .onAppear {
            guard !carregado else { return }
            carregado = true
            dados = inicial
            comissao = inicial.comissaoPadrao.map { "\($0)".replacingOccurrences(of: ".", with: ",") } ?? ""
        }
    }

    private func campo(_ rotulo: String, _ chave: WritableKeyPath<CadastroDePessoa, String?>,
                       _ teclado: UIKeyboardType = .default,
                       _ maiusculas: TextInputAutocapitalization = .sentences) -> some View {
        CampoDeCadastro(rotulo: rotulo, texto: Binding(get: { dados[keyPath: chave] ?? "" },
                                                       set: { dados[keyPath: chave] = $0.isEmpty ? nil : $0 }),
                        teclado: teclado, maiusculas: maiusculas)
    }

    private func gravar() async {
        var envio = dados
        envio.nome = envio.nome.trimmingCharacters(in: .whitespaces)
        if revendedor { envio.comissaoPadrao = Decimal(string: comissao.replacingOccurrences(of: ",", with: ".")) }
        await modelo.executar {
            let gravada = if let id {
                try await repositorio.alterar("\(caminho)/\(id)", envio)
            } else {
                try await repositorio.criar(caminho, envio, chave: chave.para(envio))
            }
            gravado(gravada.id)
            fechar()
        }
    }
}

struct NovoClienteView: View {
    var caminho = "api/vendas/clientes"
    var nomeInicial = ""
    let cadastrado: (UUID) -> Void

    var body: some View {
        var inicial = CadastroDePessoa()
        inicial.nome = nomeInicial
        return FormularioDePessoa(caminho: caminho, inicial: inicial, gravado: cadastrado)
    }
}

/// Tudo o que está gravado de um cliente ou revendedor, com o botão de editar.
struct DetalheDaPessoaView: View {
    let caminho: String
    let id: UUID

    @State private var editando: Edicao?
    @State private var recarga = 0

    private struct Edicao: Identifiable {
        let id = UUID()
        let dados: CadastroDePessoa
    }

    var body: some View {
        Carregado(caminho: "\(caminho)/\(id)") { (p: CadastroDePessoa) in
            List {
                Section("Contato") {
                    LinhaDeConsulta(rotulo: "Telefone", valor: p.telefone)
                    LinhaDeConsulta(rotulo: "E-mail", valor: p.email)
                    LinhaDeConsulta(rotulo: "CPF ou CNPJ", valor: p.documento)
                    LinhaDeConsulta(rotulo: "Comissão", valor: p.comissaoPadrao.map { "\($0)%" })
                    if let url = whatsapp(p.telefone) { Link("Abrir no WhatsApp", destination: url) }
                }
                Section("Endereço") {
                    LinhaDeConsulta(rotulo: "Rua", valor: [p.logradouro, p.numero, p.complemento].compactMap { $0 }.joined(separator: ", "))
                    LinhaDeConsulta(rotulo: "Bairro", valor: p.bairro)
                    LinhaDeConsulta(rotulo: "Cidade", valor: [p.cidade, p.uf].compactMap { $0 }.joined(separator: " / "))
                    LinhaDeConsulta(rotulo: "CEP", valor: p.cep)
                }
                if let observacao = p.observacao, !observacao.isEmpty {
                    Section("Observação") { Text(observacao) }
                }
            }
            .navigationTitle(p.nome)
            .toolbar { Button("Editar") { editando = Edicao(dados: p) } }
        }
        .id(recarga)
        .scrollContentBackground(.hidden)
        .background(Color.fundo.ignoresSafeArea())
        .sheet(item: $editando) { edicao in
            FormularioDePessoa(caminho: caminho, id: id, inicial: edicao.dados) { _ in recarga += 1 }
        }
    }

    private func whatsapp(_ telefone: String?) -> URL? {
        let digitos = (telefone ?? "").filter(\.isNumber)
        guard digitos.count >= 10 else { return nil }
        return URL(string: "https://wa.me/\(digitos.count <= 11 ? "55" + digitos : digitos)")
    }
}
