import { memo, type CSSProperties, type ReactElement } from "react";
import { caminhoSvg, pontosDoPoligono, pontosEmMm } from "./formas";
import { preencher, resolverCor, type AreaDosCartoes, type Cartao, type Contexto, type Elemento, type TipoDeElemento } from "./modelo";
import { itensDoIndice } from "./indice";
import { destinoDoLink } from "./links";
import type { Folha } from "./paginar";

/**
 * O desenho do catálogo. É o mesmo no editor, na prévia e no PDF (ADR 0020): tudo em mm e pt, com estilo próprio, sem depender
 * do tema do aplicativo.
 */

const mm = (v: number) => `${v}mm`;

export function estiloDaCaixa(e: Pick<Elemento, "x" | "y" | "largura" | "altura" | "rotacao" | "opacidade">): CSSProperties {
  return { position: "absolute", left: mm(e.x), top: mm(e.y), width: mm(e.largura), height: mm(e.altura), transform: e.rotacao ? `rotate(${e.rotacao}deg)` : undefined, opacity: e.opacidade };
}

function aparencia(e: Elemento, c: Contexto): CSSProperties {
  return {
    background: resolverCor(e.fundo, c),
    border: e.borda ? `${mm(e.espessura ?? 0.3)} ${e.tracejado ? "dashed" : "solid"} ${resolverCor(e.borda, c)}` : undefined,
    borderRadius: e.forma === "elipse" ? "50%" : e.raio ? mm(e.raio) : undefined,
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
    lineHeight: e.entrelinha ?? 1.25,
    textDecoration: e.sublinhado ? "underline" : undefined,
    letterSpacing: e.espacamento ? `${e.espacamento}pt` : undefined,
  };
}

const NO_MEIO: CSSProperties = { display: "flex", flexDirection: "column", justifyContent: "center" };

function Ligacao({ href, estilo, children }: { href?: string; estilo: CSSProperties; children?: React.ReactNode }) {
  return href ? (
    <a href={href} style={{ ...estilo, textDecoration: estilo.textDecoration ?? "none" }}>
      {children}
    </a>
  ) : (
    <div style={estilo}>{children}</div>
  );
}

type Desenhista = (e: Elemento, c: Contexto) => ReactElement | null;

const imagem: Desenhista = (e, c) => {
  const outra = e.origem === "foto" && (e.numeroDaFoto ?? 1) > 1;
  const foto = outra ? c.produto?.outrasFotos[e.numeroDaFoto! - 2] : c.produto?.imagemUrl;
  // Foto a mais que o produto não tem não deixa buraco; no cartão do editor (sem outras fotos) a caixa continua.
  if (outra && !foto && c.produto && c.produto.outrasFotos.length > 0) return null;
  const url = e.origem === "logo" ? c.empresa.logoUrl : e.origem === "foto" ? foto : e.imagemChave ? c.imagens[e.imagemChave] : undefined;
  const caixa = { ...estiloDaCaixa(e), ...aparencia(e, c), overflow: "hidden" };
  if (url) {
    return (
      <div style={caixa}>
        <img src={url} alt="" style={{ width: "100%", height: "100%", objectFit: e.ajuste ?? "contain", objectPosition: e.foco ? `${e.foco.x}% ${e.foco.y}%` : undefined, display: "block" }} />
      </div>
    );
  }
  // Sem imagem, a logo vira o nome da empresa; foto e arquivo que faltam ficam só com a caixa.
  return <div style={{ ...caixa, ...NO_MEIO, textAlign: "center", font: `700 ${Math.min(11, e.largura * 0.6)}pt Helvetica, Arial, sans-serif`, color: c.destaque }}>{e.origem === "logo" ? c.empresa.nome : null}</div>;
};

/** Linha, desenho e polígono são SVG com a caixa medida em mm: imprimem em vetor, iguais ao que se vê. */
function Vetor({ e, children }: { e: Elemento; children: ReactElement | ReactElement[] }) {
  return (
    <svg viewBox={`0 0 ${e.largura} ${e.altura}`} preserveAspectRatio="none" style={{ ...estiloDaCaixa(e), overflow: "visible" }}>
      {children}
    </svg>
  );
}

