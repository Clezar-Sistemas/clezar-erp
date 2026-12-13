import { Fragment, useState, type ReactNode } from "react";
import { Input } from "@/shared/ui/campos";
import { Combobox } from "@/shared/ui/combobox";
import { IconeEstrela, IconeImagemMais, IconeLixeira, IconeSeta } from "@/shared/ui/icones";
import { cn } from "@/shared/lib/utils";
import type { ColunaDaImportacao, LinhaDaImportacao, OpcoesDaImportacao, Problema } from "./api";
import type { FotoDaLinha, FotosDoLote } from "./fotos";
import { ehDeTamanho, tamanhosDaLinha, valorDa } from "./valores";

const LARGURAS: Record<string, string> = { referencia: "w-28", nome: "w-60", marca: "w-40", categoria: "w-56", grade: "w-36" };
const LARGURAS_DO_TIPO: Record<string, string> = { texto: "w-40", decimal: "w-24", inteiro: "w-20", sim_nao: "w-20" };
const SIM_OU_NAO = ["sim", "não"].map((v) => ({ valor: v, rotulo: v }));

const imagens = (arquivos: FileList | null) => Array.from(arquivos ?? []).filter((f) => f.type.startsWith("image/"));

interface Props {
  linhas: LinhaDaImportacao[];
  /** A posição de cada linha na tela (a partir de 1): o número dela não muda ao excluir outras. */
  posicoes: ReadonlyMap<number, number>;
  opcoes: OpcoesDaImportacao | null;
  erros: Map<number, Problema[]>;
  /** Os obrigatórios em branco das linhas já cobradas: a linha que se está preenchendo não fica vermelha. */
  faltam: ReadonlyMap<number, ColunaDaImportacao[]>;
  avisos: Map<number, Problema[]>;
  fotos: FotosDoLote;
  marcadas: ReadonlySet<number>;
  todasMarcadas: boolean;
  aoMarcar: (linha: number, marcada: boolean) => void;
  aoMarcarTodas: (marcadas: boolean) => void;
  aoAlterar: (linha: number, coluna: string, valor: string) => void;
  /** Trata o que foi colado numa célula; verdadeiro quando era um bloco (várias células) e já foi espalhado. */
  aoColar: (linha: number, coluna: string, texto: string) => boolean;
  aoAdicionarFotos: (linha: number, arquivos: File[]) => void;
  aoRemoverFoto: (linha: number, id: string) => void;
  aoTornarPrincipal: (linha: number, id: string) => void;
}

interface PropsDaCelula {
  coluna: ColunaDaImportacao;
  valor: string;
  opcoes: OpcoesDaImportacao | null;
  nome: string;
  erro?: Problema;
  aviso?: Problema;
  aoMudar: (valor: string) => void;
}

/** O campo conforme a coluna: lista para os cadastros e o sim/não (o nome novo pode ser digitado), texto para o resto. */
function Celula({ coluna, valor, opcoes, nome, erro, aviso, aoMudar }: PropsDaCelula) {
  const largura = LARGURAS[coluna.nome] ?? LARGURAS_DO_TIPO[coluna.tipo];
  const lista = coluna.tipo === "sim_nao" ? SIM_OU_NAO : coluna.cadastro && !coluna.varios ? (opcoes?.cadastros[coluna.nome] ?? []).map((v) => ({ valor: v, rotulo: v })) : null;
  if (lista) {
    return (
      <Combobox emTabela digitavel={coluna.tipo !== "sim_nao"} valor={valor} aoMudar={aoMudar} opcoes={lista} className={largura} aria-label={nome} aria-invalid={erro ? true : undefined} />
    );
  }
  return (
    <Input
      aria-label={nome}
      aria-invalid={erro ? true : undefined}
      title={erro?.mensagem ?? aviso?.mensagem ?? coluna.regra}
      inputMode={coluna.tipo === "decimal" ? "decimal" : coluna.tipo === "inteiro" ? "numeric" : undefined}
      className={cn("h-8 rounded-lg px-2", largura, !erro && aviso && "border-alerta")}
      value={valor}
      onChange={(e) => aoMudar(e.target.value)}
    />
  );
}

function SeletorDeFotos({ rotulo, aoEscolher, children, className }: { rotulo: string; aoEscolher: (arquivos: File[]) => void; children: ReactNode; className: string }) {
  return (
    <label className={cn("flex cursor-pointer items-center justify-center text-suave hover:bg-realce hover:text-texto focus-within:border-foco [&_svg]:size-4", className)} title={rotulo}>
      {children}
      <input
        type="file"
        multiple
        accept="image/jpeg,image/png,image/webp"
        className="sr-only"
        aria-label={rotulo}
        onChange={(e) => {
          aoEscolher(imagens(e.target.files));
          e.target.value = "";
        }}
      />
    </label>
  );
}

