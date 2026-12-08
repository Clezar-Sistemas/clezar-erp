import { opcoesDeFonte } from "../../fontes";
import { CAMPOS, type Documento, type Elemento, type Pagina } from "../../modelo";
import { Button } from "@/shared/ui/button";
import { AreaDeTexto } from "@/shared/ui/campos";
import { CARTAO, dadoAutomatico, mudarPagina, nomeDoElemento, type Alinhamento } from "../documento";
import { BotaoDeIcone, Icone, type NomeDoIcone } from "../icones";
import { AREA, type Editor } from "../useEditor";
import { CAMPO, Cor, Deslizante, Linha, Marca, Numero, Secao } from "./campos";
import { DoQuadro, DoSelo } from "./Aparencia";
import { CoresPorCategoria, DoIndice, OndeEntra, QuaisTamanhos } from "./DoCadastro";
import { DoLink } from "./DoLink";
import { EnviarFonte, FormatoDaFolha } from "./DoModelo";

const ALINHAMENTOS: [Alinhamento, NomeDoIcone, string][] = [
  ["esquerda", "alinharEsquerda", "Alinhar à esquerda"],
  ["centro", "alinharCentro", "Alinhar ao centro"],
  ["direita", "alinharDireita", "Alinhar à direita"],
  ["topo", "alinharTopo", "Alinhar ao topo"],
  ["meio", "alinharMeio", "Alinhar ao meio"],
  ["base", "alinharBase", "Alinhar à base"],
];

