import Foundation
import Testing
@testable import Nucleo

private let sku = UUID()

private func carrinho(vezes: Int, saldo: Int, reservado: Int = 0, _ base: Carrinho = Carrinho()) -> Carrinho {
    let tamanho = ProdutoParaVenda.Tamanho(skuId: sku, tamanho: "M", saldo: saldo, reservado: reservado, precoVarejo: Decimal(string: "49.90")!, precoAtacado: 30)
    let produto = ProdutoParaVenda(produtoId: UUID(), referencia: "PJ1", nome: "Pijama", precoVarejo: 0, tamanhos: [tamanho])
    var carrinho = base
    for _ in 0..<vezes { carrinho.adicionar(produto, tamanho) }
    return carrinho
}

@Test func somaEmCentavosEJuntaOMesmoTamanho() {
    let c = carrinho(vezes: 3, saldo: 10)

    #expect(c.linhas.count == 1)
    #expect(c.total == 14970)
    #expect(Dinheiro.decimal(c.total) == Decimal(string: "149.70"))
}

@Test func encomendaSeparaOQueSaiDoEstoqueDoQueVaiProduzir() {
    let c = carrinho(vezes: 5, saldo: 4, reservado: 2, Carrinho(separaProducao: true))

    #expect(c.linhas.map(\.quantidade) == [2, 3])
    #expect(c.linhas.map(\.doEstoque) == [true, false])
}

@Test func fichaUsaOPrecoDeAtacado() {
    #expect(carrinho(vezes: 2, saldo: 5, Carrinho(tipoDePreco: .atacado)).total == 6000)
}

@Test func removerPodeSerDesfeito() {
    var c = carrinho(vezes: 1, saldo: 1)
    let fora = c.remover(c.linhas[0].id)!
    #expect(c.vazio)

    c.restaurar(fora.linha, na: fora.posicao)

    #expect(c.pecas == 1)
    #expect(Dinheiro.centavos(digitados: "R$ 12,50") == 1250)
}

@Test func chaveSoMudaQuandoOPedidoMuda() {
    var chave = ChaveDeEnvio()
    let primeira = chave.para(["revendedor": "a", "peca": "1"])

    #expect(chave.para(["peca": "1", "revendedor": "a"]) == primeira)
    #expect(chave.para(["revendedor": "b", "peca": "1"]) != primeira)
}

@Test func tirarDesfazUmToqueNoTamanho() {
    var c = carrinho(vezes: 2, saldo: 10)

    c.tirar(do: sku)
    #expect(c.quantidade(do: sku) == 1)
    c.tirar(do: sku)
    #expect(c.vazio)
}
