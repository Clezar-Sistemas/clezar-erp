import { AreaDeTexto } from "@/shared/ui/campos";
import type { Elemento, Pagina } from "../../modelo";
import { CAMPO, Linha, Secao } from "./campos";

/** Para onde o elemento leva quando alguém toca nele no PDF. */
export function DoLink({ elemento, paginas, aoMudar }: { elemento: Elemento; paginas: Pagina[]; aoMudar: (mudanca: Partial<Elemento>) => void }) {
  const botao = elemento.tipo === "botao";
  // Botão sem escolha é WhatsApp.
  const link = elemento.link ?? (botao ? "whatsapp" : "");

  return (
    <Secao titulo="Link">
      <Linha rotulo="Leva para">
        {(id) => (
          <select
            id={id}
            className={CAMPO}
            value={link}
            onChange={(e) => {
              const escolhido = (e.target.value || undefined) as Elemento["link"];
              aoMudar({ link: escolhido, linkPaginaId: escolhido === "pagina" ? paginas[0]?.id : undefined });
            }}
          >
            {!botao && <option value="">Sem link</option>}
            <option value="whatsapp">WhatsApp da empresa</option>
            <option value="instagram">Instagram da empresa</option>
            <option value="site">Um endereço na internet</option>
            <option value="pagina">Uma página do catálogo</option>
          </select>
        )}
      </Linha>
      {link === "whatsapp" && (
        <>
          <span className="text-xs text-suave">Mensagem do WhatsApp</span>
          <AreaDeTexto aria-label="Mensagem do WhatsApp" rows={3} className="min-h-16 text-xs" value={elemento.mensagem ?? ""} onChange={(e) => aoMudar({ mensagem: e.target.value })} />
        </>
      )}
      {link === "site" && (
        <>
          <span className="text-xs text-suave">Endereço, como minhaloja.com.br</span>
          <input aria-label="Endereço do link" className={CAMPO} value={elemento.linkUrl ?? ""} onChange={(e) => aoMudar({ linkUrl: e.target.value })} />
        </>
      )}
      {link === "pagina" && (
        <select aria-label="Página do link" className={CAMPO} value={elemento.linkPaginaId ?? ""} onChange={(e) => aoMudar({ linkPaginaId: e.target.value })}>
          {paginas.map((p, n) => (
            <option key={p.id} value={p.id}>
              {`Página ${n + 1} do modelo: ${p.nome || "Sem nome"}`}
            </option>
          ))}
        </select>
      )}
    </Secao>
  );
}
