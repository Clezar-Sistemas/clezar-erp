import Testing
@testable import Nucleo

@Test func soCaminhosDeNegocioPassamPelaPonte() {
    #expect(GerenteDeSessao.caminhoPermitido("/api/vendas/clientes?periodo=a..b"))
    for caminho in ["/api/auth/refresh", "/health", "/api/../x", "/api/%2e%2e/x", "https://x/api/", "/api/a\\b"] {
        #expect(!GerenteDeSessao.caminhoPermitido(caminho), "\(caminho)")
    }
}
