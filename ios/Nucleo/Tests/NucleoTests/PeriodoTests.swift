import Foundation
import Testing
@testable import Nucleo

@Test func periodoViraOFiltroDeDatas() throws {
    var calendario = Calendar(identifier: .gregorian)
    calendario.timeZone = try #require(TimeZone(identifier: "America/Sao_Paulo"))
    let hoje = try #require(calendario.date(from: DateComponents(year: 2026, month: 3, day: 2, hour: 23)))

    #expect(Periodo.hoje.filtros(hoje: hoje, calendario: calendario) == ["data:2026-03-02..2026-03-02"])
    #expect(Periodo.seteDias.filtros(hoje: hoje, calendario: calendario) == ["data:2026-02-24..2026-03-02"])
    #expect(Periodo.mes.filtros(hoje: hoje, calendario: calendario) == ["data:2026-03-01..2026-03-02"])
    #expect(Periodo.tudo.filtros(hoje: hoje, calendario: calendario).isEmpty)
}