function traco(e: Elemento, c: Contexto, padrao: string | undefined): CSSProperties {
  const espessura = e.espessura ?? 0.6;
  return {
    stroke: resolverCor(e.borda, c) ?? padrao ?? "none",
    strokeWidth: espessura,
    strokeDasharray: e.tracejado ? `${espessura * 3} ${espessura * 2}` : undefined,
    strokeLinecap: "round",
    strokeLinejoin: "round",
  };
}

const linha: Desenhista = (e, c) => {
  const meio = e.altura / 2;
  const estilo = traco(e, c, "#232733");
  const ponta = Math.min(e.largura / 2, Math.max(2, (e.espessura ?? 0.6) * 4));
  const seta = (x: number, sentido: 1 | -1) => <path d={`M${x - sentido * ponta} ${meio - ponta * 0.6}L${x} ${meio}L${x - sentido * ponta} ${meio + ponta * 0.6}`} style={{ ...estilo, strokeDasharray: undefined, fill: "none" }} />;
  return (
    <Vetor e={e}>
      <line x1={0} y1={meio} x2={e.largura} y2={meio} style={estilo} />
      {e.pontaInicial ? seta(0, -1) : <g />}
      {e.pontaFinal ? seta(e.largura, 1) : <g />}
    </Vetor>
  );
};

const forma: Desenhista = (e, c) => {
  if (e.forma !== "poligono" && e.forma !== "estrela") return <div style={{ ...estiloDaCaixa(e), ...aparencia(e, c) }} />;
  const pontos = pontosDoPoligono(e.forma, e.lados ?? (e.forma === "estrela" ? 5 : 6), e.largura, e.altura);
  return (
    <Vetor e={e}>
      <polygon points={pontos.map((p) => p.join(",")).join(" ")} style={{ ...traco(e, c, undefined), fill: resolverCor(e.fundo, c) ?? "none" }} />
    </Vetor>
  );
};

const desenho: Desenhista = (e, c) => (
  <Vetor e={e}>
    <path d={caminhoSvg(pontosEmMm(e.pontos ?? [], e.largura, e.altura), e.fechado, e.curvo)} style={{ ...traco(e, c, e.fundo ? undefined : "#232733"), fill: e.fechado ? (resolverCor(e.fundo, c) ?? "none") : "none" }} />
  </Vetor>
);

/** O índice: cada categoria leva à página em que começa. */
function Indice({ e, c }: { e: Elemento; c: Contexto }) {
  const opcoes = e.indice ?? {};
  const pilulas = !opcoes.estilo;
  return (
    <div style={{ ...estiloDaCaixa(e), display: "grid", gridTemplateColumns: `repeat(${opcoes.colunas ?? 1}, minmax(0, 1fr))`, alignContent: "start", columnGap: "6mm", rowGap: mm(opcoes.espaco ?? 2.5), overflow: "hidden" }}>
      {itensDoIndice(c.indice, opcoes, c.folhas, c.destaque).map((item, i) => {
        const cor = opcoes.semCores ? (resolverCor(e.cor, c) ?? "#232733") : item.destaque;
        // Sem as cores das categorias, o fundo é o do elemento: não escolhido é um cinza claro, e "sem cor" é nenhum.
        const fundo = opcoes.semCores ? (e.fundo === undefined ? "#eef0f4" : resolverCor(e.fundo, c)) : `color-mix(in srgb, ${item.destaque} 14%, white)`;
        const estilo: CSSProperties = pilulas ? { background: fundo, borderRadius: "20mm", padding: "2mm 5mm" } : { padding: "0.5mm 0", borderBottom: opcoes.estilo === "linhas" ? "0.25mm solid #e4e6ec" : undefined };
        return (
          <a key={i} href={item.ancora && `#${item.ancora}`} style={{ ...letra(e, c), display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: "3mm", textDecoration: "none", color: cor, ...estilo }}>
            <span>{item.nome}</span>
            {opcoes.estilo === "pontilhado" && item.pagina && <span style={{ flex: 1, borderBottom: "0.4mm dotted #b8bcc8" }} />}
            {!opcoes.semPagina && item.pagina && <span style={{ fontWeight: 400, color: "#6b7080", whiteSpace: "nowrap" }}>{pilulas ? `pág. ${item.pagina}` : item.pagina}</span>}
          </a>
        );
      })}
    </div>
  );
}