/** O painel muda com a seleção: o elemento, vários, ou a página quando não há nada marcado. */
export function Propriedades({ editor, aoTrocarImagem }: { editor: Editor; aoTrocarImagem: (id: string) => void }) {
  const marcados = editor.selecionados;
  if (marcados.length === 0) return <DaSuperficie editor={editor} />;

  const ids = marcados.map((e) => e.id);
  const e = marcados.length === 1 ? marcados[0]! : null;
  const primeiro = marcados[0]!;
  const mudar = (mudanca: Partial<Elemento>) => editor.mudar(ids, mudanca, `${ids.join()}-${Object.keys(mudanca).join()}`);
  const automatico = e && dadoAutomatico(e);
  const temTexto = e && (e.tipo === "texto" || e.tipo === "botao");
  const temLetra = marcados.every((m) => ["texto", "botao", "selos", "tamanhos", "indice"].includes(m.tipo));
  const temCorDoTexto = temLetra && marcados.every((m) => m.tipo !== "indice" && m.tipo !== "tamanhos");
  const temCaixa = marcados.every((m) => ["texto", "botao", "forma", "imagem"].includes(m.tipo));
  const temTraco = marcados.every((m) => m.tipo === "linha" || m.tipo === "desenho");
  const agrupado = marcados.some((m) => m.grupo);

  return (
    <div>
      <div className="flex items-start gap-2 border-b border-borda px-3 py-3">
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold">{e ? nomeDoElemento(e) : `${marcados.length} elementos`}</p>
          {automatico && (
            <p className="mt-1 flex items-start gap-1 text-xs text-suave">
              <span className="mt-0.5 text-acao-amarelo">
                <Icone nome="raio" tamanho={12} />
              </span>
              <span>
                <strong className="font-semibold text-texto">Automático.</strong> {automatico}
              </span>
            </p>
          )}
        </div>
        <BotaoDeIcone nome="duplicar" rotulo="Duplicar" aoClicar={editor.duplicar} />
        <BotaoDeIcone nome="lixeira" rotulo="Excluir" desabilitado={editor.livres.length === 0} aoClicar={editor.excluir} />
      </div>

      <Secao titulo="Alinhar">
        <div className="flex justify-between">
          {ALINHAMENTOS.map(([valor, icone, rotulo]) => (
            <BotaoDeIcone key={valor} nome={icone} rotulo={rotulo} aoClicar={() => editor.alinhar(valor)} />
          ))}
        </div>
        {marcados.length > 1 && (
          <div className="flex flex-wrap items-center gap-2">
            <BotaoDeIcone nome="distribuirH" rotulo="Distribuir na horizontal" aoClicar={() => editor.distribuir("horizontal")} />
            <BotaoDeIcone nome="distribuirV" rotulo="Distribuir na vertical" aoClicar={() => editor.distribuir("vertical")} />
            <Button variante="contorno" tamanho="pequeno" onClick={editor.agrupar}>
              Agrupar
            </Button>
            {agrupado && (
              <Button variante="fantasma" tamanho="pequeno" onClick={editor.desagrupar}>
                Desagrupar
              </Button>
            )}
          </div>
        )}
      </Secao>

      {temTexto && (
        <Secao titulo="Conteúdo">
          <AreaDeTexto aria-label="Texto" rows={3} className="min-h-16 text-xs" value={e.texto ?? ""} onChange={(ev) => mudar({ texto: ev.target.value })} />
          <select aria-label="Inserir campo do sistema" className={CAMPO} value="" onChange={(ev) => mudar({ texto: `${e.texto ?? ""}${ev.target.value}` })}>
            <option value="">Inserir campo do sistema...</option>
            {CAMPOS.map((c) => (
              <option key={c.campo} value={c.campo}>
                {c.rotulo}
              </option>
            ))}
          </select>
          {e.tipo === "texto" && e.texto?.includes("{produto.tamanhos}") && (
            <Linha rotulo="Sem estoque">
              {(id) => (
                <select id={id} className={CAMPO} value={e.semEstoque ?? ""} onChange={(ev) => mudar({ semEstoque: (ev.target.value || undefined) as Elemento["semEstoque"] })}>
                  <option value="">Mostrar igual</option>
                  <option value="riscar">Riscar o tamanho</option>
                  <option value="esconder">Esconder o tamanho</option>
                </select>
              )}
            </Linha>
          )}
        </Secao>
      )}

      {temLetra && (
        <Secao titulo="Letra">
          <div className="grid grid-cols-[1fr_5.5rem] gap-2">
            <select aria-label="Fonte" className={CAMPO} value={primeiro.fonte} onChange={(ev) => mudar({ fonte: ev.target.value })}>
              {opcoesDeFonte(editor.documento).map((f) => (
                <option key={f.valor} value={f.valor}>
                  {f.rotulo}
                </option>
              ))}
            </select>
            <Numero rotulo="Tamanho da letra" curto="pt" valor={primeiro.tamanho ?? 11} minimo={4} aoMudar={(tamanho) => mudar({ tamanho })} />
          </div>
          <EnviarFonte documento={editor.documento} atualizar={editor.atualizar} aoUsar={mudar} />
          <div className="flex flex-wrap gap-1">
            <BotaoDeIcone nome="negrito" rotulo="Negrito" ativo={Boolean(primeiro.negrito)} aoClicar={() => mudar({ negrito: !primeiro.negrito })} />
            <BotaoDeIcone nome="italico" rotulo="Itálico" ativo={Boolean(primeiro.italico)} aoClicar={() => mudar({ italico: !primeiro.italico })} />
            {temCorDoTexto && <BotaoDeIcone nome="sublinhado" rotulo="Sublinhado" ativo={Boolean(primeiro.sublinhado)} aoClicar={() => mudar({ sublinhado: !primeiro.sublinhado })} />}
            {marcados.every((m) => m.tipo === "texto" || m.tipo === "selos") &&
              (["left", "center", "right"] as const).map((lado) => (
                <BotaoDeIcone
                  key={lado}
                  nome={lado === "left" ? "esquerda" : lado === "center" ? "centro" : "direita"}
                  rotulo={lado === "left" ? "Texto à esquerda" : lado === "center" ? "Texto centralizado" : "Texto à direita"}
                  ativo={(primeiro.alinhamento ?? "left") === lado}
                  aoClicar={() => mudar({ alinhamento: lado })}
                />
              ))}
          </div>
          {temCorDoTexto && (
            <>
              <div className="grid grid-cols-2 gap-2">
                <Numero rotulo="Entrelinha" curto="↕" valor={primeiro.entrelinha ?? 1.25} minimo={0.7} maximo={4} passo={0.05} aoMudar={(entrelinha) => mudar({ entrelinha })} />
                <Numero rotulo="Espaço entre letras" curto="↔" valor={primeiro.espacamento ?? 0} minimo={-2} maximo={40} passo={0.1} aoMudar={(espacamento) => mudar({ espacamento })} />
              </div>
              {marcados.every((m) => m.tipo === "texto") && <Marca rotulo="Centralizar na altura" marcado={Boolean(primeiro.centrado)} aoMudar={(centrado) => mudar({ centrado })} />}
              <Cor rotulo="Cor do texto" semVazio valor={primeiro.cor} aoMudar={(cor) => mudar({ cor })} />
            </>
          )}
        </Secao>
      )}

      {e?.tipo === "imagem" && (
        <Secao titulo="Imagem">
          {e.origem === "foto" && (
            <Linha rotulo="Qual foto">
              {(id) => (
                <select id={id} className={CAMPO} value={e.numeroDaFoto ?? 1} onChange={(ev) => mudar({ numeroDaFoto: Number(ev.target.value) > 1 ? Number(ev.target.value) : undefined })}>
                  <option value={1}>A principal</option>
                  {[2, 3, 4, 5].map((n) => (
                    <option key={n} value={n}>{`A ${n}ª foto`}</option>
                  ))}
                </select>
              )}
            </Linha>
          )}
          {e.origem === "arquivo" && (
            <Button variante="contorno" tamanho="pequeno" onClick={() => aoTrocarImagem(e.id)}>
              Substituir imagem
            </Button>
          )}
          <Linha rotulo="Ajuste">
            {(id) => (
              <select id={id} className={CAMPO} value={e.ajuste ?? "contain"} onChange={(ev) => mudar({ ajuste: ev.target.value as Elemento["ajuste"] })}>
                <option value="contain">Mostrar inteira</option>
                <option value="cover">Preencher e cortar</option>
              </select>
            )}
          </Linha>
          {e.ajuste === "cover" && (
            <>
              <Deslizante rotulo="Foco ↔" valor={e.foco?.x ?? 50} aoMudar={(x) => mudar({ foco: { x, y: e.foco?.y ?? 50 } })} />
              <Deslizante rotulo="Foco ↕" valor={e.foco?.y ?? 50} aoMudar={(y) => mudar({ foco: { x: e.foco?.x ?? 50, y } })} />
            </>
          )}
        </Secao>
      )}

      {e?.tipo === "indice" && <DoIndice elemento={e} paginas={editor.documento.paginas} aoMudar={mudar} />}
      {e?.tipo === "tamanhos" && <QuaisTamanhos grupos={e.grupos ?? []} aoMudar={(grupos) => mudar({ grupos: grupos.length > 0 ? grupos : undefined })} />}

      {e?.tipo === "tamanhos" && <DoQuadro quadro={e.quadro} aoMudar={(quadro) => mudar({ quadro })} />}
      {e?.tipo === "selos" && <DoSelo elemento={e} aoMudar={mudar} />}
      {e && !["indice", "selos", "tamanhos"].includes(e.tipo) && <DoLink elemento={e} paginas={editor.documento.paginas} aoMudar={mudar} />}

      {temCaixa && (
        <Secao titulo="Preenchimento e borda">
          <Cor rotulo="Fundo" valor={primeiro.fundo} aoMudar={(fundo) => mudar({ fundo })} />
          <Cor rotulo="Borda" valor={primeiro.borda} aoMudar={(borda) => mudar({ borda })} />
          <div className="grid grid-cols-2 gap-2">
            <Numero rotulo="Espessura" valor={primeiro.espessura ?? 0.3} minimo={0} passo={0.1} aoMudar={(espessura) => mudar({ espessura })} />
            {!primeiro.forma && <Numero rotulo="Cantos" valor={primeiro.raio ?? 0} minimo={0} passo={0.5} aoMudar={(raio) => mudar({ raio })} />}
          </div>
          <Marca rotulo="Borda tracejada" marcado={Boolean(primeiro.tracejado)} aoMudar={(tracejado) => mudar({ tracejado })} />
          {e && (e.forma === "poligono" || e.forma === "estrela") && <Numero rotulo={e.forma === "estrela" ? "Pontas" : "Lados"} valor={e.lados ?? (e.forma === "estrela" ? 5 : 6)} minimo={3} maximo={12} aoMudar={(lados) => mudar({ lados: Math.round(lados) })} />}
        </Secao>
      )}

      {temTraco && (
        <Secao titulo="Traço">
          <Cor rotulo="Cor do traço" semVazio valor={primeiro.borda} aoMudar={(borda) => mudar({ borda })} />
          <Numero rotulo="Espessura" valor={primeiro.espessura ?? 0.6} minimo={0.1} passo={0.1} aoMudar={(espessura) => mudar({ espessura })} />
          <Marca rotulo="Tracejado" marcado={Boolean(primeiro.tracejado)} aoMudar={(tracejado) => mudar({ tracejado })} />
          {marcados.every((m) => m.tipo === "linha") && (
            <div className="flex gap-4">
              <Marca rotulo="Seta no começo" marcado={Boolean(primeiro.pontaInicial)} aoMudar={(v) => mudar({ pontaInicial: v ? "seta" : undefined })} />
              <Marca rotulo="Seta no fim" marcado={Boolean(primeiro.pontaFinal)} aoMudar={(v) => mudar({ pontaFinal: v ? "seta" : undefined })} />
            </div>
          )}
          {marcados.every((m) => m.tipo === "desenho") && (
            <>
              <div className="flex gap-4">
                <Marca rotulo="Curva suave" marcado={Boolean(primeiro.curvo)} aoMudar={(curvo) => mudar({ curvo })} />
                <Marca rotulo="Fechar forma" marcado={Boolean(primeiro.fechado)} aoMudar={(fechado) => mudar({ fechado })} />
              </div>
              {primeiro.fechado && <Cor rotulo="Preenchimento" valor={primeiro.fundo} aoMudar={(fundo) => mudar({ fundo })} />}
            </>
          )}
        </Secao>
      )}

      <Secao titulo="Aparência">
        <Deslizante rotulo="Opacidade" valor={Math.round((primeiro.opacidade ?? 1) * 100)} aoMudar={(v) => mudar({ opacidade: v >= 100 ? undefined : v / 100 })} />
      </Secao>

      {e && (
        <Secao titulo="Posição e tamanho (mm)">
          <div className="grid grid-cols-2 gap-2">
            <Numero rotulo="X (mm)" curto="X" valor={e.x} aoMudar={(x) => mudar({ x })} />
            <Numero rotulo="Y (mm)" curto="Y" valor={e.y} aoMudar={(y) => mudar({ y })} />
            <Numero rotulo="Largura" curto="L" valor={e.largura} minimo={1} aoMudar={(largura) => mudar(e.travarProporcao ? { largura, altura: Math.round(((largura * e.altura) / e.largura) * 10) / 10 } : { largura })} />
            <Numero rotulo="Altura" curto="A" valor={e.altura} minimo={1} aoMudar={(altura) => mudar(e.travarProporcao ? { altura, largura: Math.round(((altura * e.largura) / e.altura) * 10) / 10 } : { altura })} />
            <Numero rotulo="Giro (graus)" curto="°" valor={e.rotacao ?? 0} aoMudar={(rotacao) => mudar({ rotacao })} />
          </div>
          <Marca rotulo="Manter a proporção" marcado={Boolean(e.travarProporcao)} aoMudar={(travarProporcao) => mudar({ travarProporcao })} />
        </Secao>
      )}
    </div>
  );
}

