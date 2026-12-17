import Nucleo
import SwiftUI

struct NovaFichaView: View {
    let gravada: (RegistroGravado) -> Void

    @Environment(\.fecharLancamento) private var fechar
    @Environment(\.telaAmpla) private var ampla
    @Environment(\.repositorio) private var repositorio
    @Environment(ModeloDaSessao.self) private var modelo
    @State private var revendedor: Pessoa?
    @State private var escolhendo = false
    @State private var prazo = Calendar.current.date(byAdding: .day, value: 30, to: .now) ?? .now
    @State private var carrinho = Carrinho(tipoDePreco: .atacado)
    @State private var observacao = ""
    @State private var desfazer = Desfazer()
    @State private var gravando = false
    @State private var chave = ChaveDeEnvio()

    var body: some View {
        FormularioPadrao(titulo: "Nova ficha", modulo: .fichas, pecas: carrinho.pecas, total: carrinho.total,
                         acao: "Enviar ficha",
                         motivo: Lancamento.motivoDaFicha(temRevendedor: revendedor != nil, carrinho),
                         gravando: gravando, temDados: !carrinho.vazio || revendedor != nil, desfazer: desfazer,
                         gravar: { Task { await gravar() } }) {
            Secao(passo: 1, titulo: "Revendedor", icone: "icone-usuario", pronto: revendedor != nil) {
                LinhaDeEscolha(texto: revendedor?.nome ?? "Escolher revendedor", detalhe: revendedor?.telefone) { escolhendo = true }
                DatePicker("Prazo de acerto", selection: $prazo, in: Date.now..., displayedComponents: .date)
                    .environment(\.locale, Locale(identifier: "pt_BR"))
                    .frame(minHeight: 44)
            }
        } principal: {
            SecaoDeItens(passo: 2, carrinho: $carrinho, desfazer: desfazer)
        } depois: {
            if ampla { ResumoDoLancamento(pecas: carrinho.pecas, total: carrinho.total, rotuloDoTotal: "Valor no atacado") { EmptyView() } }
            Secao(titulo: "Observação (opcional)", icone: "icone-nota") {
                TextField("Observação", text: $observacao, axis: .vertical)
                    .padding(12)
                    .background(Color.campo, in: .rect(cornerRadius: 12))
            }
        }
        .sheet(isPresented: $escolhendo) {
            SeletorDePessoa(titulo: "Revendedor", caminho: "api/fichas/revendedores") { revendedor = $0 }
        }
        .avisos(Bindable(modelo).aviso)
    }

    private func gravar() async {
        guard let revendedor else { return }
        gravando = true
        defer { gravando = false }
        let ficha = FichaNova(revendedorId: revendedor.id, dataDeEnvio: MesDoCalendario.hoje(),
                              prazo: MesDoCalendario.hoje(prazo), carrinho: carrinho, observacao: observacao)
        if await modelo.executar({
            gravada(try await repositorio.criar("api/fichas", ficha, chave: chave.para(ficha)))
        }) {
            fechar()
        }
    }
}
