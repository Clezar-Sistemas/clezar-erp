import { useState } from "react";
import { obterArvoreDeCategorias } from "@/features/estoque/categorias/api";
import { carregarGrades } from "@/features/estoque/grades/api";
import { Button } from "@/shared/ui/button";
import { useNotificar } from "@/shared/ui/Toasts";
import { corDaCategoria } from "../../cores";
import { pertence } from "../../indice";
import type { Documento, Elemento, GrupoDeTamanhos, ItemEscrito, OpcoesDoIndice, Pagina } from "../../modelo";
import { useCarga } from "../../useCarga";
import { CAMPO, Cor, Linha, Marca, Numero, Secao } from "./campos";

/** As opções do painel que vêm dos cadastros da empresa. O que for escolhido é gravado no modelo, pelo nome. */

function useDoCadastro<T>(oQue: string, carregar: () => Promise<T[]>): T[] {
  const notificar = useNotificar();
  const { valor } = useCarga(oQue, carregar, () => notificar({ tipo: "erro", texto: `Não foi possível carregar ${oQue}.`, chave: oQue }));
  return valor ?? [];
}

const categoriasAtivas = async () => (await obterArvoreDeCategorias()).filter((c) => c.ativo);

const gradesAtivas = async () => (await carregarGrades({ busca: "", filtros: { ativo: "true" }, ordenar: [{ coluna: "nome", direcao: "asc" }], pagina: 1, tamanho: 100 })).itens;

export function OndeEntra({ categoria, aoMudar }: { categoria?: string; aoMudar: (categoria: string | undefined) => void }) {
  const caminhos = useDoCadastro("as categorias", categoriasAtivas).map((c) => c.caminho);
  // Modelo vindo de outra empresa pode apontar uma categoria que esta não tem: ela continua visível, para a pessoa trocar.
  const opcoes = categoria && !caminhos.includes(categoria) ? [categoria, ...caminhos] : caminhos;

  return (
    <Linha rotulo="Onde entra">
      {(id) => (
        <select id={id} className={CAMPO} value={categoria ?? ""} onChange={(e) => aoMudar(e.target.value || undefined)}>
          <option value="">Na ordem das páginas</option>
          {opcoes.map((c) => (
            <option key={c} value={c}>
              Antes de {c}
            </option>
          ))}
        </select>
      )}
    </Linha>
  );
}

const separar = (texto: string) => texto.split(",").map((t) => t.trim()).filter(Boolean);

function ListaDeTamanhos({ rotulo, valor, aoMudar }: { rotulo: string; valor: string[]; aoMudar: (tamanhos: string[]) => void }) {
  const [digitado, setDigitado] = useState(valor.join(", "));
  // A vírgula que acabou de ser digitada fica; mudança vinda de fora (desfazer) substitui o texto.
  const texto = separar(digitado).join(",") === valor.join(",") ? digitado : valor.join(", ");

  return (
    <input
      aria-label={rotulo}
      className={CAMPO}
      value={texto}
      onChange={(e) => {
        setDigitado(e.target.value);
        aoMudar(separar(e.target.value));
      }}
    />
  );
}

export function QuaisTamanhos({ grupos, aoMudar }: { grupos: GrupoDeTamanhos[]; aoMudar: (grupos: GrupoDeTamanhos[]) => void }) {
  const grades = useDoCadastro("as grades", gradesAtivas);
  const mudarGrupo = (posicao: number, mudanca: Partial<GrupoDeTamanhos>) => aoMudar(grupos.map((g, i) => (i === posicao ? { ...g, ...mudanca } : g)));

  return (
    <Secao titulo="Quais tamanhos">
      <p className="text-xs text-suave">{grupos.length === 0 ? "Automático. Para escolher, adicione uma ou mais grades." : "Cada grupo tem um título e os tamanhos separados por vírgula."}</p>
      {grupos.map((grupo, i) => (
        <div key={i} role="group" aria-label={`Grupo ${i + 1}`} className="flex flex-col gap-1.5 rounded-2xl border border-borda p-2">
          <input aria-label={`Título do grupo ${i + 1}`} className={CAMPO} value={grupo.titulo} onChange={(e) => mudarGrupo(i, { titulo: e.target.value })} />
          <ListaDeTamanhos rotulo={`Tamanhos do grupo ${i + 1}`} valor={grupo.tamanhos} aoMudar={(tamanhos) => mudarGrupo(i, { tamanhos })} />
          <Button variante="fantasma" tamanho="pequeno" onClick={() => aoMudar(grupos.filter((_, j) => j !== i))}>
            Tirar grupo
          </Button>
        </div>
      ))}
      <select
        aria-label="Adicionar grade"
        className={CAMPO}
        value=""
        onChange={(e) => {
          const grade = grades.find((g) => g.id === e.target.value);
          aoMudar([...grupos, grade ? { titulo: grade.nome, tamanhos: grade.tamanhos } : { titulo: "", tamanhos: [] }]);
        }}
      >
        <option value="">Adicionar grade...</option>
        {grades.map((g) => (
          <option key={g.id} value={g.id}>
            {g.nome}
          </option>
        ))}
        <option value="em-branco">Grupo em branco</option>
      </select>
    </Secao>
  );
}

