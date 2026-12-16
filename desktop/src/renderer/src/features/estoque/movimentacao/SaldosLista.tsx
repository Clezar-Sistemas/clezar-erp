import { useMemo, useState } from "react";
import { TelaDeListagem } from "@/app/TelaDeListagem";
import type { AcaoDaGrid } from "@/shared/grid/DataGrid";
import type { ColunaGrid, OpcaoDeFiltro } from "@/shared/grid/logica";
import { carregarGrades } from "@/features/estoque/grades/api";
import { CADASTRO_DE_GRADES } from "@/features/estoque/grades/cadastro";
import { useOpcoesDeCategoria } from "@/features/estoque/categorias/useOpcoesDeCategoria";
import { useOpcoesDoCadastro } from "@/shared/form/useOpcoesDoCadastro";
import { IconeEnviar, IconeMais, IconeSeta } from "@/shared/ui/icones";
import { EnviarPorWhatsapp, type ItemParaWhatsapp } from "@/app/EnviarPorWhatsapp";
import { cn } from "@/shared/lib/utils";
import { carregarSaldos, type SaldoResumo } from "./api";
import { FotoDoProduto } from "@/features/estoque/produtos/FotoDoProduto";
import { MovimentarEstoque } from "./MovimentarEstoque";

/**
 * Referência e produto não têm filtro (a busca da barra já os acha). Categoria e grade filtram a lista; grade e tamanho se combinam: o tamanho fica
 * desabilitado até a grade ser escolhida e traz os tamanhos dela ("o que tenho de pijama tamanho 4?").
 */
function colunasDoSaldo(grades: OpcaoDeFiltro[], categorias: OpcaoDeFiltro[], tamanhosDaGrade: (gradeId: string) => string[]): ColunaGrid<SaldoResumo>[] {
  return [
    // A foto tem a coluna dela (como em Produtos); a seta que abre os tamanhos fica com a referência.
    { id: "imagem", titulo: "Foto", celula: (s) => <FotoDoProduto produtoId={s.produtoId} url={s.imagemUrl} referencia={s.referencia} />, larguraPadrao: 70 },
    {
      id: "referencia",
      titulo: "Referência",
      celula: (s, ramo) => (
        <span className="inline-flex items-center gap-2">
          {/* A seta abre e fecha os tamanhos da linha. */}
          <button
            type="button"
            aria-expanded={ramo ? !ramo.recolhida : undefined}
            aria-label={`${ramo?.recolhida ? "Mostrar" : "Esconder"} os tamanhos de ${s.referencia}`}
            className="inline-flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-full text-suave hover:bg-realce hover:text-texto"
            onClick={(e) => {
              e.stopPropagation();
              ramo?.alternar();
            }}
          >
            <IconeSeta className={cn("transition-transform", ramo?.recolhida && "-rotate-90")} />
          </button>
          <span>{s.referencia}</span>
        </span>
      ),
      larguraPadrao: 160,
      ordenavel: true,
    },
    { id: "produto", titulo: "Produto", celula: (s) => s.produto, larguraPadrao: 260, ordenavel: true },
    { id: "marca", titulo: "Marca", celula: (s) => s.marca, larguraPadrao: 160, ordenavel: true },
    // O filtro vale também para as categorias de baixo da escolhida (o servidor inclui).
    { id: "categoriaId", titulo: "Categoria", celula: (s) => s.categoria ?? "", larguraPadrao: 200, filtro: { tipo: "selecao", opcoes: categorias } },
    { id: "grade", titulo: "Grade", celula: (s) => s.grade, larguraPadrao: 140, filtro: { tipo: "selecao", opcoes: grades } },
    {
      id: "tamanho",
      titulo: "Tamanhos",
      celula: (s) => s.tamanhos.map((t) => t.tamanho).join(" "),
      larguraPadrao: 160,
      visivelPadrao: false,
      filtro: { tipo: "selecao", dependeDe: "grade", opcoes: (filtros) => tamanhosDaGrade(filtros.grade ?? "").map((t) => ({ valor: t, rotulo: t })) },
    },
    { id: "quantidade", titulo: "Saldo", celula: (s) => s.total, larguraPadrao: 100, ordenavel: true, alinharDireita: true },
    { id: "separado", titulo: "Separado", celula: (s) => separadas(s) || "—", larguraPadrao: 100, alinharDireita: true },
    { id: "disponivel", titulo: "Disponível", celula: (s) => Number(s.total) - separadas(s), larguraPadrao: 100, alinharDireita: true },
  ];
}

/** As peças do produto separadas em encomendas. */
const separadas = (s: SaldoResumo) => s.tamanhos.reduce((soma, t) => soma + Number(t.reservado), 0);