/** O texto com os campos preenchidos; os tamanhos sem estoque podem sair riscados ou ficar de fora. */
function conteudo(e: Elemento, c: Contexto): React.ReactNode {
  const texto = e.texto ?? "";
  const p = c.produto;
  if (!e.semEstoque || !p) return preencher(texto, c);
  const temEstoque = (t: string) => p.tamanhosComEstoque.includes(t);
  if (e.semEstoque === "esconder") {
    const restam = p.tamanhos.filter(temEstoque);
    return preencher(texto, { ...c, produto: { ...p, tamanhos: restam.length > 0 ? restam : ["esgotado"] } });
  }
  return texto.split("{produto.tamanhos}").flatMap((parte, i) => [
    i > 0 && (
      <span key={`t${i}`}>
        {p.tamanhos.map((t, j) => (
          <span key={j}>
            {j > 0 && " · "}
            {temEstoque(t) ? t : <s style={{ opacity: 0.5 }}>{t}</s>}
          </span>
        ))}
      </span>
    ),
    <span key={`p${i}`}>{preencher(parte, c)}</span>,
  ]);
}

function Selos({ e, c }: { e: Elemento; c: Contexto }) {
  const { mostrar, deitado } = e.selo ?? {};
  const alinhamento = e.alinhamento === "right" ? "flex-end" : e.alinhamento === "center" ? "center" : "flex-start";
  // Sem escolha, o fundo é branco e a borda é da cor da letra; "" é sem cor.
  const fundo = e.fundo === undefined ? "#ffffff" : resolverCor(e.fundo, c);
  const borda = resolverCor(e.borda ?? e.cor, c);
  return (
    <div style={{ ...estiloDaCaixa(e), display: "flex", flexDirection: deitado ? "row" : "column", flexWrap: deitado ? "wrap" : "nowrap", gap: "1mm", alignContent: "flex-start", ...(deitado ? { justifyContent: alinhamento } : { alignItems: alinhamento }), overflow: "hidden" }}>
      {(c.produto?.selos ?? []).map((s) => {
        const soImagem = mostrar === "imagem" && s.imagemUrl;
        return (
          <span key={s.nome} style={{ ...letra(e, c), display: "inline-flex", alignItems: "center", alignSelf: deitado ? "center" : undefined, gap: "1mm", ...(soImagem ? {} : { background: fundo, border: borda ? `${mm(e.espessura ?? 0.3)} ${e.tracejado ? "dashed" : "solid"} ${borda}` : undefined, borderRadius: mm(e.raio ?? 20), padding: "0.5mm 2mm" }) }}>
            {s.imagemUrl && mostrar !== "nome" && <img src={s.imagemUrl} alt={soImagem ? s.nome : ""} style={{ height: `${(e.tamanho ?? 7) * (soImagem ? 3.2 : 1.8)}pt`, width: "auto" }} />}
            {!soImagem && s.nome}
          </span>
        );
      })}
    </div>
  );
}

export const CORES_DOS_TAMANHOS = ["#2f5fd0", "#e07b24", "#7a55c0"];

