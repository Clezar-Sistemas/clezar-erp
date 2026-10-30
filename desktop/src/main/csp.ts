/**
 * Content-Security-Policy do renderer. O renderer não faz nenhuma chamada de rede própria:
 * toda requisição à API passa pelo processo principal (connect-src 'none'). A única exceção são as imagens
 * do mapa do endereço (<img>, sem script), vindas do servidor de tiles do OpenStreetMap.
 */
export function csp(desenvolvimento: boolean): string {
  const diretivas = desenvolvimento
    ? [
        "default-src 'self'",
        "script-src 'self' 'unsafe-inline'",
        "style-src 'self' 'unsafe-inline'",
        "connect-src 'self' ws://localhost:* http://localhost:*",
        "img-src 'self' data: https://tile.openstreetmap.org",
      ]
    : [
        "default-src 'self'",
        "script-src 'self'",
        "style-src 'self' 'unsafe-inline'",
        "connect-src 'none'",
        "img-src 'self' data: https://tile.openstreetmap.org",
        "font-src 'self'",
      ];
  // frame-ancestors só vale em cabeçalho HTTP (o build de produção usa <meta>), por isso fica só no desenvolvimento.
  const extras = ["object-src 'none'", "base-uri 'none'", "form-action 'none'", ...(desenvolvimento ? ["frame-ancestors 'none'"] : [])];
  return [...diretivas, ...extras].join("; ");
}

/** Só a própria aplicação (arquivo local ou servidor de desenvolvimento) pode ser carregada na janela. */
export function navegacaoPermitida(url: string, origemApp: string): boolean {
  try {
    const alvo = new URL(url);
    const origem = new URL(origemApp);
    if (origem.protocol === "file:") {
      return alvo.protocol === "file:" && alvo.pathname === origem.pathname;
    }
    return alvo.origin === origem.origin;
  } catch {
    return false;
  }
}

/** Mensagens IPC só valem se vierem do próprio app. */
export function remetenteConfiavel(urlDoRemetente: string | undefined, origemApp: string): boolean {
  return urlDoRemetente !== undefined && navegacaoPermitida(urlDoRemetente, origemApp);
}