/** Os tamanhos do produto e quanto há de cada um, na ordem da grade (o que aparece ao abrir a linha). */
function Tamanhos({ saldo }: { saldo: SaldoResumo }) {
  return (
    // Um cartão por tamanho: a quantidade é o número grande, em preto; o tamanho é a etiqueta marrom no topo. Zerado: tracejado e apagado.
    <ul aria-label={`Saldo por tamanho de ${saldo.referencia}`} className="ml-8 flex flex-wrap gap-2">
      {saldo.tamanhos.map((t) => {
        const zerado = Number(t.quantidade) === 0;
        const separado = Number(t.reservado);
        return (
          <li
            key={t.skuId}
            title={separado > 0 ? `${t.tamanho}: ${separado} em encomendas, ${Number(t.quantidade) - separado} disponíveis` : zerado ? `Sem estoque no ${t.tamanho}` : undefined}
            className={cn(
              "flex min-w-12 flex-col items-center gap-0.5 rounded-lg border px-1.5 pb-1.5 pt-1.5",
              zerado ? "border-dashed border-borda-forte/60 bg-transparent" : "border-borda bg-cartao shadow-sm",
            )}
          >
            <span className={cn("rounded px-1.5 py-0.5 text-[10px] font-bold uppercase leading-none tracking-wide", zerado ? "bg-fundo-suave text-suave" : "bg-tamanho text-tamanho-texto")}>
              {t.tamanho}
            </span>
            <span className={cn("text-base font-semibold leading-none tabular-nums", zerado ? "text-suave" : "text-texto")}>{t.quantidade}</span>
            {separado > 0 && <span className="text-[10px] leading-none text-alerta tabular-nums">{separado} sep.</span>}
          </li>
        );
      })}
    </ul>
  );
}

/** A linha do produto na mensagem: referência, nome e os tamanhos com peça disponível (ex.: "• A-1 · Pijama longo · tamanhos: P, M"). */
function itemParaWhatsapp(s: SaldoResumo): ItemParaWhatsapp {
  const comSaldo = s.tamanhos.filter((t) => Number(t.quantidade) > Number(t.reservado)).map((t) => t.tamanho);
  return {
    id: s.produtoId,
    nome: `${s.referencia} ${s.produto}`,
    fotoUrl: s.imagemUrl,
    linha: `• ${s.referencia} · ${s.produto} · ${comSaldo.length > 0 ? `tamanhos: ${comSaldo.join(", ")}` : "sem estoque"}`,
  };
}

/** Saldo de estoque por produto, com a foto; a seta abre o saldo de cada tamanho. Consulta: quem lança é "Movimentar estoque", aqui pela linha. */
export function SaldosLista() {
  const [produtoId, setProdutoId] = useState<string | null>(null);
  // Os produtos marcados para enviar por WhatsApp e a função que desmarca tudo depois do envio.
  const [paraEnviar, setParaEnviar] = useState<{ itens: ItemParaWhatsapp[]; limpar: () => void } | null>(null);
  const [recarregar, setRecarregar] = useState<(() => void) | null>(null);
  // As grades ativas: alimentam o filtro de grade e, escolhida uma, o de tamanho.
  const grades = useOpcoesDoCadastro(carregarGrades, "", null, CADASTRO_DE_GRADES.raiz, "as grades");
  const categorias = useOpcoesDeCategoria();
  const colunas = useMemo(() => colunasDoSaldo(grades.opcoes, categorias, (id) => grades.registros?.find((g) => g.id === id)?.tamanhos ?? []), [grades.opcoes, categorias, grades.registros]);

  function acaoDeMovimentar(produtoId: string, referencia: string, recarga: () => void): AcaoDaGrid {
    return {
      id: "movimentar",
      rotulo: `Movimentar estoque de ${referencia}`,
      rotuloDoMenu: "Movimentar estoque",
      icone: <IconeMais />,
      tom: "info",
      aoClicar: () => {
        setRecarregar(() => recarga);
        setProdutoId(produtoId);
      },
    };
  }

  return (
    <>
      <TelaDeListagem
        nome="Inventário"
        // A chave antiga, para as visões já salvas neste computador continuarem valendo.
        chave="saldo-de-estoque"
        colunas={colunas}
        carregar={carregarSaldos}
        idDaLinha={(s) => s.produtoId}
        detalhe={(s) => <Tamanhos saldo={s} />}
        acoes={(s, recarga) => [acaoDeMovimentar(s.produtoId, s.referencia, recarga)]}
        selecao={{
          rotulo: (s) => `Marcar ${s.referencia}`,
          acoes: [
            {
              id: "whatsapp",
              rotulo: "Enviar no WhatsApp",
              icone: <IconeEnviar width={16} height={16} />,
              aoClicar: (linhas, limpar) => setParaEnviar({ itens: linhas.map(itemParaWhatsapp), limpar }),
            },
          ],
        }}
        mensagemVazia="Nenhum produto cadastrado ainda."
      />
      <EnviarPorWhatsapp aberto={paraEnviar !== null} itens={paraEnviar?.itens ?? []} aoFechar={() => setParaEnviar(null)} aoEnviado={() => paraEnviar?.limpar()} />
      <MovimentarEstoque produtoId={produtoId} aoFechar={() => setProdutoId(null)} aoMovimentar={() => recarregar?.()} />
    </>
  );
}
