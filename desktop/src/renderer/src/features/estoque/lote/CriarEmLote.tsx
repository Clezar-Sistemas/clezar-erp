import { useCallback, useEffect, useMemo, useState } from "react";
import { useBloqueioDeNavegacao, useNavegacaoOpcional } from "@/app/navegacao";
import { Button } from "@/shared/ui/button";
import { BlocoLateral } from "@/shared/ui/PainelLateral";
import { useNotificar } from "@/shared/ui/Toasts";
import { VoltarDoDesvio } from "@/shared/ui/VoltarDoDesvio";
import { IconeCadastros, IconeFiltro, IconeImagemMais, IconeMais, IconeSalvar } from "@/shared/ui/icones";
import { montarXlsx } from "@/shared/impressao/planilha";
import { baixarArquivo } from "@/shared/lib/baixar";
import { paraBase64 as fotoEmBase64 } from "@/shared/lib/imagem";
import { avisarMudanca } from "@/shared/lib/mudancas";
import { cn } from "@/shared/lib/utils";
import { adicionarImagem } from "@/features/estoque/produtos/api";
import { carregarOpcoes, enviarLinhas, lerPlanilha, type LinhaDaImportacao, type OpcoesDaImportacao, type ResultadoDaImportacao } from "./api";
import { BotaoDaPlanilha } from "./BotaoDaPlanilha";
import { CadastrosNovos } from "./CadastrosNovos";
import { CorpoDoLote } from "./CorpoDoLote";
import { EdicaoEmMassa } from "./EdicaoEmMassa";
import { distribuir, useFotosDoLote } from "./fotos";
import { GradeDoLote } from "./GradeDoLote";
import { montarModelo } from "./modelo";
import { PainelDaPlanilha } from "./PainelDaPlanilha";
import { PainelDasFotos } from "./PainelDasFotos";
import { ResultadoDoLote, type FalhaDeFoto } from "./ResultadoDoLote";
import { useRevisao } from "./useRevisao";
import { colar, comValor, faltamNa, lerColagem, linhaVazia, linhasEmPlanilha, MAXIMO_DE_BYTES, MAXIMO_DE_LINHAS, paraBase64, porLinha, preenchida, proximoNumero, substituirValor, valorDa } from "./valores";

/** Linhas por página: cada uma tem mais de dez campos, e duas mil de uma vez travariam a tela. */
export const LINHAS_POR_PAGINA = 50;

const XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
const RAIZES = ["estoque/produtos", "estoque/marcas", "estoque/categorias", "estoque/colecoes", "estoque/composicoes", "estoque/selos"];

interface Concluido {
  resultado: ResultadoDaImportacao;
  fotos: number;
  falhas: FalhaDeFoto[];
}

