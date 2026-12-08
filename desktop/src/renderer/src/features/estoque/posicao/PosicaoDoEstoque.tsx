import { useEffect, useState } from "react";
import { Carregando } from "@/shared/ui/Estados";
import { Input } from "@/shared/ui/campos";
import { Campo } from "@/shared/ui/Campo";
import { VoltarDoDesvio } from "@/shared/ui/VoltarDoDesvio";
import { DicaDeAjuda } from "@/shared/ui/DicaDeAjuda";
import { useNotificar } from "@/shared/ui/Toasts";
import { diaPorExtenso, emReais, Indicadores, Quadro } from "@/shared/relatorios/quadro";
import { carregarPosicaoDoEstoque, type PosicaoDoEstoque as Posicao } from "./api";

/** Quanto vale o estoque e o que está parado: do produto há mais tempo sem vender para o mais recente. */
export function PosicaoDoEstoque() {
  const notificar = useNotificar();
  const [dados, setDados] = useState<Posicao | null>(null);
  const [parados, setParados] = useState("");

  useEffect(() => {
    void carregarPosicaoDoEstoque().then((posicao) => {
      if (posicao) setDados(posicao);
      else notificar({ tipo: "erro", texto: "Não foi possível carregar a posição do estoque." });
    });
  }, [notificar]);

  const linhas = dados?.produtos.filter((p) => Number(p.diasSemVender) >= Number(parados || 0)) ?? [];

  return (
    <div className="flex flex-col gap-5 p-6">
      <header className="flex items-center gap-2">
        <VoltarDoDesvio />
        <h1 className="text-lg font-semibold">Posição do estoque</h1>
        <DicaDeAjuda texto="Só produtos com peça em estoque. Os dias contam da última venda; quem nunca vendeu conta desde o cadastro." />
      </header>

      {!dados ? (
        <Carregando rotulo="Carregando o estoque" linhas={4} />
      ) : (
        <>
          <Indicadores
            itens={[
              ["Peças em estoque", Number(dados.pecas)],
              [Number(dados.produtosSemCusto) > 0 ? `Ao custo (${Number(dados.produtosSemCusto)} sem custo fora)` : "Ao custo", emReais(dados.valorAoCusto)],
              ["No preço de varejo", emReais(dados.valorNoVarejo)],
            ]}
          />
          <Campo rotulo="Sem vender há pelo menos (dias)">
            {(id) => <Input id={id} type="number" min={0} className="w-44" value={parados} onChange={(e) => setParados(e.target.value)} />}
          </Campo>
          <Quadro
            nome="Posição do estoque"
            vazio="Nenhum produto neste recorte."
            linhas={linhas}
            chave={(p) => p.produtoId}
            colunas={[
              { titulo: "Produto", valor: (p) => `${p.referencia} · ${p.produto}` },
              { titulo: "Peças", numero: true, valor: (p) => Number(p.pecas) },
              { titulo: "Ao custo", numero: true, valor: (p) => (p.valorAoCusto === null ? "sem custo" : emReais(p.valorAoCusto)) },
              { titulo: "No varejo", numero: true, valor: (p) => emReais(p.valorNoVarejo) },
              { titulo: "Última venda", valor: (p) => (p.ultimaVenda ? diaPorExtenso(p.ultimaVenda) : "nunca") },
              { titulo: "Dias parado", numero: true, valor: (p) => Number(p.diasSemVender) },
            ]}
          />
        </>
      )}
    </div>
  );
}