function Galeria({ posicao, fotos, aoAdicionar, aoRemover, aoTornarPrincipal }: { posicao: number; fotos: FotoDaLinha[]; aoAdicionar: (a: File[]) => void; aoRemover: (id: string) => void; aoTornarPrincipal: (id: string) => void }) {
  const acao = "absolute top-0.5 inline-flex size-6 cursor-pointer items-center justify-center rounded-md border border-borda bg-cartao text-suave hover:text-texto [&_svg]:size-3.5";
  return (
    <div className="flex flex-wrap items-start gap-2" role="group" aria-label={`Fotos da linha ${posicao}`}>
      {fotos.map((f, i) => (
        <figure key={f.id} className="relative size-20 overflow-hidden rounded-lg border border-borda">
          <img src={f.url} alt={f.nome} className="size-full object-cover" />
          <button type="button" className={cn(acao, "left-0.5")} aria-label={`Tornar principal ${f.nome}`} aria-pressed={i === 0} title={i === 0 ? "Foto principal" : "Tornar principal"} onClick={() => aoTornarPrincipal(f.id)}>
            <IconeEstrela cheia={i === 0} />
          </button>
          <button type="button" className={cn(acao, "right-0.5")} aria-label={`Remover ${f.nome}`} title="Remover" onClick={() => aoRemover(f.id)}>
            <IconeLixeira />
          </button>
        </figure>
      ))}
      <SeletorDeFotos rotulo={`Mais fotos, linha ${posicao}`} aoEscolher={aoAdicionar} className="size-20 rounded-lg border border-dashed border-borda-forte">
        <IconeImagemMais />
      </SeletorDeFotos>
    </div>
  );
}

/**
 * A grade do lote: um produto por linha, com o erro (ou aviso) na própria célula e explicado logo abaixo. Estoque e preço por tamanho e as
 * fotos ficam no detalhe da linha, que abre sozinho quando há erro num tamanho.
 */
