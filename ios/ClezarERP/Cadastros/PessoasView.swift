import Nucleo
import SwiftUI

/// Clientes ou revendedores, com o atalho para o WhatsApp.
struct PessoasView: View {
    let titulo: String
    let caminho: String
    @State private var busca = ""

    var body: some View {
        ListaPaginada(caminho: caminho, ordenar: "nome:asc", vazio: "Ninguém encontrado", busca: busca) { (p: Pessoa) in
            HStack(spacing: 12) {
                Inicial(nome: p.nome)
                LinhaDeRegistro(titulo: p.nome,
                                subtitulo: [p.telefone, p.cidade].compactMap { $0 }.joined(separator: " · "))
                if let url = p.whatsapp {
                    Link(destination: url) {
                        Image(systemName: "message.fill").frame(width: 44, height: 44)
                    }
                    .foregroundStyle(Modulo.whatsapp.tinta)
                    .accessibilityLabel("Abrir WhatsApp de \(p.nome)")
                }
            }
        }
        .background(Color.fundo.ignoresSafeArea())
        .navigationTitle(titulo)
        .searchable(text: $busca, prompt: "Nome ou telefone")
    }
}
