import Nucleo
import SwiftUI

/// O topo do desktop: o botão da barra lateral e a empresa, a pesquisa no meio e a saudação à direita.
struct TopoView: View {
    @Binding var expandida: Bool
    let abrir: (ModuloDaBarra) -> Void
    let criar: (TipoDePedido) -> Void

    @State private var pesquisando = false
    @State private var busca = ""

    var body: some View {
        HStack(spacing: 16) {
            HStack(spacing: 12) {
                AlternarBarra(expandida: expandida) { withAnimation(.easeOut(duration: 0.2)) { expandida.toggle() } }
                EmpresaDoTopo()
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            pesquisa
            MenuDoUsuario().frame(maxWidth: .infinity, alignment: .trailing)
        }
        .padding(.horizontal, 16)
        .frame(height: 68)
        .background(Color.cartao)
    }

    private var pesquisa: some View {
        Button { pesquisando = true } label: {
            HStack(spacing: 10) {
                Icone("icone-busca", tamanho: 18)
                Text("Pesquisar")
                Spacer()
            }
            .foregroundStyle(Color.suave)
            .padding(.horizontal, 16)
            .frame(maxWidth: 420, minHeight: 44)
            .background(Color.cartao, in: .capsule)
            .overlay(Capsule().stroke(Color.bordaCampo))
        }
        .buttonStyle(.plain)
        .frame(minWidth: 200)
        .popover(isPresented: $pesquisando) { resultados }
    }

    private var resultados: some View {
        let telas: [(String, () -> Void)] =
            ModuloDaBarra.allCases.map { modulo in (modulo.rotulo, { abrir(modulo) }) }
            + TipoDePedido.allCases.map { tipo in (tipo.novo, { criar(tipo) }) }
        let achadas = telas.filter { busca.isEmpty || $0.0.localizedStandardContains(busca) }
        return VStack(spacing: 8) {
            CampoDeBusca(dica: "Nome da tela", texto: $busca)
            ScrollView {
                VStack(spacing: 0) {
                    ForEach(achadas, id: \.0) { tela in
                        Button {
                            pesquisando = false
                            busca = ""
                            tela.1()
                        } label: {
                            Text(tela.0).foregroundStyle(Color.texto)
                                .frame(maxWidth: .infinity, minHeight: 44, alignment: .leading)
                                .contentShape(.rect)
                        }
                        .buttonStyle(.plain)
                    }
                }
                .padding(.horizontal, 8)
            }
        }
        .padding(12)
        .frame(width: 360, height: 420)
    }
}