function DaSuperficie({ editor }: { editor: Editor }) {
  const { documento, superficie, atualizar } = editor;

  if (superficie === CARTAO) {
    const mudar = (mudanca: Partial<Documento["cartao"]>) => atualizar((d) => ({ ...d, cartao: { ...d.cartao, ...mudanca } }), `cartao-${Object.keys(mudanca).join()}`);
    return (
      <Secao titulo="Cartão do produto">
        <p className="text-xs text-suave">Desenhe um cartão só: ele se repete para cada produto e se ajusta ao espaço da página.</p>
        <div className="grid grid-cols-2 gap-2">
          <Numero rotulo="Largura (mm)" curto="L" valor={documento.cartao.largura} minimo={20} maximo={210} aoMudar={(largura) => mudar({ largura })} />
          <Numero rotulo="Altura (mm)" curto="A" valor={documento.cartao.altura} minimo={20} maximo={297} aoMudar={(altura) => mudar({ altura })} />
        </div>
      </Secao>
    );
  }

  const pagina = documento.paginas.find((p) => p.id === superficie);
  if (!pagina) return null;
  const mudar = (mudanca: Partial<Pagina>) => atualizar((d) => mudarPagina(d, pagina.id, mudanca), `${pagina.id}-${Object.keys(mudanca).join()}`);
  const area = pagina.area;

  return (
    <div>
      <Secao titulo={pagina.tipo === "produtos" ? "Página de produtos" : "Página fixa"}>
        <input aria-label="Nome da página" className={CAMPO} value={pagina.nome} onChange={(e) => mudar({ nome: e.target.value })} />
        <Cor rotulo="Fundo da página" valor={pagina.fundo} aoMudar={(fundo) => mudar({ fundo })} />
        {pagina.tipo === "fixa" && <OndeEntra categoria={pagina.antesDaCategoria} aoMudar={(antesDaCategoria) => mudar({ antesDaCategoria })} />}
      </Secao>
      <FormatoDaFolha documento={documento} atualizar={atualizar} />
      {area && (
        <Secao titulo="Cartões por página">
          <p className="text-xs text-suave">Esta página se repete até caberem todos os produtos, uma sequência por categoria.</p>
          <div className="grid grid-cols-2 gap-2">
            <Numero rotulo="Colunas" valor={area.colunas} minimo={1} maximo={8} aoMudar={(colunas) => mudar({ area: { ...area, colunas: Math.round(colunas) } })} />
            <Numero rotulo="Linhas" valor={area.linhas} minimo={1} maximo={8} aoMudar={(linhas) => mudar({ area: { ...area, linhas: Math.round(linhas) } })} />
            <Numero rotulo="Espaço (mm)" curto="Espaço" valor={area.espaco} minimo={0} aoMudar={(espaco) => mudar({ area: { ...area, espaco } })} />
          </div>
          <Button variante="contorno" tamanho="pequeno" onClick={() => editor.selecionar([AREA])}>
            Ajustar a área na folha
          </Button>
          <Button variante="fantasma" tamanho="pequeno" onClick={() => editor.abrir(CARTAO)}>
            Editar o cartão do produto
          </Button>
        </Secao>
      )}
      <Secao titulo="Cores das categorias">
        <div className="flex flex-wrap items-center gap-2">
          {documento.destaques.map((cor, i) => (
            <input key={i} type="color" aria-label={`Cor de categoria ${i + 1}`} className="h-8 w-10 cursor-pointer" value={cor} onChange={(e) => atualizar((d) => ({ ...d, destaques: d.destaques.map((c, j) => (j === i ? e.target.value : c)) }), `destaque-${i}`)} />
          ))}
        </div>
        <CoresPorCategoria documento={documento} aoMudar={(coresPorCategoria) => atualizar((d) => ({ ...d, coresPorCategoria }), "cores-por-categoria")} />
      </Secao>
    </div>
  );
}
