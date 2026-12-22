import Foundation
import Testing
@testable import Nucleo

private func saldo(_ nome: String, grade: String = "Infantil", ativo: Bool = true, _ tamanhos: [(String, Int, Int)]) throws -> SaldoDoProduto {
    let lista = tamanhos.map { #"{"tamanho":"\#($0.0)","quantidade":\#($0.1),"reservado":\#($0.2)}"# }.joined(separator: ",")
    let json = #"{"produtoId":"\#(UUID())","referencia":"R","produto":"\#(nome)","grade":"\#(grade)","total":0,"ativo":\#(ativo),"tamanhos":[\#(lista)]}"#
    return try JSONDecoder().decode(SaldoDoProduto.self, from: Data(json.utf8))
}

@Test func mostraAGradeInteiraComQuemTemPecaNaFrente() throws {
    let saldos = [
        try saldo("Zebra", [("4", 3, 1), ("10", 1, 0)]),
        try saldo("Ursinho", [("4", 2, 2), ("6", 0, 0)]),
        try saldo("Antigo", ativo: false, [("4", 5, 0)]),
        try saldo("Listrado", grade: "Adulto", [("M", 1, 0), ("P", 0, 0), ("2", 1, 0)]),
    ]

    #expect(Disponibilidade.produtos(saldos, tamanho: "4", grade: nil).map(\.produto) == ["Zebra", "Ursinho"])
    #expect(Disponibilidade.tamanhos(saldos, grade: nil) == ["2", "4", "6", "10", "P", "M"])
    #expect(Disponibilidade.tamanhos(saldos, grade: "Infantil") == ["4", "6", "10"])
    #expect(Disponibilidade.grades(saldos) == ["Adulto", "Infantil"])
}
