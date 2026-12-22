import Nucleo
import SwiftUI

/// Clientes ou revendedores, com o atalho para o WhatsApp.
struct PessoasView: View {
    let titulo: String
    let caminho: String
    var permiteCriar = false
    @State private var busca = ""
    @State private var criando = false
    @State private var recarga = 0

    var body: some View {
        ListaPaginada(caminho: caminho, ordenar: "nome:asc", vazio: "Ninguém encontrado", busca: busca) { (p: Pessoa) in
            HStack(spacing: 12) {
                NavigationLink(value: Destino.pessoa(caminho: caminho, id: p.id)) {
                HStack(spacing: 12) {
                Inicial(nome: p.nome)
                LinhaDeRegistro(titulo: p.nome,
                                subtitulo: [p.telefone, p.cidade].compactMap { $0 }.joined(separator: " · "))
                }
                }
                if let url = p.whatsapp {
                    Link(destination: url) {
                        Image(systemName: "message.fill").frame(width: 44, height: 44)
                    }
                    .buttonStyle(.borderless)
                    .foregroundStyle(Modulo.whatsapp.tinta)
                    .accessibilityLabel("Abrir WhatsApp de \(p.nome)")
                }
            }
        }
        .id(recarga)
        .background(Color.fundo.ignoresSafeArea())
        .toolbar {
            if permiteCriar {
                ToolbarItem(placement: .primaryAction) {
                    Button("Novo", systemImage: "plus") { criando = true }
                }
            }
        }
        .sheet(isPresented: $criando) { NovoClienteView(caminho: caminho) { _ in recarga += 1 } }
        .navigationTitle(titulo)
        .searchable(text: $busca, prompt: "Nome ou telefone")
    }
}