/** Uma cor fixa para a categoria que a pessoa escolher; as outras continuam se revezando. */
export function CoresPorCategoria({ documento, aoMudar }: { documento: Documento; aoMudar: (cores: Record<string, string> | undefined) => void }) {
  const caminhos = useDoCadastro("as categorias", categoriasAtivas).map((c) => c.caminho);
  const fixadas = documento.coresPorCategoria ?? {};
  const livres = caminhos.filter((c) => !(c in fixadas));
  const sem = (nome: string) => {
    const resto = Object.fromEntries(Object.entries(fixadas).filter(([categoria]) => categoria !== nome));
    return Object.keys(resto).length > 0 ? resto : undefined;
  };

  return (
    <>
      {Object.entries(fixadas).map(([nome, cor]) => (
        <div key={nome} className="flex items-center gap-2 text-xs">
          <input type="color" aria-label={`Cor de ${nome}`} className="h-7 w-9 shrink-0 cursor-pointer" value={cor} onChange={(e) => aoMudar({ ...fixadas, [nome]: e.target.value })} />
          <span className="min-w-0 flex-1 truncate">{nome}</span>
          <Button variante="fantasma" tamanho="pequeno" aria-label={`Tirar a cor de ${nome}`} onClick={() => aoMudar(sem(nome))}>
            Tirar
          </Button>
        </div>
      ))}
      {livres.length > 0 && (
        <select aria-label="Fixar a cor de uma categoria" className={CAMPO} value="" onChange={(e) => aoMudar({ ...fixadas, [e.target.value]: corDaCategoria(documento, e.target.value, Object.keys(fixadas).length) })}>
          <option value="">Fixar a cor de uma categoria...</option>
          {livres.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
      )}
    </>
  );
}

const POR_NUMERO = "numero";

/** Os itens que a pessoa escreve, cada um dizendo para onde leva. */
function ItensEscritos({ itens, paginas, aoMudar }: { itens: ItemEscrito[]; paginas: Pagina[]; aoMudar: (itens: ItemEscrito[]) => void }) {
  const trocar = (posicao: number, item: ItemEscrito) => aoMudar(itens.map((atual, i) => (i === posicao ? item : atual)));
  const subir = (posicao: number) => aoMudar(itens.map((item, i) => (i === posicao - 1 ? itens[posicao]! : i === posicao ? itens[posicao - 1]! : item)));

  return (
    <>
      {itens.map((item, i) => (
        <div key={i} role="group" aria-label={`Item ${i + 1}`} className="flex flex-col gap-1.5 rounded-2xl border border-borda p-2">
          <input aria-label={`Texto do item ${i + 1}`} className={CAMPO} value={item.texto} onChange={(e) => trocar(i, { ...item, texto: e.target.value })} />
          <select
            aria-label={`Destino do item ${i + 1}`}
            className={CAMPO}
            value={item.paginaId ?? (item.pagina ? POR_NUMERO : "")}
            onChange={(e) => {
              const destino = e.target.value;
              trocar(i, destino === POR_NUMERO ? { texto: item.texto, pagina: 1 } : destino ? { texto: item.texto, paginaId: destino } : { texto: item.texto });
            }}
          >
            <option value="">Sem link (subtítulo)</option>
            {paginas.map((p, n) => (
              <option key={p.id} value={p.id}>
                {`Página ${n + 1} do modelo: ${p.nome || "Sem nome"}`}
              </option>
            ))}
            <option value={POR_NUMERO}>Número da página no PDF</option>
          </select>
          {item.pagina && <Numero rotulo={`Número da página do item ${i + 1}`} curto="pág." valor={item.pagina} minimo={1} maximo={999} aoMudar={(pagina) => trocar(i, { ...item, pagina: Math.round(pagina) })} />}
          <div className="flex gap-1">
            {i > 0 && (
              <Button variante="fantasma" tamanho="pequeno" onClick={() => subir(i)}>
                Subir
              </Button>
            )}
            <Button variante="fantasma" tamanho="pequeno" onClick={() => aoMudar(itens.filter((_, j) => j !== i))}>
              Tirar item
            </Button>
          </div>
        </div>
      ))}
      <Button variante="contorno" tamanho="pequeno" onClick={() => aoMudar([...itens, { texto: "Novo item" }])}>
        Escrever um item
      </Button>
    </>
  );
}

export function DoIndice({ elemento, paginas, aoMudar }: { elemento: Elemento; paginas: Pagina[]; aoMudar: (mudanca: Partial<Elemento>) => void }) {
  const categorias = useDoCadastro("as categorias", categoriasAtivas);
  const opcoes = elemento.indice ?? {};
  const mudar = (mudanca: OpcoesDoIndice) => aoMudar({ indice: { ...opcoes, ...mudanca } });
  const ocultas = opcoes.ocultas ?? [];

  return (
    <Secao titulo="Índice">
      <Linha rotulo="Estilo">
        {(id) => (
          <select id={id} className={CAMPO} value={opcoes.estilo ?? ""} onChange={(e) => mudar({ estilo: (e.target.value || undefined) as OpcoesDoIndice["estilo"] })}>
            <option value="">Pílulas</option>
            <option value="pontilhado">Pontilhado</option>
            <option value="linhas">Linhas</option>
          </select>
        )}
      </Linha>
      <Linha rotulo="Nomes">
        {(id) => (
          <select id={id} className={CAMPO} value={opcoes.nomes ?? ""} onChange={(e) => mudar({ nomes: (e.target.value || undefined) as OpcoesDoIndice["nomes"] })}>
            <option value="">Caminho completo</option>
            <option value="ultimo">Só o último nome</option>
            <option value="principais">Só as principais</option>
          </select>
        )}
      </Linha>
      <div className="grid grid-cols-2 gap-2">
        <Numero rotulo="Colunas" valor={opcoes.colunas ?? 1} minimo={1} maximo={4} aoMudar={(colunas) => mudar({ colunas: Math.round(colunas) })} />
        <Numero rotulo="Espaço (mm)" curto="↕" valor={opcoes.espaco ?? 2.5} minimo={0} maximo={50} passo={0.5} aoMudar={(espaco) => mudar({ espaco })} />
      </div>
      <Marca rotulo="Número da página" marcado={!opcoes.semPagina} aoMudar={(v) => mudar({ semPagina: !v })} />
      <Marca rotulo="Cores das categorias" marcado={!opcoes.semCores} aoMudar={(v) => mudar({ semCores: !v })} />
      {opcoes.semCores && (
        <>
          <Cor rotulo="Cor do texto" semVazio valor={elemento.cor} aoMudar={(cor) => aoMudar({ cor })} />
          {!opcoes.estilo && <Cor rotulo="Fundo dos itens" valor={elemento.fundo} aoMudar={(fundo) => aoMudar({ fundo })} />}
        </>
      )}
      <ItensEscritos itens={opcoes.escritos ?? []} paginas={paginas} aoMudar={(escritos) => mudar({ escritos: escritos.length > 0 ? escritos : undefined })} />
      {Boolean(opcoes.escritos?.length) && !opcoes.semCategorias && <Marca rotulo="Itens escritos depois das categorias" marcado={Boolean(opcoes.escritosDepois)} aoMudar={(escritosDepois) => mudar({ escritosDepois })} />}
      <Marca rotulo="Listar as categorias" marcado={!opcoes.semCategorias} aoMudar={(v) => mudar({ semCategorias: !v })} />
      {categorias.length > 0 && !opcoes.semCategorias && (
        <fieldset className="flex flex-col gap-1">
          <legend className="mb-1 text-xs text-suave">Categorias que aparecem</legend>
          <div className="flex max-h-48 flex-col gap-1 overflow-auto">
            {categorias.map((c) => {
              const peloPai = ocultas.some((o) => o !== c.caminho && pertence(c.caminho, o));
              return (
                <label key={c.id} className="flex cursor-pointer items-center gap-2 text-xs" style={{ paddingLeft: `${Number(c.nivel)}rem` }}>
                  <input type="checkbox" checked={!peloPai && !ocultas.includes(c.caminho)} disabled={peloPai} onChange={(e) => mudar({ ocultas: e.target.checked ? ocultas.filter((o) => o !== c.caminho) : [...ocultas, c.caminho] })} />
                  {c.nome}
                </label>
              );
            })}
          </div>
        </fieldset>
      )}
    </Secao>
  );
}
