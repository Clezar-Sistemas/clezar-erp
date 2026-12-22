import Nucleo
import PhotosUI
import SwiftUI

/// O produto inteiro: fotos, dados, preços e o saldo de cada tamanho.
struct DetalheDoProdutoView: View {
    let id: UUID
    let nome: String

    @Environment(\.repositorio) private var repositorio
    @Environment(ModeloDaSessao.self) private var modelo
    @State private var recarga = 0
    @State private var editando: Edicao?
    @State private var foto: PhotosPickerItem?
    @State private var enviandoFoto = false

    private struct Edicao: Identifiable {
        let id = UUID()
        let produto: ProdutoCompleto
    }

    var body: some View {
        Carregado(caminho: "api/estoque/produtos/\(id)") { (p: ProdutoCompleto) in
            List {
                fotos(p)
                Section("Produto") {
                    LinhaDeConsulta(rotulo: "Referência", valor: p.referencia)
                    LinhaDeConsulta(rotulo: "Marca", valor: p.marca)
                    LinhaDeConsulta(rotulo: "Categoria", valor: p.categoria)
                    LinhaDeConsulta(rotulo: "Coleção", valor: p.colecao)
                    LinhaDeConsulta(rotulo: "Composição", valor: p.composicao)
                    LinhaDeConsulta(rotulo: "Modalidade", valor: p.fechado ? "Fechado" : "Aberto")
                    LinhaDeConsulta(rotulo: "Grade", valor: p.grade)
                    LinhaDeConsulta(rotulo: "Selos", valor: p.selos.map(\.nome).joined(separator: ", "))
                    LinhaDeConsulta(rotulo: "Situação", valor: p.ativo ? "Ativo" : "Inativo")
                }
                Section("Preços") {
                    LinhaDeConsulta(rotulo: "Varejo", valor: Dinheiro.formatar(p.precoVarejo))
                    LinhaDeConsulta(rotulo: "Atacado", valor: Dinheiro.formatar(p.precoAtacado))
                    LinhaDeConsulta(rotulo: "Custo", valor: p.custo.map { Dinheiro.formatar($0) })
                }
                Section("Estoque por tamanho") {
                    ForEach(p.skus) { sku in
                        LabeledContent("Tamanho \(sku.tamanho)") {
                            VStack(alignment: .trailing) {
                                Text("\(sku.saldo) un.").foregroundStyle(sku.saldo > 0 ? Color.texto : .red)
                                if p.precoPorTamanho {
                                    Text(Dinheiro.formatar(sku.precoVarejo ?? p.precoVarejo)).font(.caption)
                                }
                            }
                        }
                    }
                }
            }
            .toolbar { Button("Editar") { editando = Edicao(produto: p) } }
        }
        .id(recarga)
        .scrollContentBackground(.hidden)
        .background(Color.fundo.ignoresSafeArea())
        .navigationTitle(nome)
        .sheet(item: $editando) { edicao in
            FormularioDeProduto(produto: edicao.produto) { recarga += 1 }
        }
        .onChange(of: foto) { if let foto { Task { await enviar(foto) } } }
    }

    private func fotos(_ p: ProdutoCompleto) -> some View {
        Section {
            ScrollView(.horizontal) {
                HStack(spacing: 10) {
                    ForEach(p.imagens) { FotoDoProduto(endereco: $0.url, lado: 140) }
                    PhotosPicker(selection: $foto, matching: .images) {
                        VStack(spacing: 6) {
                            if enviandoFoto { ProgressView() } else { Image(systemName: "camera").font(.title2) }
                            Text("Adicionar foto").font(.caption)
                        }
                        .frame(width: 140, height: 140)
                        .background(Color.cartao, in: .rect(cornerRadius: 10))
                    }
                    .disabled(enviandoFoto)
                }
            }
            .scrollIndicators(.hidden)
        }
        .listRowBackground(Color.clear)
        .listRowInsets(EdgeInsets())
    }

    private func enviar(_ escolhida: PhotosPickerItem) async {
        enviandoFoto = true
        defer { enviandoFoto = false; foto = nil }
        await modelo.executar {
            guard let dados = await FotoEscolhida.preparar(escolhida) else { return }
            let _: RegistroGravado = try await repositorio.enviar("api/estoque/produtos/\(id)/imagens", FotoNova(dados))
            recarga += 1
        }
    }
}

/// Reduz a foto do aparelho antes de enviar, como o desktop faz.
enum FotoEscolhida {
    static func preparar(_ item: PhotosPickerItem) async -> Data? {
        guard let bruto = try? await item.loadTransferable(type: Data.self), let imagem = UIImage(data: bruto) else { return nil }
        let escala = min(1, 1200 / max(imagem.size.width, imagem.size.height))
        let tamanho = CGSize(width: imagem.size.width * escala, height: imagem.size.height * escala)
        let formato = UIGraphicsImageRendererFormat()
        formato.scale = 1
        return UIGraphicsImageRenderer(size: tamanho, format: formato)
            .jpegData(withCompressionQuality: 0.8) { _ in imagem.draw(in: CGRect(origin: .zero, size: tamanho)) }
    }
}