function Tamanhos({ e, c }: { e: Elemento; c: Contexto }) {
  const quadro = e.quadro ?? {};
  const cores = quadro.cores?.length ? quadro.cores : CORES_DOS_TAMANHOS;
  const legenda = quadro.legenda ?? "tamanho";
  return (
    <div style={{ ...estiloDaCaixa(e), display: "flex", flexDirection: "column", gap: "4mm", overflow: "hidden" }}>
      {(e.grupos?.length ? e.grupos : [{ titulo: "", tamanhos: c.tamanhos }]).map((grupo, g) => (
        <div key={g}>
          {grupo.titulo && <div style={{ ...letra(e, c), fontSize: `${Math.max(8, (e.tamanho ?? 11) * 0.65)}pt`, marginBottom: "1.5mm" }}>{grupo.titulo}</div>}
          <div style={{ display: "grid", gridTemplateColumns: `repeat(auto-fill, minmax(${mm(quadro.largura ?? 30)}, 1fr))`, gap: "3mm" }}>
            {grupo.tamanhos.map((t, i) => {
              const cor = resolverCor(cores[i % cores.length], c) ?? "#232733";
              return (
                <div key={i} style={{ ...letra(e, c), color: cor, ...(quadro.contorno ? { border: `0.4mm solid ${cor}` } : { background: `color-mix(in srgb, ${cor} 14%, white)` }), borderRadius: mm(quadro.raio ?? 3), textAlign: "center", padding: "3mm 0" }}>
                  {t}
                  {legenda && <div style={{ fontSize: "7pt", fontWeight: 400, color: "#6b7080" }}>{legenda}</div>}
                </div>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}

/** Um desenhista por tipo: um tipo novo de elemento entra aqui, sem mexer nos outros. */
const DESENHISTAS: Record<TipoDeElemento, Desenhista> = {
  texto: (e, c) => (
    <Ligacao href={destinoDoLink(e, c)} estilo={{ ...estiloDaCaixa(e), ...aparencia(e, c), ...letra(e, c), ...(e.centrado ? NO_MEIO : { display: "block" }), overflow: "hidden", whiteSpace: "pre-wrap", overflowWrap: "break-word" }}>
      <span>{conteudo(e, c)}</span>
    </Ligacao>
  ),
  forma,
  linha,
  desenho,
  imagem,
  botao: (e, c) => (
    <Ligacao href={destinoDoLink(e, c)} estilo={{ ...estiloDaCaixa(e), ...aparencia(e, c), ...letra(e, c), textAlign: "center", ...NO_MEIO, overflow: "hidden" }}>
      <span>{preencher(e.texto ?? "", c)}</span>
    </Ligacao>
  ),
  selos: (e, c) => <Selos e={e} c={c} />,
  tamanhos: (e, c) => <Tamanhos e={e} c={c} />,
  indice: (e, c) => <Indice e={e} c={c} />,
};

/** Memorizado: arrastar um elemento não redesenha os outros. */
const Um = memo(function Um({ elemento, contexto }: { elemento: Elemento; contexto: Contexto }) {
  // Texto e botão são o próprio link; nos outros, uma área clicável por cima do desenho.
  const proprio = elemento.tipo === "texto" || elemento.tipo === "botao" || elemento.tipo === "indice";
  const href = proprio ? undefined : destinoDoLink(elemento, contexto);
  return (
    <div style={{ display: "contents" }}>
      {DESENHISTAS[elemento.tipo]?.(elemento, contexto)}
      {href && <a href={href} aria-label="Link" style={{ ...estiloDaCaixa(elemento), display: "block" }} />}
    </div>
  );
});

export function Elementos({ elementos, contexto }: { elementos: Elemento[]; contexto: Contexto }) {
  return (
    <>
      {elementos
        .filter((e) => !e.oculto)
        .map((e) => (
          <Um key={e.id} elemento={e} contexto={contexto} />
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
    <div id={folha.ancora} className="folha-do-catalogo" style={{ position: "relative", width: mm(contexto.papel.largura), height: mm(contexto.papel.altura), overflow: "hidden", contain: "strict", background: resolverCor(pagina.fundo, contexto) ?? "#ffffff", printColorAdjust: "exact", WebkitPrintColorAdjust: "exact" }}>
      <Elementos elementos={grade ? pagina.elementos.filter((e) => !e.sobreCartoes) : pagina.elementos} contexto={contexto} />
      {grade &&
        produtos.map((produto, i) => (
          <div key={`${produto.id}-${i}`} style={{ position: "absolute", left: mm(grade.posicoes[i]!.x), top: mm(grade.posicoes[i]!.y), width: mm(cartao.largura), height: mm(cartao.altura), transform: `scale(${grade.escala})`, transformOrigin: "top left" }}>
            <Elementos elementos={cartao.elementos} contexto={{ ...contexto, produto }} />
          </div>
        ))}
      {grade && <Elementos elementos={pagina.elementos.filter((e) => e.sobreCartoes)} contexto={contexto} />}
    </div>
  );
}
