import Nucleo
import SwiftUI
import WebKit

/// A interface do desktop em tela cheia (iPad).
struct InterfaceDoDesktop: UIViewRepresentable {
    let gerente: GerenteDeSessao

    func makeCoordinator() -> PonteDoDesktop { PonteDoDesktop(gerente: gerente) }

    func makeUIView(context: Context) -> WKWebView {
        let configuracao = WKWebViewConfiguration()
        configuracao.setURLSchemeHandler(ArquivosDaInterface(), forURLScheme: "clezar")
        let conteudo = configuracao.userContentController
        conteudo.addScriptMessageHandler(context.coordinator, contentWorld: .page, name: "clezar")
        conteudo.addUserScript(WKUserScript(source: PonteDoDesktop.script, injectionTime: .atDocumentStart,
                                            forMainFrameOnly: true))
        let pagina = WKWebView(frame: .zero, configuration: configuracao)
        pagina.navigationDelegate = context.coordinator
        pagina.scrollView.bounces = false
        #if DEBUG
        pagina.isInspectable = true
        #endif
        context.coordinator.pagina = pagina
        pagina.load(URLRequest(url: ArquivosDaInterface.inicio))
        return pagina
    }

    func updateUIView(_ pagina: WKWebView, context: Context) {}
}

extension PonteDoDesktop: WKNavigationDelegate {
    /// A janela só mostra a própria interface.
    func webView(_ webView: WKWebView, decidePolicyFor acao: WKNavigationAction) async -> WKNavigationActionPolicy {
        acao.request.url?.scheme == "clezar" ? .allow : .cancel
    }
}
