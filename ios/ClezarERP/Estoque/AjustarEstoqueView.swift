import Nucleo
import SwiftUI

/// Entrada, saída ou ajuste do estoque: escolhe o produto e digita por tamanho.
struct AjustarEstoqueView: View {
    @State private var busca = ""
    @State private var escolhido: SaldoDoProduto?

    var body: some View {
        ListaPaginada(caminho: "api/estoque/saldos", ordenar: "produto:asc", vazio: "Nenhum produto", busca: busca) { (p: SaldoDoProduto) in
            Button { escolhido = p } label: {
                HStack(spacing: 12) {
                    FotoDoProduto(endereco: p.imagemUrl)
                    LinhaDeRegistro(titulo: p.produto, subtitulo: p.referencia, valor: "\(p.total) un.")
                }
            }
        }
        .id(escolhido == nil)
        .background(Color.fundo.ignoresSafeArea())
        .navigationTitle("Ajustar estoque")
        .searchable(text: $busca, placement: .navigationBarDrawer(displayMode: .always), prompt: "Nome ou referência")
        .sheet(item: $escolhido) { MovimentarView(produtoId: $0.produtoId, nome: $0.produto) }
    }
}

private struct MovimentarView: View {
    let produtoId: UUID
    let nome: String

    @Environment(\.dismiss) private var fechar
    @Environment(\.repositorio) private var repositorio
    @Environment(ModeloDaSessao.self) private var modelo
    @State private var tipo = "Entrada"
    @State private var skus: [ProdutoCompleto.Sku] = []
    @State private var quantidades: [UUID: String] = [:]
    @State private var observacao = ""
    @State private var chave = UUID()

    private var itens: [Movimentacao.Item] {
        skus.compactMap { sku in
            guard let n = Int(quantidades[sku.id] ?? ""), n != 0 else { return nil }
            return Movimentacao.Item(skuId: sku.id, quantidade: tipo == "Ajuste" ? n : abs(n))
        }
    }

    private var motivo: String? {
        if itens.isEmpty { return "Digite a quantidade de pelo menos um tamanho." }
        if tipo == "Ajuste", observacao.trimmingCharacters(in: .whitespaces).isEmpty { return "Explique o motivo do ajuste." }
        return nil
    }

    var body: some View {
        FormularioDeCadastro(titulo: nome, modulo: .estoque, acao: "Lançar", motivo: motivo, gravar: gravar) {
            Picker("Tipo", selection: $tipo) {
                Text("Entrada").tag("Entrada")
                Text("Saída").tag("Saida")
                Text("Ajuste").tag("Ajuste")
            }
            .pickerStyle(.segmented)
            Secao(titulo: tipo == "Ajuste" ? "Variação (+ soma, − tira)" : "Quantidade", icone: "icone-estoque") {
                ForEach(skus) { sku in
                    HStack {
                        VStack(alignment: .leading) {
                            Text("Tamanho \(sku.tamanho)")
                            Text("\(sku.saldo) em estoque").font(.caption).foregroundStyle(Color.suave)
                        }
                        Spacer()
                        TextField("0", text: Binding(get: { quantidades[sku.id] ?? "" }, set: { quantidades[sku.id] = $0 }))
                            .keyboardType(tipo == "Ajuste" ? .numbersAndPunctuation : .numberPad)
                            .multilineTextAlignment(.trailing)
                            .frame(width: 90, height: 44)
                            .padding(.horizontal, 10)
                            .background(Color.campo, in: .rect(cornerRadius: 10))
                    }
                }
                CampoDeCadastro(rotulo: tipo == "Ajuste" ? "Motivo" : "Observação (opcional)", texto: $observacao)
            }
        }
        .task {
            await modelo.executar {
                let produto: ProdutoCompleto = try await repositorio.obter("api/estoque/produtos/\(produtoId)")
                skus = produto.skus
            }
        }
    }

    private func gravar() async {
        let pedido = Movimentacao(produtoId: produtoId, tipo: tipo, observacao: observacao, itens: itens)
        await modelo.executar {
            let _: RegistroGravado = try await repositorio.enviar("api/estoque/movimentacoes", pedido, chave: chave)
            modelo.aviso = "Estoque de \(nome) atualizado."
            fechar()
        }
    }
}
