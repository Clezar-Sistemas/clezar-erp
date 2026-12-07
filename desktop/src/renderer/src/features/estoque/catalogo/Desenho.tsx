import type { CSSProperties, ReactElement } from "react";
import { FOLHA, linkDoWhatsapp, preencher, resolverCor, type AreaDosCartoes, type Cartao, type Contexto, type Elemento, type TipoDeElemento } from "./modelo";
import { ancoraDaSecao, type Folha } from "./paginar";

/**
 * O desenho do catálogo. É o mesmo no editor, na prévia e no PDF (ADR 0020): tudo em mm e pt, com estilo próprio, sem depender
 * do tema do aplicativo.
 */

const mm = (v: number) => `${v}mm`;

export function estiloDaCaixa(e: Pick<Elemento, "x" | "y" | "largura" | "altura" | "rotacao">): CSSProperties {
  return { position: "absolute", left: mm(e.x), top: mm(e.y), width: mm(e.largura), height: mm(e.altura), transform: e.rotacao ? `rotate(${e.rotacao}deg)` : undefined };
}

function aparencia(e: Elemento, c: Contexto): CSSProperties {
  return {
    background: resolverCor(e.fundo, c),
    border: e.borda ? `${mm(e.espessura ?? 0.3)} solid ${resolverCor(e.borda, c)}` : undefined,
    borderRadius: e.raio ? mm(e.raio) : undefined,
    boxSizing: "border-box",
  };
}

function letra(e: Elemento, c: Contexto): CSSProperties {
  return {
    fontFamily: e.fonte,
    fontSize: `${e.tamanho ?? 11}pt`,
    fontWeight: e.negrito ? 700 : 400,
    fontStyle: e.italico ? "italic" : "normal",
    color: resolverCor(e.cor, c) ?? "#232733",
    textAlign: e.alinhamento ?? "left",
    lineHeight: 1.25,
  };
}

const NO_MEIO: CSSProperties = { display: "flex", flexDirection: "column", justifyContent: "center" };

function Ligacao({ href, estilo, children }: { href?: string; estilo: CSSProperties; children?: React.ReactNode }) {
  return href ? (
    <a href={href} style={{ ...estilo, textDecoration: "none" }}>
      {children}
    </a>
  ) : (
    <div style={estilo}>{children}</div>
  );
}

type Desenhista = (e: Elemento, c: Contexto) => ReactElement | null;

const imagem: Desenhista = (e, c) => {
  const url = e.origem === "logo" ? c.empresa.logoUrl : e.origem === "foto" ? c.produto?.imagemUrl : e.imagemChave ? c.imagens[e.imagemChave] : undefined;
  const caixa = { ...estiloDaCaixa(e), ...aparencia(e, c), overflow: "hidden" };
  if (url) {
    return (
      <div style={caixa}>
        <img src={url} alt="" style={{ width: "100%", height: "100%", objectFit: e.ajuste ?? "contain", display: "block" }} />
      </div>
    );
  }
  // Sem imagem, a logo vira o nome da empresa; foto e arquivo que faltam ficam só com a caixa.
  return <div style={{ ...caixa, ...NO_MEIO, textAlign: "center", font: "700 11pt Helvetica, Arial, sans-serif", color: c.destaque }}>{e.origem === "logo" ? c.empresa.nome : null}</div>;
};