/** Criar vários produtos de uma vez numa grade: digitando, colando do Excel ou trazendo uma planilha, já com as fotos. */
export function CriarEmLote() {
  const notificar = useNotificar();
  const navegacao = useNavegacaoOpcional();
  const recusar = useCallback((texto: string) => notificar({ tipo: "erro", texto }), [notificar]);
  const { fotos, adicionar, remover, tornarPrincipal, descartar, limpar } = useFotosDoLote(recusar);
  const [linhas, setLinhas] = useState<LinhaDaImportacao[]>(() => [linhaVazia(1)]);
  const [criarCadastros, setCriarCadastros] = useState(true);
  const [opcoes, setOpcoes] = useState<OpcoesDaImportacao | null>(null);
  const [planilhaAberta, setPlanilhaAberta] = useState(false);
  const [lendo, setLendo] = useState(false);
  const [fotosAbertas, setFotosAbertas] = useState(false);
  // Gravando os produtos e depois as fotos: o texto diz em que ponto está.
  const [gravando, setGravando] = useState<string | null>(null);
  const [concluido, setConcluido] = useState<Concluido | null>(null);
  const [sobras, setSobras] = useState<string[]>([]);
  // Linhas em que os obrigatórios em branco já são cobrados: as que vieram de planilha e todas depois de tentar criar.
  const [cobradas, setCobradas] = useState<ReadonlySet<number>>(new Set());
  // O filtro guarda quais linhas entraram ao ser escolhido: uma linha corrigida não some debaixo de quem está digitando.
  const [filtro, setFiltro] = useState<{ tipo: string; linhas: Set<number> | null }>({ tipo: "todas", linhas: null });
  const [pagina, setPagina] = useState(0);
  const [marcadas, setMarcadas] = useState<ReadonlySet<number>>(new Set());

  // As linhas em branco ficam de fora; uma com foto conta (e o servidor diz o que falta nela).
  const comFoto = [...fotos.keys()].join(",");
  const aCriar = useMemo(() => {
    const numeros = new Set(comFoto.split(",").map(Number));
    return linhas.filter((l) => preenchida(l) || numeros.has(Number(l.linha)));
  }, [linhas, comFoto]);
  const { resultado, setResultado } = useRevisao(aCriar, criarCadastros);

  useBloqueioDeNavegacao(!concluido && aCriar.length > 0, "Os produtos ainda não foram criados. Se sair agora, o que está na grade (e as fotos) será perdido.");

  // Ao entrar e ao abrir a planilha: cadastros feitos em outra aba (uma grade que faltava) passam a valer.
  useEffect(() => {
    let atual = true;
    void carregarOpcoes().then((r) => {
      if (!atual) return;
      if (r.ok) setOpcoes(r.valor);
      else notificar({ tipo: "erro", texto: r.erro });
    });
    return () => {
      atual = false;
    };
  }, [planilhaAberta, notificar]);

  const posicoes = useMemo(() => new Map(linhas.map((l, i) => [Number(l.linha), i + 1])), [linhas]);
  const colunas = opcoes?.colunas ?? [];
  const exigidas = aCriar.length > 0 ? aCriar : linhas.slice(0, 1);
  const incompletas = new Map(exigidas.map((l) => [Number(l.linha), faltamNa(l, colunas)] as const).filter(([, faltam]) => faltam.length > 0));
  const faltam = new Map([...incompletas].filter(([numero]) => cobradas.has(numero)));
  // O "preencha" do servidor sai: quem diz o que falta é a tela, e só na hora certa.
  const problemas = (resultado?.erros ?? []).filter((e) => {
    const linha = linhas.find((l) => Number(l.linha) === Number(e.linha));
    return !(linha && colunas.some((c) => c.nome === e.coluna && c.obrigatoria && !c.porTamanho && !valorDa(linha, c.nome).trim()));
  });
  const erros = porLinha(problemas);
  const avisos = porLinha(resultado?.avisos ?? []);
  const comErro = linhas.filter((l) => erros.has(Number(l.linha)) || faltam.has(Number(l.linha)));
  const comAviso = linhas.filter((l) => avisos.has(Number(l.linha)));
  const visiveis = filtro.linhas ? linhas.filter((l) => filtro.linhas!.has(Number(l.linha))) : linhas;
  const paginas = Math.max(1, Math.ceil(visiveis.length / LINHAS_POR_PAGINA));
  const atual = Math.min(pagina, paginas - 1);
  const todas = () => setFiltro({ tipo: "todas", linhas: null });

  function filtrar(tipo: string) {
    const escolhidas = tipo === "erro" ? comErro : tipo === "aviso" ? comAviso : null;
    setFiltro({ tipo, linhas: escolhidas && new Set(escolhidas.map((l) => Number(l.linha))) });
    setPagina(0);
  }

  /** A grade nunca fica sem onde digitar. */
  function trocarLinhas(novas: LinhaDaImportacao[]) {
    setLinhas(novas.length > 0 ? novas : [linhaVazia(1)]);
  }

  function acrescentar(novas: LinhaDaImportacao[]) {
    const total = [...linhas, ...novas].slice(0, MAXIMO_DE_LINHAS);
    trocarLinhas(total);
    todas();
    setPagina(Math.ceil(total.length / LINHAS_POR_PAGINA) - 1);
  }

  function excluir() {
    descartar(marcadas);
    trocarLinhas(linhas.filter((l) => !marcadas.has(Number(l.linha))));
    setMarcadas(new Set());
  }

  function duplicar() {
    let numero = proximoNumero(linhas);
    // A referência não se repete e as fotos são de cada produto.
    acrescentar(linhas.filter((l) => marcadas.has(Number(l.linha))).map((l) => comValor({ ...l, linha: numero++ }, "referencia", "")));
    setMarcadas(new Set());
  }

  function aoColar(numero: number, coluna: string, texto: string) {
    const dados = lerColagem(texto);
    if (!dados) return false;
    trocarLinhas(colar(linhas, numero, (opcoes?.colunas ?? []).filter((c) => !c.porTamanho).map((c) => c.nome), coluna, dados));
    todas();
    return true;
  }

  async function lerArquivo(arquivo: File | undefined) {
    if (!arquivo || lendo) return;
    if (arquivo.size > MAXIMO_DE_BYTES) {
      notificar({ tipo: "erro", texto: `O arquivo passa de ${MAXIMO_DE_BYTES / (1024 * 1024)} MB.` });
      return;
    }
    setLendo(true);
    const resposta = await lerPlanilha(arquivo.name, paraBase64(new Uint8Array(await arquivo.arrayBuffer())));
    setLendo(false);
    if (!resposta.ok) {
      notificar({ tipo: "erro", texto: resposta.erro });
      return;
    }
    // As linhas em branco saem; as da planilha ganham números novos para não bater com as já digitadas.
    const manter = linhas.filter((l) => preenchida(l) || fotos.has(Number(l.linha)));
    const numero = proximoNumero(manter);
    const total = [...manter, ...resposta.valor.map((l, i) => ({ ...l, linha: numero + i }))].slice(0, MAXIMO_DE_LINHAS);
    trocarLinhas(total);
    setCobradas(new Set([...cobradas, ...total.slice(manter.length).map((l) => Number(l.linha))]));
    todas();
    setPagina(0);
    setPlanilhaAberta(false);
    notificar({ tipo: "sucesso", texto: `${resposta.valor.length} ${resposta.valor.length === 1 ? "linha trazida" : "linhas trazidas"} da planilha.` });
  }

  function distribuirFotos(arquivos: File[]) {
    const { porLinha: daLinha, sobras: semDono } = distribuir(
      arquivos.filter((f) => f.type.startsWith("image/")),
      (f) => f.name,
      aCriar.map((l) => ({ linha: Number(l.linha), referencia: valorDa(l, "referencia"), nome: valorDa(l, "nome") })),
    );
    for (const [linha, lista] of daLinha) void adicionar(linha, lista);
    setSobras(semDono.map((f) => f.name));
    setFotosAbertas(false);
    const casadas = [...daLinha.values()].reduce((soma, lista) => soma + lista.length, 0);
    if (casadas > 0) notificar({ tipo: "sucesso", texto: casadas === 1 ? "1 foto colocada no produto." : `${casadas} fotos colocadas nos produtos.` });
  }

  async function criar() {
    if (gravando) return;
    const cobrar = () => setCobradas(new Set(exigidas.map((l) => Number(l.linha))));
    if (incompletas.size > 0) {
      cobrar();
      notificar({ tipo: "erro", texto: "Preencha os campos obrigatórios marcados na grade." });
      return;
    }
    setGravando("Criando...");
    const resposta = await enviarLinhas(aCriar, false, criarCadastros);
    if (!resposta.ok || !resposta.valor.aplicada) {
      setGravando(null);
      // Entre conferir e gravar algo mudou (outra pessoa cadastrou a mesma referência, por exemplo): o relatório novo vale.
      if (resposta.ok) setResultado(resposta.valor);
      cobrar();
      notificar({ tipo: "erro", texto: resposta.ok ? "Os produtos não puderam ser criados: veja os problemas. Nada foi gravado." : resposta.erro });
      return;
    }

    const falhas: FalhaDeFoto[] = [];
    const comFotos = resposta.valor.produtos.flatMap((p) => (fotos.get(Number(p.linha)) ?? []).map((foto) => ({ produto: p, foto })));
    let enviadas = 0;
    // Uma de cada vez, na ordem: a primeira que sobe é a principal.
    for (const [i, { produto, foto }] of comFotos.entries()) {
      setGravando(`Enviando foto ${i + 1} de ${comFotos.length}...`);
      const linha = aCriar.find((l) => Number(l.linha) === Number(produto.linha))!;
      const { produto: salvo, erro } = await adicionarImagem(produto.id, await fotoEmBase64(foto.arquivo)).catch(() => ({ produto: undefined, erro: "sem conexão" }));
      if (salvo) enviadas++;
      else falhas.push({ produto: valorDa(linha, "nome"), foto: foto.nome, motivo: erro ?? "o servidor recusou" });
    }

    setGravando(null);
    const quantos = Number(resposta.valor.importados);
    notificar({ tipo: "sucesso", texto: quantos === 1 ? "1 produto criado." : `${quantos} produtos criados.` });
    RAIZES.forEach(avisarMudanca);
    setConcluido({ resultado: resposta.valor, fotos: enviadas, falhas });
  }

  function baixarModelo() {
    if (opcoes) baixarArquivo("modelo-de-produtos.xlsx", montarModelo(opcoes), XLSX);
  }

  function recomecar() {
    limpar();
    setLinhas([linhaVazia(1)]);
    setMarcadas(new Set());
    setSobras([]);
    setCobradas(new Set());
    todas();
    setPagina(0);
    setConcluido(null);
  }

  const total = aCriar.length;
  // Conferir não desabilita o botão nem troca o texto ao lado: piscaria a cada tecla (e o servidor confere de novo ao gravar).
  const motivo = problemas.length > 0 || faltam.size > 0 ? "Corrija os problemas." : undefined;
  const situacao =
    total === 0 || problemas.length > 0 || faltam.size > 0
      ? ""
      : incompletas.size > 0
        ? `Falta preencher os campos com * em ${incompletas.size === 1 ? "1 linha" : `${incompletas.size} linhas`}.`
        : resultado
          ? "Tudo certo para criar."
          : "";
  const barra = "gap-2 [&_svg]:size-4";

  return (
    <div className="flex min-h-full flex-col bg-fundo-suave">
      <header className="superficie-de-trabalho sticky top-0 z-10 flex flex-wrap items-center gap-3 px-6 py-3">
        <VoltarDoDesvio />
        <h1 className="text-lg font-semibold">Criar produtos em lote</h1>
      </header>

      {concluido ? (
        <ResultadoDoLote resultado={concluido.resultado} fotosEnviadas={concluido.fotos} falhas={concluido.falhas} colunas={opcoes?.colunas ?? []} aoVerProdutos={navegacao ? () => void navegacao.abrir("estoque/produtos") : undefined} aoRecomecar={recomecar} />
      ) : (
        <CorpoDoLote
          largo
          lateral={
            <>
              <BlocoLateral titulo="Mostrar" icone={<IconeFiltro />}>
                <div role="radiogroup" aria-label="Mostrar" className="flex flex-col gap-1">
                  {[
                    { valor: "todas", rotulo: "Todas", quantas: linhas.length },
                    { valor: "erro", rotulo: "Com erro", quantas: comErro.length },
                    { valor: "aviso", rotulo: "Com aviso", quantas: comAviso.length },
                  ].map((o) => (
                    <button
                      key={o.valor}
                      type="button"
                      role="radio"
                      aria-checked={filtro.tipo === o.valor}
                      className={cn("flex h-9 cursor-pointer items-center justify-between rounded-xl px-3 text-sm transition-colors hover:bg-realce", filtro.tipo === o.valor ? "bg-campo font-medium" : "text-suave")}
                      onClick={() => filtrar(o.valor)}
                    >
                      {o.rotulo}
                      <span className="tabular-nums">{o.quantas}</span>
                    </button>
                  ))}
                </div>
                <p role="status" className="mt-2 px-3 text-xs text-suave">
                  {situacao}
                </p>
              </BlocoLateral>
              <BlocoLateral titulo="Cadastros" icone={<IconeCadastros />}>
                <label className="flex cursor-pointer items-start gap-2 text-sm">
                  <input type="checkbox" className="mt-0.5 size-4 shrink-0 accent-[var(--primaria)]" checked={criarCadastros} onChange={(e) => setCriarCadastros(e.target.checked)} />
                  Criar marca, categoria, coleção, composição e selo que não existirem
                </label>
                <div className="mt-4 empty:hidden">
                  <CadastrosNovos novos={resultado?.novos ?? []} opcoes={opcoes} criarCadastros={criarCadastros} aoSubstituir={(coluna, de, para) => trocarLinhas(substituirValor(linhas, coluna, de, para))} />
                </div>
              </BlocoLateral>
            </>
          }
          acoes={
            <>
              <Button type="button" variante="contorno" className={barra} onClick={() => setFotosAbertas(true)}>
                <IconeImagemMais />
                Várias fotos
              </Button>
              <BotaoDaPlanilha
                vazia={total === 0}
                aoImportar={() => setPlanilhaAberta(true)}
                aoBaixar={() => (total === 0 ? baixarModelo() : baixarArquivo("produtos-em-lote.xlsx", montarXlsx(linhasEmPlanilha(opcoes?.colunas ?? [], aCriar)), XLSX))}
              />
              <Button type="button" className={barra} ocupado={gravando !== null} motivoDesabilitado={motivo} lado="acima" onClick={() => void criar()}>
                <IconeSalvar />
                {gravando ?? (total === 0 ? "Criar produtos" : total === 1 ? "Criar 1 produto" : `Criar ${total} produtos`)}
              </Button>
            </>
          }
        >
          {/* As fotos soltas fora de uma linha são distribuídas pelo nome. */}
          <div
            className="flex flex-col gap-4"
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              distribuirFotos(Array.from(e.dataTransfer.files));
            }}
          >
            {opcoes && opcoes.grades.length === 0 && <p className="rounded-padrao bg-alerta-suave px-3 py-2 text-sm text-alerta">Cadastre ao menos uma grade antes: ela não é criada por aqui.</p>}

            {(erros.get(0) ?? []).map((e, i) => (
              <p key={i} role="alert" className="rounded-padrao bg-perigo-suave px-3 py-2 text-sm text-perigo">{e.mensagem}</p>
            ))}

            {sobras.length > 0 && (
              <div role="alert" className="flex flex-wrap items-center justify-between gap-2 rounded-padrao bg-alerta-suave px-3 py-2 text-sm text-alerta">
                <span>
                  {sobras.length === 1 ? "1 foto não casou" : `${sobras.length} fotos não casaram`} com a referência ou o nome de nenhum produto: {sobras.slice(0, 10).join(", ")}
                  {sobras.length > 10 && "..."}
                </span>
                <button type="button" className="cursor-pointer font-medium underline" onClick={() => setSobras([])}>Entendi</button>
              </div>
            )}

            {marcadas.size > 0 && (
              <EdicaoEmMassa
                selecionadas={marcadas.size}
                opcoes={opcoes}
                aoAplicar={(coluna, valor) => trocarLinhas(linhas.map((l) => (marcadas.has(Number(l.linha)) ? comValor(l, coluna, valor) : l)))}
                aoDuplicar={duplicar}
                aoExcluir={excluir}
              />
            )}

            <GradeDoLote
              linhas={visiveis.slice(atual * LINHAS_POR_PAGINA, (atual + 1) * LINHAS_POR_PAGINA)}
              posicoes={posicoes}
              opcoes={opcoes}
              erros={erros}
              faltam={faltam}
              avisos={avisos}
              fotos={fotos}
              marcadas={marcadas}
              todasMarcadas={visiveis.length > 0 && visiveis.every((l) => marcadas.has(Number(l.linha)))}
              aoMarcar={(numero, marcar) => {
                const novas = new Set(marcadas);
                if (marcar) novas.add(numero);
                else novas.delete(numero);
                setMarcadas(novas);
              }}
              aoMarcarTodas={(marcar) => setMarcadas(new Set(marcar ? visiveis.map((l) => Number(l.linha)) : []))}
              aoAlterar={(numero, coluna, valor) => setLinhas((antes) => antes.map((l) => (Number(l.linha) === numero ? comValor(l, coluna, valor) : l)))}
              aoColar={aoColar}
              aoAdicionarFotos={(linha, arquivos) => void adicionar(linha, arquivos)}
              aoRemoverFoto={remover}
              aoTornarPrincipal={tornarPrincipal}
            />


            <div className="flex flex-wrap items-center justify-between gap-3">
              <Button type="button" variante="fantasma" tamanho="pequeno" className={barra} motivoDesabilitado={linhas.length >= MAXIMO_DE_LINHAS ? `O limite é de ${MAXIMO_DE_LINHAS} produtos por vez.` : undefined} lado="acima" onClick={() => acrescentar([linhaVazia(proximoNumero(linhas))])}>
                <IconeMais />
                Adicionar linha
              </Button>
              {paginas > 1 && (
                <nav aria-label="Páginas" className="flex items-center gap-3 text-sm">
                  <Button type="button" variante="fantasma" tamanho="pequeno" motivoDesabilitado={atual === 0 ? "Esta é a primeira página." : undefined} lado="acima" onClick={() => setPagina(atual - 1)}>
                    Anterior
                  </Button>
                  <span className="tabular-nums">
                    Página {atual + 1} de {paginas}
                  </span>
                  <Button type="button" variante="fantasma" tamanho="pequeno" motivoDesabilitado={atual === paginas - 1 ? "Esta é a última página." : undefined} lado="acima" onClick={() => setPagina(atual + 1)}>
                    Próxima
                  </Button>
                </nav>
              )}
            </div>
          </div>
        </CorpoDoLote>
      )}

      <PainelDasFotos aberto={fotosAbertas} temProdutos={aCriar.length > 0} aoFechar={() => setFotosAbertas(false)} aoEscolher={distribuirFotos} />

      <PainelDaPlanilha
        aberto={planilhaAberta}
        lendo={lendo}
        opcoes={opcoes}
        aoFechar={() => setPlanilhaAberta(false)}
        aoBaixarModelo={baixarModelo}
        aoEscolher={(f) => void lerArquivo(f)}
      />
    </div>
  );
}
