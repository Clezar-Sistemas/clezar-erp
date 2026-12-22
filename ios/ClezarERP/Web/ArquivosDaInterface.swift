import UniformTypeIdentifiers
import WebKit

/// Entrega a interface do desktop, empacotada no app, pelo esquema `clezar:`.
final class ArquivosDaInterface: NSObject, WKURLSchemeHandler {
    static let pasta = Bundle.main.resourceURL?.appending(path: "web", directoryHint: .isDirectory)
    static let inicio = URL(string: "clezar://app/index.html")!

    static var disponivel: Bool {
        pasta.map { FileManager.default.fileExists(atPath: $0.appending(path: "index.html").path) } ?? false
    }

    func webView(_ webView: WKWebView, start tarefa: any WKURLSchemeTask) {
        guard let url = tarefa.request.url, let pasta = Self.pasta else { return falhar(tarefa) }
        let arquivo = pasta.appending(path: url.path).standardizedFileURL
        // Nada fora da pasta da interface.
        guard arquivo.path.hasPrefix(pasta.standardizedFileURL.path), let dados = try? Data(contentsOf: arquivo) else {
            return falhar(tarefa)
        }
        let tipo = UTType(filenameExtension: arquivo.pathExtension)?.preferredMIMEType ?? "application/octet-stream"
        tarefa.didReceive(HTTPURLResponse(url: url, statusCode: 200, httpVersion: nil, headerFields: [
            "Content-Type": tipo, "Access-Control-Allow-Origin": "*",
        ])!)
        tarefa.didReceive(dados)
        tarefa.didFinish()
    }

    func webView(_ webView: WKWebView, stop tarefa: any WKURLSchemeTask) {}

    private func falhar(_ tarefa: any WKURLSchemeTask) {
        tarefa.didFailWithError(URLError(.fileDoesNotExist))
    }
}
