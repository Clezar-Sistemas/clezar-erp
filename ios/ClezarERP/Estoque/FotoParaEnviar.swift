import Nucleo
import UIKit

/// A foto do produto com o nome, o tamanho e o preço escritos embaixo: chega legível mesmo sem legenda.
enum FotoParaEnviar {
    static func montar(endereco: String?, nome: String, detalhe: String) async -> UIImage? {
        guard let url = endereco.flatMap(URL.init(string:)),
              let (dados, _) = try? await URLSession.shared.data(from: url),
              let foto = UIImage(data: dados), foto.size.width > 0 else { return nil }
        let largura: CGFloat = 1080
        let altura = min(largura * foto.size.height / foto.size.width, 1440)
        let faixa: CGFloat = 170
        let formato = UIGraphicsImageRendererFormat()
        formato.scale = 1
        return UIGraphicsImageRenderer(size: CGSize(width: largura, height: altura + faixa), format: formato).image { contexto in
            UIColor.white.setFill()
            contexto.fill(CGRect(x: 0, y: 0, width: largura, height: altura + faixa))
            foto.draw(in: CGRect(x: 0, y: 0, width: largura, height: altura))
            let corte = NSMutableParagraphStyle()
            corte.lineBreakMode = .byTruncatingTail
            (nome as NSString).draw(in: CGRect(x: 40, y: altura + 28, width: largura - 80, height: 56),
                                    withAttributes: [.font: UIFont.systemFont(ofSize: 42, weight: .semibold),
                                                     .foregroundColor: UIColor.black, .paragraphStyle: corte])
            (detalhe as NSString).draw(in: CGRect(x: 40, y: altura + 94, width: largura - 80, height: 56),
                                       withAttributes: [.font: UIFont.systemFont(ofSize: 42),
                                                        .foregroundColor: UIColor.darkGray])
        }
    }
}
