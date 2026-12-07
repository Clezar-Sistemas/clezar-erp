import { useId, type ReactNode } from "react";
import { Button } from "@/shared/ui/button";
import { AreaDeTexto, Input, Label } from "@/shared/ui/campos";
import { CAMPOS, FONTES, type Documento, type Elemento, type Pagina } from "../modelo";
import { alinhar, CARTAO, elementosDe, mudarElementos, mudarPagina, reordenar, type Alinhamento } from "./documento";

/** O painel da direita: o que está selecionado, ou a página quando não há seleção. */

const SELECAO = "h-9 w-full rounded-padrao border border-borda bg-campo px-2 text-sm";

function Linha({ rotulo, children }: { rotulo: string; children: (id: string) => ReactNode }) {
  const id = useId();
  return (
    <div className="flex flex-col gap-1">
      <Label htmlFor={id}>{rotulo}</Label>
      {children(id)}
    </div>
  );
}

function Numero({ rotulo, valor, aoMudar, minimo, passo = 1 }: { rotulo: string; valor: number; aoMudar: (v: number) => void; minimo?: number; passo?: number }) {
  return (
    <Linha rotulo={rotulo}>
      {(id) => (
        <Input
          id={id}
          type="number"
          step={passo}
          min={minimo}
          value={valor}
          onChange={(e) => {
            const n = e.target.valueAsNumber;
            if (Number.isFinite(n) && (minimo === undefined || n >= minimo)) aoMudar(n);
          }}
        />
      )}
    </Linha>
  );
}

const ESPECIAIS = [
  { valor: "", rotulo: "Sem cor" },
  { valor: "destaque", rotulo: "Da categoria" },
  { valor: "destaque-suave", rotulo: "Da categoria, clara" },
  { valor: "empresa", rotulo: "Da empresa" },
];

function CampoDeCor({ rotulo, valor = "", aoMudar }: { rotulo: string; valor?: string; aoMudar: (v: string) => void }) {
  const propria = valor.startsWith("#");
  return (
    <Linha rotulo={rotulo}>
      {(id) => (
        <div className="flex gap-2">
          <select id={id} className={SELECAO} value={propria ? "#" : valor} onChange={(e) => aoMudar(e.target.value === "#" ? "#232733" : e.target.value)}>
            {ESPECIAIS.map((o) => (
              <option key={o.valor} value={o.valor}>
                {o.rotulo}
              </option>
            ))}
            <option value="#">Escolher...</option>
          </select>
          {propria && <input type="color" aria-label={`${rotulo}: escolher`} className="h-9 w-12 shrink-0 cursor-pointer" value={valor} onChange={(e) => aoMudar(e.target.value)} />}
        </div>
      )}
    </Linha>
  );
}

function Marca({ rotulo, marcado, aoMudar }: { rotulo: string; marcado: boolean; aoMudar: (v: boolean) => void }) {
  return (
    <label className="flex cursor-pointer items-center gap-2 text-sm">
      <input type="checkbox" checked={marcado} onChange={(e) => aoMudar(e.target.checked)} />
      {rotulo}
    </label>
  );
}

const Titulo = ({ children }: { children: ReactNode }) => <h2 className="text-sm font-semibold">{children}</h2>;

const ALINHAMENTOS: { valor: Alinhamento; rotulo: string }[] = [
  { valor: "esquerda", rotulo: "Esquerda" },
  { valor: "centro", rotulo: "Centro" },
  { valor: "direita", rotulo: "Direita" },
  { valor: "topo", rotulo: "Topo" },
  { valor: "meio", rotulo: "Meio" },
  { valor: "base", rotulo: "Base" },
];

interface Props {
  documento: Documento;
  superficie: string;
  selecao: string[];
  /** `grupo` junta mudanças seguidas no mesmo campo num passo só de desfazer. */
  aoMudar: (documento: Documento, grupo?: string) => void;
  aoDuplicar: () => void;
  aoExcluir: () => void;
  aoTrocarImagem: (id: string) => void;
}

