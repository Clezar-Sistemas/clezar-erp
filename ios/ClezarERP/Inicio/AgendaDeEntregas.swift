import Foundation
import Nucleo
import Observation

/// As entregas do mês que está no calendário.
@MainActor
@Observable
final class AgendaDeEntregas {
    private let repositorio: Repositorio

    private(set) var mes = MesDoCalendario(de: .now)
    private(set) var porDia: [String: [EncomendaResumo]] = [:]
    private(set) var carregando = false
    var diaEscolhido = MesDoCalendario.hoje()

    init(repositorio: Repositorio) {
        self.repositorio = repositorio
    }

    func mudarMes(_ meses: Int) {
        mes = mes.somando(meses)
        porDia = [:]
        diaEscolhido = mes == MesDoCalendario(de: .now) ? MesDoCalendario.hoje() : mes.iso(dia: 1)
    }

    /// Devolve a mensagem de falha, se houver.
    func carregar() async -> String? {
        let pedido = mes
        carregando = true
        defer { carregando = false }
        do {
            let itens = try await repositorio.encomendasPrevistas(de: pedido.iso(dia: 1), ate: pedido.iso(dia: pedido.quantidadeDeDias))
            // Trocando de mês depressa, só vale a resposta do mês que está na tela.
            guard pedido == mes else { return nil }
            porDia = Dictionary(grouping: itens.filter { $0.situacao != nil }, by: \.previsaoDeEntrega)
            return nil
        } catch is CancellationError {
            return nil
        } catch let falha as FalhaDeSessao {
            return falha.mensagem
        } catch {
            return MensagemDeErro.generica
        }
    }
}
