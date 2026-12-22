import Foundation
import Testing
@testable import Nucleo

/// Os tipos escritos à mão precisam bater com o contrato versionado (ADR 0032).
private func campos(_ esquema: String) throws -> Set<String> {
    let contrato = URL(filePath: #filePath)
        .appending(path: "../../../../../docs/openapi/openapi.json").standardized
    let raiz = try #require(JSONSerialization.jsonObject(with: Data(contentsOf: contrato)) as? [String: Any])
    let componentes = try #require(raiz["components"] as? [String: Any])
    let esquemas = try #require(componentes["schemas"] as? [String: Any])
    let definicao = try #require(esquemas[esquema] as? [String: Any])
    let propriedades = try #require(definicao["properties"] as? [String: Any])
    return Set(propriedades.keys)
}

@Test func sessaoEEmpresaSeguemOContrato() throws {
    #expect(try campos("SessaoAutenticada") == [
        "accessToken", "refreshToken", "expiraEmSegundos", "deveTrocarSenha", "administrador",
        "usuarioNome", "usuarioLogin", "usuarioFotoUrl", "empresaAtivaId", "empresas",
    ])
    #expect(try campos("EmpresaResumo") == ["id", "nome", "logoUrl", "cor"])
}

@Test func resumoDaEncomendaSegueOContrato() throws {
    let usados: Set = ["id", "referencia", "cliente", "previsaoDeEntrega", "horaDeEntrega", "status", "prazo", "pedidas", "fabricadas", "total"]
    #expect(try usados.isSubset(of: campos("EncomendaResumoDto")))
}

@Test func pedidosNovosSeguemOContrato() throws {
    let meio = MeioDePagamento(id: UUID(), nome: "Pix", tipo: "Pix", aceitaParcelas: false)
    let pagamento = PagamentoNovo(meio: meio, centavos: 100, parcelas: 3)
    let venda = VendaNova(clienteId: UUID(), data: "2026-12-01", carrinho: Carrinho(), desconto: 0, pagamentos: [pagamento], observacao: "x")
    let encomenda = EncomendaNova(clienteId: UUID(), dataDoPedido: "2026-12-01", previsao: "2026-12-02", carrinho: Carrinho(), pagamentos: [], vencimentoDoRestante: "2026-12-02", observacao: "x")
    let ficha = FichaNova(revendedorId: UUID(), dataDeEnvio: "2026-12-01", prazo: "2026-12-30", carrinho: Carrinho(), observacao: "x")

    #expect(try chaves(venda).isSubset(of: campos("VendaRequest")))
    #expect(try chaves(encomenda).isSubset(of: campos("EncomendaRequest")))
    #expect(try chaves(ficha).isSubset(of: campos("FichaRequest")))
    #expect(try chaves(pagamento).isSubset(of: campos("PagamentoDaVendaRequest")))
}

@Test func cadastrosSeguemOContrato() throws {
    var produto = PedidoDeProduto()
    produto.marcaId = UUID()
    produto.gradeId = UUID()
    produto.custo = 1
    produto.versao = 1
    produto.estoqueInicial = [EstoqueDoTamanho(tamanho: "P", quantidade: 1)]
    var pessoa = CadastroDePessoa()
    (pessoa.documento, pessoa.cep, pessoa.versao) = ("1", "2", 3)

    #expect(try chaves(produto).isSubset(of: campos("ProdutoRequest")))
    #expect(try chaves(pessoa).isSubset(of: campos("ClienteRequest")))
    #expect(try chaves(Movimentacao(produtoId: UUID(), tipo: "Ajuste", observacao: "x", itens: [])).isSubset(of: campos("MovimentarRequest")))
    #expect(try chaves(Producao(itens: [])).isSubset(of: campos("ProducaoRequest")))
    #expect(try chaves(Resposta(texto: "oi")).isSubset(of: campos("RespostaNaConversaRequest")))
}

private func chaves(_ valor: some Encodable) throws -> Set<String> {
    let objeto = try JSONSerialization.jsonObject(with: JSONEncoder().encode(valor)) as? [String: Any]
    return Set(objeto?.keys.map { $0 } ?? [])
}