export function GradeDoLote({ linhas, posicoes, opcoes, erros, faltam, avisos, fotos, marcadas, todasMarcadas, aoMarcar, aoMarcarTodas, aoAlterar, aoColar, aoAdicionarFotos, aoRemoverFoto, aoTornarPrincipal }: Props) {
  const [abertas, setAbertas] = useState<ReadonlySet<number>>(new Set());
  const colunas = (opcoes?.colunas ?? []).filter((c) => !c.porTamanho);
  const porTamanho = (opcoes?.colunas ?? []).filter((c) => c.porTamanho);
  const total = colunas.length + 4;

  function alternar(numero: number) {
    const novas = new Set(abertas);
    if (!novas.delete(numero)) novas.add(numero);
    setAbertas(novas);
  }

  return (
    <div className="overflow-x-auto rounded-xl border border-borda bg-cartao">
      <table className="border-collapse text-sm">
        <caption className="sr-only">Produtos a criar</caption>
        <thead className="text-left text-xs text-suave">
          <tr>
            <th scope="col" className="px-3 py-2">
              <input type="checkbox" aria-label="Marcar todas" className="size-4 accent-[var(--primaria)]" checked={todasMarcadas} onChange={(e) => aoMarcarTodas(e.target.checked)} />
            </th>
            <th scope="col" className="px-1 py-2 font-normal">Linha</th>
            <th scope="col" className="px-1 py-2 font-normal"><span className="sr-only">Tamanhos e fotos</span></th>
            <th scope="col" className="px-1 py-2 font-normal">Fotos</th>
            {colunas.map((c) => (
              <th key={c.nome} scope="col" className="whitespace-nowrap px-1 py-2 font-normal" title={c.regra}>
                {c.rotulo}
                {c.obrigatoria && <span aria-hidden="true" className="text-perigo"> *</span>}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {linhas.map((linha) => {
            const numero = Number(linha.linha);
            const posicao = posicoes.get(numero) ?? numero;
            const errosDaLinha = erros.get(numero) ?? [];
            const avisosDaLinha = avisos.get(numero) ?? [];
            const daLinha = fotos.get(numero) ?? [];
            const emBranco = faltam.get(numero) ?? [];
            const comProblema = errosDaLinha.length > 0 || emBranco.length > 0;
            const aberta = abertas.has(numero) || errosDaLinha.some((e) => e.coluna && ehDeTamanho(e.coluna, opcoes));
            const tamanhos = aberta ? tamanhosDaLinha(linha, opcoes) : [];
            return (
              <Fragment key={numero}>
                <tr className="border-t border-borda">
                  <td className="px-3 py-1">
                    <input type="checkbox" aria-label={`Marcar linha ${posicao}`} className="size-4 accent-[var(--primaria)]" checked={marcadas.has(numero)} onChange={(e) => aoMarcar(numero, e.target.checked)} />
                  </td>
                  <td className={cn("px-1 py-1 tabular-nums", comProblema && "font-semibold text-perigo")}>{posicao}</td>
                  <td className="px-1 py-1">
                    <button type="button" className="inline-flex size-8 cursor-pointer items-center justify-center rounded-lg text-suave hover:bg-realce hover:text-texto" aria-expanded={aberta} aria-label={`Tamanhos e fotos, linha ${posicao}`} title="Tamanhos e fotos" onClick={() => alternar(numero)}>
                      <span className={cn("inline-flex transition-transform motion-reduce:transition-none", !aberta && "-rotate-90")}>
                        <IconeSeta />
                      </span>
                    </button>
                  </td>
                  <td
                    className="px-1 py-1"
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      aoAdicionarFotos(numero, imagens(e.dataTransfer.files));
                    }}
                  >
                    <div className="flex items-center gap-1">
                      {daLinha[0] && (
                        <button type="button" className="relative size-8 shrink-0 cursor-pointer overflow-hidden rounded-lg border border-borda" aria-label={`Ver ${daLinha.length} ${daLinha.length === 1 ? "foto" : "fotos"}, linha ${posicao}`} onClick={() => alternar(numero)}>
                          <img src={daLinha[0].url} alt="" className="size-full object-cover" />
                        </button>
                      )}
                      {daLinha.length > 1 && <span className="text-xs tabular-nums text-suave">+{daLinha.length - 1}</span>}
                      <SeletorDeFotos rotulo={`Adicionar fotos, linha ${posicao}`} aoEscolher={(a) => aoAdicionarFotos(numero, a)} className="size-8 rounded-lg border border-dashed border-borda-forte">
                        <IconeImagemMais />
                      </SeletorDeFotos>
                    </div>
                  </td>
                  {colunas.map((c) => (
                    <td
                      key={c.nome}
                      className="px-1 py-1"
                      onPaste={(e) => {
                        if (aoColar(numero, c.nome, e.clipboardData.getData("text/plain"))) e.preventDefault();
                      }}
                    >
                      <Celula
                        coluna={c}
                        opcoes={opcoes}
                        nome={`${c.rotulo}, linha ${posicao}`}
                        valor={valorDa(linha, c.nome)}
                        erro={errosDaLinha.find((e) => e.coluna === c.nome) ?? (emBranco.includes(c) ? { linha: numero, coluna: c.nome, mensagem: "Campo obrigatório." } : undefined)}
                        aviso={avisosDaLinha.find((e) => e.coluna === c.nome)}
                        aoMudar={(v) => aoAlterar(numero, c.nome, v)}
                      />
                    </td>
                  ))}
                </tr>
                {aberta && (
                  <tr>
                    <td colSpan={total} className="pb-3">
                      {/* Preso à esquerda: continua à vista quando a tabela é rolada de lado. */}
                      <div className="sticky left-0 flex w-fit max-w-[56rem] flex-wrap items-start gap-8 px-12 py-2">
                        {tamanhos.length === 0 ? (
                          <p className="text-xs text-suave">Escolha a grade para preencher estoque e preço por tamanho.</p>
                        ) : (
                          <table className="text-xs">
                            <thead className="text-suave">
                              <tr>
                                <th scope="col" className="pr-2 text-left font-normal">Por tamanho</th>
                                {tamanhos.map((t) => (
                                  <th key={t.chave} scope="col" className="px-1 font-normal">{t.nome}</th>
                                ))}
                              </tr>
                            </thead>
                            <tbody>
                              {porTamanho.map((c) => (
                                <tr key={c.nome}>
                                  <th scope="row" className="pr-2 text-left font-normal" title={c.regra}>{c.rotulo}</th>
                                  {tamanhos.map((t) => {
                                    const cabecalho = `${c.nome}_${t.chave}`;
                                    const erro = errosDaLinha.find((e) => e.coluna === cabecalho);
                                    return (
                                      <td key={t.chave} className="px-1 py-0.5">
                                        <Input aria-label={`${c.rotulo} ${t.nome}, linha ${posicao}`} aria-invalid={erro ? true : undefined} title={erro?.mensagem} inputMode={c.tipo === "inteiro" ? "numeric" : "decimal"} className="h-8 w-20 rounded-lg px-2" value={valorDa(linha, cabecalho)} onChange={(e) => aoAlterar(numero, cabecalho, e.target.value)} />
                                      </td>
                                    );
                                  })}
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        )}
                        <Galeria posicao={posicao} fotos={daLinha} aoAdicionar={(a) => aoAdicionarFotos(numero, a)} aoRemover={(id) => aoRemoverFoto(numero, id)} aoTornarPrincipal={(id) => aoTornarPrincipal(numero, id)} />
                      </div>
                    </td>
                  </tr>
                )}
                {(errosDaLinha.length > 0 || avisosDaLinha.length > 0) && (
                  <tr>
                    <td colSpan={total} className="pb-2">
                      <ul className="sticky left-0 flex w-fit max-w-[56rem] flex-col gap-0.5 px-3 text-xs">
                        {errosDaLinha.map((e, i) => (
                          <li key={`e${i}`} className="text-perigo">
                            {e.mensagem}
                            {e.sugestao && e.coluna && (
                              <button type="button" className="ml-2 cursor-pointer font-medium underline" onClick={() => aoAlterar(numero, e.coluna!, e.sugestao!)}>
                                Usar “{e.sugestao}”
                              </button>
                            )}
                          </li>
                        ))}
                        {avisosDaLinha.map((a, i) => (
                          <li key={`a${i}`} className="text-alerta">{a.mensagem}</li>
                        ))}
                      </ul>
                    </td>
                  </tr>
                )}
              </Fragment>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
