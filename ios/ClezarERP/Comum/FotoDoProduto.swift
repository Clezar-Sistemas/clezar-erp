import SwiftUI

/// A foto principal do produto; sem foto, o desenho de uma peça no lugar.
struct FotoDoProduto: View {
    let endereco: String?
    var lado: CGFloat = 56

    var body: some View {
        AsyncImage(url: endereco.flatMap(URL.init(string:))) { fase in
            if let foto = fase.image {
                foto.resizable().scaledToFill()
            } else {
                Icone("icone-produto", tamanho: lado * 0.45).foregroundStyle(Color.suave)
            }
        }
        .frame(width: lado, height: lado)
        .background(Color.fundo)
        .clipShape(.rect(cornerRadius: 10))
        .overlay(RoundedRectangle(cornerRadius: 10).stroke(Color.bordaCampo.opacity(0.6)))
        .accessibilityHidden(true)
    }
}
