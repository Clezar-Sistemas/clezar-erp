import { linkDoWhatsapp, type Contexto, type Elemento } from "./modelo";

/** Só página da web: o endereço vem do modelo (que pode ter sido importado), então outro esquema é recusado. */
function enderecoDaWeb(digitado: string): string | undefined {
  const texto = digitado.trim();
  if (!texto) return undefined;
  const completo = /^[a-z][a-z0-9+.-]*:/i.test(texto) ? texto : `https://${texto}`;
  return /^https?:\/\/[^\s]+$/i.test(completo) ? completo : undefined;
}

/** O endereço do link do elemento no PDF; sem destino que exista neste catálogo, não há link. */
export function destinoDoLink(e: Elemento, c: Contexto): string | undefined {
  switch (e.link ?? (e.tipo === "botao" ? "whatsapp" : undefined)) {
    case "whatsapp":
      return linkDoWhatsapp(c, e.mensagem ?? "");
    case "instagram":
      return c.empresa.instagram ? `https://instagram.com/${encodeURIComponent(c.empresa.instagram)}` : undefined;
    case "site":
      return enderecoDaWeb(e.linkUrl ?? "");
    case "pagina": {
      const folha = c.folhas.find((f) => f.paginaId === e.linkPaginaId);
      return folha && `#${folha.ancora}`;
    }
    default:
      return undefined;
  }
}