export function Propriedades({ documento, superficie, selecao, aoMudar, aoDuplicar, aoExcluir, aoTrocarImagem }: Props) {
  const marcados = elementosDe(documento, superficie).filter((e) => selecao.includes(e.id));
  if (marcados.length === 0) return <DaSuperficie documento={documento} superficie={superficie} aoMudar={aoMudar} />;

  const ids = marcados.map((e) => e.id);
  const e = marcados.length === 1 ? marcados[0]! : null;
  const mudar = (mudanca: Partial<Elemento>) => aoMudar(mudarElementos(documento, superficie, ids, mudanca), `${ids.join()}-${Object.keys(mudanca).join()}`);
  const temTexto = e && (e.tipo === "texto" || e.tipo === "botao");
  const temLetra = e && ["texto", "botao", "selos", "tamanhos", "indice"].includes(e.tipo);
  const temCaixa = e && ["texto", "botao", "forma", "imagem"].includes(e.tipo);

  return (
    <div className="flex flex-col gap-3">
      <Titulo>{e ? "Elemento" : `${marcados.length} elementos`}</Titulo>
      <div className="flex gap-2">
        <Button variante="contorno" tamanho="pequeno" onClick={aoDuplicar}>
          Duplicar
        </Button>
        <Button variante="fantasma" tamanho="pequeno" onClick={aoExcluir}>
          Excluir
        </Button>
      </div>

      {temTexto && (
        <>
          <Linha rotulo="Texto">{(id) => <AreaDeTexto id={id} rows={3} value={e.texto ?? ""} onChange={(ev) => mudar({ texto: ev.target.value })} />}</Linha>
          <Linha rotulo="Inserir campo do sistema">
            {(id) => (
              <select id={id} className={SELECAO} value="" onChange={(ev) => mudar({ texto: `${e.texto ?? ""}${ev.target.value}` })}>
                <option value="">Escolher campo...</option>
                {CAMPOS.map((c) => (
                  <option key={c.campo} value={c.campo}>
                    {c.rotulo}
                  </option>
                ))}
              </select>
            )}
          </Linha>
        </>
      )}

      {temLetra && (
        <>
          <Linha rotulo="Fonte">
            {(id) => (
              <select id={id} className={SELECAO} value={e.fonte} onChange={(ev) => mudar({ fonte: ev.target.value })}>
                {FONTES.map((f) => (
                  <option key={f.valor} value={f.valor}>
                    {f.rotulo}
                  </option>
                ))}
              </select>
            )}
          </Linha>
          <Numero rotulo="Tamanho da letra" valor={e.tamanho ?? 11} minimo={4} aoMudar={(tamanho) => mudar({ tamanho })} />
          <div className="flex gap-4">
            <Marca rotulo="Negrito" marcado={Boolean(e.negrito)} aoMudar={(negrito) => mudar({ negrito })} />
            <Marca rotulo="Itálico" marcado={Boolean(e.italico)} aoMudar={(italico) => mudar({ italico })} />
          </div>
          {e.tipo !== "indice" && e.tipo !== "tamanhos" && (
            <Linha rotulo="Alinhamento do texto">
              {(id) => (
                <select id={id} className={SELECAO} value={e.alinhamento ?? "left"} onChange={(ev) => mudar({ alinhamento: ev.target.value as Elemento["alinhamento"] })}>
                  <option value="left">À esquerda</option>
                  <option value="center">Centralizado</option>
                  <option value="right">À direita</option>
                </select>
              )}
            </Linha>
          )}
          {e.tipo === "texto" && <Marca rotulo="Centralizar na altura" marcado={Boolean(e.centrado)} aoMudar={(centrado) => mudar({ centrado })} />}
          {e.tipo !== "indice" && e.tipo !== "tamanhos" && <CampoDeCor rotulo="Cor do texto" valor={e.cor} aoMudar={(cor) => mudar({ cor })} />}
        </>
      )}

      {e?.tipo === "imagem" && (
        <>
          <Linha rotulo="Como ajustar">
            {(id) => (
              <select id={id} className={SELECAO} value={e.ajuste ?? "contain"} onChange={(ev) => mudar({ ajuste: ev.target.value as Elemento["ajuste"] })}>
                <option value="contain">Mostrar inteira</option>
                <option value="cover">Preencher e cortar</option>
              </select>
            )}
          </Linha>
          {e.origem === "arquivo" && (
            <Button variante="contorno" tamanho="pequeno" onClick={() => aoTrocarImagem(e.id)}>
              Trocar imagem
            </Button>
          )}
        </>
      )}

      {temCaixa && (
        <>
          <CampoDeCor rotulo="Fundo" valor={e.fundo} aoMudar={(fundo) => mudar({ fundo })} />
          <CampoDeCor rotulo="Borda" valor={e.borda} aoMudar={(borda) => mudar({ borda })} />
          <div className="grid grid-cols-2 gap-2">
            <Numero rotulo="Espessura" valor={e.espessura ?? 0.3} minimo={0} passo={0.1} aoMudar={(espessura) => mudar({ espessura })} />
            <Numero rotulo="Cantos" valor={e.raio ?? 0} minimo={0} passo={0.5} aoMudar={(raio) => mudar({ raio })} />
          </div>
        </>
      )}

      {temTexto && (
        <>
          {e.tipo === "texto" && <Marca rotulo="Abrir o WhatsApp ao clicar" marcado={e.link === "whatsapp"} aoMudar={(v) => mudar({ link: v ? "whatsapp" : undefined })} />}
          {e.link === "whatsapp" && <Linha rotulo="Mensagem do WhatsApp">{(id) => <AreaDeTexto id={id} rows={3} value={e.mensagem ?? ""} onChange={(ev) => mudar({ mensagem: ev.target.value })} />}</Linha>}
        </>
      )}

      {e && (
        <div className="grid grid-cols-2 gap-2">
          <Numero rotulo="X (mm)" valor={e.x} aoMudar={(x) => mudar({ x })} />
          <Numero rotulo="Y (mm)" valor={e.y} aoMudar={(y) => mudar({ y })} />
          <Numero rotulo="Largura" valor={e.largura} minimo={1} aoMudar={(largura) => mudar({ largura })} />
          <Numero rotulo="Altura" valor={e.altura} minimo={1} aoMudar={(altura) => mudar({ altura })} />
          <Numero rotulo="Giro (graus)" valor={e.rotacao ?? 0} aoMudar={(rotacao) => mudar({ rotacao })} />
        </div>
      )}

      <Titulo>Alinhar na folha</Titulo>
      <div className="grid grid-cols-3 gap-1">
        {ALINHAMENTOS.map((a) => (
          <Button key={a.valor} variante="contorno" tamanho="pequeno" onClick={() => aoMudar(alinhar(documento, superficie, ids, a.valor))}>
            {a.rotulo}
          </Button>
        ))}
      </div>
      <Titulo>Camada</Titulo>
      <div className="grid grid-cols-2 gap-1">
        {(
          [
            ["frente", "Para a frente"],
            ["avancar", "Subir um"],
            ["recuar", "Descer um"],
            ["fundo", "Para o fundo"],
          ] as const
        ).map(([para, rotulo]) => (
          <Button key={para} variante="contorno" tamanho="pequeno" onClick={() => aoMudar(reordenar(documento, superficie, ids, para))}>
            {rotulo}
          </Button>
        ))}
      </div>
    </div>
  );
}