/** Um desenhista por tipo: um tipo novo de elemento entra aqui, sem mexer nos outros. */
const DESENHISTAS: Record<TipoDeElemento, Desenhista> = {
  texto: (e, c) => (
    <Ligacao href={e.link ? linkDoWhatsapp(c, e.mensagem ?? "") : undefined} estilo={{ ...estiloDaCaixa(e), ...aparencia(e, c), ...letra(e, c), ...(e.centrado ? NO_MEIO : { display: "block" }), overflow: "hidden", whiteSpace: "pre-wrap", overflowWrap: "break-word" }}>
      <span>{preencher(e.texto ?? "", c)}</span>
    </Ligacao>
  ),
  forma: (e, c) => <div style={{ ...estiloDaCaixa(e), ...aparencia(e, c) }} />,
  imagem,
  botao: (e, c) => (
    <Ligacao href={linkDoWhatsapp(c, e.mensagem ?? "")} estilo={{ ...estiloDaCaixa(e), ...aparencia(e, c), ...letra(e, c), textAlign: "center", ...NO_MEIO, overflow: "hidden" }}>
      <span>{preencher(e.texto ?? "", c)}</span>
    </Ligacao>
  ),
  selos: (e, c) => (
    <div style={{ ...estiloDaCaixa(e), display: "flex", flexDirection: "column", gap: "1mm", alignItems: e.alinhamento === "right" ? "flex-end" : e.alinhamento === "center" ? "center" : "flex-start", overflow: "hidden" }}>
      {(c.produto?.selos ?? []).map((s) => (
        <span key={s.nome} style={{ ...letra(e, c), display: "inline-flex", alignItems: "center", gap: "1mm", background: "#ffffff", border: `0.3mm solid ${resolverCor(e.cor, c)}`, borderRadius: "20mm", padding: "0.5mm 2mm" }}>
          {s.imagemUrl && <img src={s.imagemUrl} alt="" style={{ height: `${(e.tamanho ?? 7) * 1.8}pt`, width: "auto" }} />}
          {s.nome}
        </span>
      ))}
    </div>
  ),
  tamanhos: (e, c) => (
    <div style={{ ...estiloDaCaixa(e), display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(30mm, 1fr))", alignContent: "start", gap: "3mm", overflow: "hidden" }}>
      {c.tamanhos.map((t, i) => {
        const cor = ["#2f5fd0", "#e07b24", "#7a55c0"][i % 3]!;
        return (
          <div key={t} style={{ ...letra(e, c), color: cor, background: `color-mix(in srgb, ${cor} 14%, white)`, borderRadius: "3mm", textAlign: "center", padding: "3mm 0" }}>
            {t}
            <div style={{ fontSize: "7pt", fontWeight: 400, color: "#6b7080" }}>tamanho</div>
          </div>
        );
      })}
    </div>
  ),
  indice: (e, c) => (
    <div style={{ ...estiloDaCaixa(e), display: "flex", flexDirection: "column", gap: "2.5mm", overflow: "hidden" }}>
      {c.indice.map((item, i) => (
        <a key={item.nome} href={`#${ancoraDaSecao(i)}`} style={{ ...letra(e, c), display: "flex", justifyContent: "space-between", gap: "4mm", textDecoration: "none", color: item.destaque, background: `color-mix(in srgb, ${item.destaque} 14%, white)`, borderRadius: "20mm", padding: "2mm 5mm" }}>
          <span>{item.nome}</span>
          <span style={{ fontWeight: 400, color: "#6b7080", whiteSpace: "nowrap" }}>pág. {item.pagina}</span>
        </a>
      ))}
    </div>
  ),
};

export function Elementos({ elementos, contexto }: { elementos: Elemento[]; contexto: Contexto }) {
  return (
    <>
      {elementos.map((e) => (
        <div key={e.id} style={{ display: "contents" }}>
          {DESENHISTAS[e.tipo]?.(e, contexto)}
        </div>
      ))}
    </>
  );
}

/** Onde fica cada célula da área dos cartões, e quanto o cartão encolhe ou cresce para caber nela sem deformar. */
export function celulas(area: AreaDosCartoes, cartao: Cartao) {
  const largura = (area.largura - area.espaco * (area.colunas - 1)) / area.colunas;
  const altura = (area.altura - area.espaco * (area.linhas - 1)) / area.linhas;
  const escala = Math.max(0, Math.min(largura / cartao.largura, altura / cartao.altura));
  const posicoes = Array.from({ length: area.colunas * area.linhas }, (_, i) => ({
    x: area.x + (i % area.colunas) * (largura + area.espaco) + (largura - cartao.largura * escala) / 2,
    y: area.y + Math.floor(i / area.colunas) * (altura + area.espaco),
  }));
  return { escala, posicoes };
}

export function FolhaDoCatalogo({ folha, cartao }: { folha: Folha; cartao: Cartao }) {
  const { pagina, contexto, produtos } = folha;
  const grade = pagina.area ? celulas(pagina.area, cartao) : null;
  return (
    <div id={folha.ancora} className="folha-do-catalogo" style={{ position: "relative", width: mm(FOLHA.largura), height: mm(FOLHA.altura), overflow: "hidden", background: resolverCor(pagina.fundo, contexto) ?? "#ffffff", printColorAdjust: "exact", WebkitPrintColorAdjust: "exact" }}>
      <Elementos elementos={pagina.elementos} contexto={contexto} />
      {grade &&
        produtos.map((produto, i) => (
          <div key={produto.id} style={{ position: "absolute", left: mm(grade.posicoes[i]!.x), top: mm(grade.posicoes[i]!.y), width: mm(cartao.largura), height: mm(cartao.altura), transform: `scale(${grade.escala})`, transformOrigin: "top left" }}>
            <Elementos elementos={cartao.elementos} contexto={{ ...contexto, produto }} />
          </div>
        ))}
    </div>
  );
}
