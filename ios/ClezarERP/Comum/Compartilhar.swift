import SwiftUI

/// A folha de compartilhamento do sistema, para mandar várias fotos de uma vez.
struct Compartilhar: UIViewControllerRepresentable {
    let itens: [Any]

    func makeUIViewController(context: Context) -> UIActivityViewController {
        UIActivityViewController(activityItems: itens, applicationActivities: nil)
    }

    func updateUIViewController(_ controlador: UIActivityViewController, context: Context) {}
}