function DaSuperficie({ documento, superficie, aoMudar }: Pick<Props, "documento" | "superficie" | "aoMudar">) {
  if (superficie === CARTAO) {
    const mudar = (mudanca: Partial<Documento["cartao"]>) => aoMudar({ ...documento, cartao: { ...documento.cartao, ...mudanca } }, `cartao-${Object.keys(mudanca).join()}`);
    return (
      <div className="flex flex-col gap-3">
        <Titulo>Cartão do produto</Titulo>
        <p className="text-xs text-suave">Desenhe um cartão só: ele se repete para cada produto e se ajusta ao espaço da página.</p>
        <Numero rotulo="Largura (mm)" valor={documento.cartao.largura} minimo={20} aoMudar={(largura) => mudar({ largura })} />
        <Numero rotulo="Altura (mm)" valor={documento.cartao.altura} minimo={20} aoMudar={(altura) => mudar({ altura })} />
      </div>
    );
  }

  const pagina = documento.paginas.find((p) => p.id === superficie);
  if (!pagina) return null;
  const mudar = (mudanca: Partial<Pagina>) => aoMudar(mudarPagina(documento, pagina.id, mudanca), `${pagina.id}-${Object.keys(mudanca).join()}`);
  const area = pagina.area;

  return (
    <div className="flex flex-col gap-3">
      <Titulo>Página</Titulo>
      <Linha rotulo="Nome da página">{(id) => <Input id={id} value={pagina.nome} onChange={(e) => mudar({ nome: e.target.value })} />}</Linha>
      <CampoDeCor rotulo="Fundo da página" valor={pagina.fundo} aoMudar={(fundo) => mudar({ fundo })} />
      {area && (
        <>
          <p className="text-xs text-suave">Esta página se repete até caberem todos os produtos, uma sequência por categoria.</p>
          <div className="grid grid-cols-2 gap-2">
            <Numero rotulo="Colunas" valor={area.colunas} minimo={1} aoMudar={(colunas) => mudar({ area: { ...area, colunas: Math.min(8, Math.round(colunas)) } })} />
            <Numero rotulo="Linhas" valor={area.linhas} minimo={1} aoMudar={(linhas) => mudar({ area: { ...area, linhas: Math.min(8, Math.round(linhas)) } })} />
            <Numero rotulo="Espaço (mm)" valor={area.espaco} minimo={0} aoMudar={(espaco) => mudar({ area: { ...area, espaco } })} />
          </div>
        </>
      )}
      <Titulo>Cores das categorias</Titulo>
      <div className="flex flex-wrap items-center gap-2">
        {documento.destaques.map((cor, i) => (
          <input
            key={i}
            type="color"
            aria-label={`Cor de categoria ${i + 1}`}
            className="h-9 w-12 cursor-pointer"
            value={cor}
            onChange={(e) => aoMudar({ ...documento, destaques: documento.destaques.map((c, j) => (j === i ? e.target.value : c)) }, `destaque-${i}`)}
          />
        ))}
      </div>
    </div>
  );
}
