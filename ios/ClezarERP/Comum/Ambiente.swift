import Nucleo
import SwiftUI

extension EnvironmentValues {
    /// Preenchido pela área logada.
    @Entry var repositorio = Repositorio(gerente: ClezarERPApp.criarGerente())
    /// Muda a cada gravação ou cancelamento: as listas buscam de novo.
    @Entry var revisao = 0
    /// Muda quando a pessoa toca de novo na aba em que já está.
    @Entry var voltarAoTopo = 0
    /// iPad com espaço de sobra: telas no desenho do desktop. Estreito (tela dividida) volta ao do iPhone.
    @Entry var telaAmpla = false
    /// Abre um lançamento novo (o "+" das listagens e os botões do Início).
    @Entry var criarPedido: @MainActor @Sendable (TipoDePedido) -> Void = { _ in }
    /// Fecha o lançamento aberto: no iPhone ele cobre a tela, no iPad fica no meio dela.
    @Entry var fecharLancamento: @MainActor @Sendable () -> Void = {}
}
