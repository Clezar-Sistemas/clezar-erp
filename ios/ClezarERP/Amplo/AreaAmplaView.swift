import Nucleo
import SwiftUI

/// O app no iPad, com o desenho do desktop. O topo e a barra ficam também durante o lançamento.
struct AreaAmplaView<Lancamento: View>: View {
    let empresa: Empresa
    @Binding var modulo: ModuloDaBarra
    @Binding var formulario: TipoDePedido?
    @ViewBuilder let lancamento: (TipoDePedido) -> Lancamento

    @Environment(ModeloDaSessao.self) private var modelo
    @State private var expandida = false
    @State private var toques = 0

    var body: some View {
        VStack(spacing: 0) {
            TopoView(expandida: $expandida, abrir: abrir, criar: criar)
            Color.bordaCampo.frame(height: 0.5)
            HStack(spacing: 0) {
                BarraDeModulos(escolhido: modulo, expandida: expandida, escolher: abrir)
                Color.bordaCampo.frame(width: 0.5)
                ZStack {
                    conteudo
                        .id(modulo)
                        .environment(\.voltarAoTopo, toques)
                        .tint(modulo.cores.tinta)
                        .environment(\.criarPedido, criar)
                        .opacity(formulario == nil ? 1 : 0)
                        .accessibilityHidden(formulario != nil)
                    if let tipo = formulario { lancamento(tipo) }
                }
                .frame(maxWidth: .infinity, maxHeight: .infinity)
            }
        }
        .background(Color.cartao.ignoresSafeArea())
    }

    @ViewBuilder
    private var conteudo: some View {
        if modulo == .inicio {
            InicioView { modulo = ModuloDaBarra($0) }
        } else {
            PilhaDaAba { TelaDoModulo(modulo: modulo, criar: criar) }
        }
    }

    /// Com um lançamento aberto não se troca de tela sem querer: ele sai por Registrar ou Cancelar.
    private func abrir(_ novo: ModuloDaBarra) {
        guard formulario == nil else {
            modelo.aviso = "Registre ou cancele o lançamento antes de sair."
            return
        }
        if novo == modulo { toques += 1 } else { modulo = novo }
    }

    private func criar(_ tipo: TipoDePedido) {
        guard formulario == nil else { return abrir(modulo) }
        modulo = ModuloDaBarra(tipo)
        formulario = tipo
    }
}
