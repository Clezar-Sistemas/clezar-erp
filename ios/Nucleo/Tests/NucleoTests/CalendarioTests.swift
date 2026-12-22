import Foundation
import Testing
@testable import Nucleo

private func encomenda(status: String, prazo: String = "NoPrazo", pedidas: Int = 10, fabricadas: Int = 0) -> EncomendaResumo {
    EncomendaResumo(id: UUID(), referencia: "ENC-1", cliente: "Ana", previsaoDeEntrega: "2026-12-20", horaDeEntrega: nil,
                    status: status, prazo: prazo, pedidas: pedidas, fabricadas: fabricadas, total: 0)
}

@Test func situacaoSegueAsRegrasDoDesktop() {
    #expect(encomenda(status: "Entregue", prazo: "Atrasada").situacao == nil)
    #expect(encomenda(status: "Pronta", prazo: "Atrasada").situacao == .atrasada)
    #expect(encomenda(status: "EmProducao", fabricadas: 3).situacao == .parcial)
    #expect(encomenda(status: "EmProducao").situacao == .producao)
    #expect(encomenda(status: "Aberta").situacao == .novo)
}

@Test func mesComecaNoDomingoEViraOAno() {
    let dezembro = MesDoCalendario(ano: 2026, mes: 12)

    #expect(dezembro.vaziosNoInicio == 2)
    #expect(dezembro.quantidadeDeDias == 31)
    #expect(dezembro.somando(1) == MesDoCalendario(ano: 2027, mes: 1))
    #expect(dezembro.iso(dia: 5) == "2026-12-05")
}
