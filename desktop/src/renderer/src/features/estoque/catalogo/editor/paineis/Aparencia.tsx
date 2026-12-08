import { Button } from "@/shared/ui/button";
import { CORES_DOS_TAMANHOS } from "../../Desenho";
import type { AparenciaDosSelos, AparenciaDosTamanhos, Elemento } from "../../modelo";
import { CAMPO, Cor, Linha, Marca, Numero, Secao } from "./campos";

/** A aparência do que o sistema desenha sozinho: o quadro de tamanhos e os selos. */

export function DoQuadro({ quadro = {}, aoMudar }: { quadro?: AparenciaDosTamanhos; aoMudar: (quadro: AparenciaDosTamanhos) => void }) {
  const mudar = (mudanca: AparenciaDosTamanhos) => aoMudar({ ...quadro, ...mudanca });
  const cores = quadro.cores?.length ? quadro.cores : CORES_DOS_TAMANHOS;

  return (
    <Secao titulo="Caixas dos tamanhos">
      {cores.map((cor, i) => (
        <Cor key={i} rotulo={`Cor ${i + 1}`} semVazio valor={cor} aoMudar={(nova) => mudar({ cores: cores.map((c, j) => (j === i ? nova : c)) })} />
      ))}
      <div className="flex flex-wrap gap-1">
        {cores.length < 8 && (
          <Button variante="contorno" tamanho="pequeno" onClick={() => mudar({ cores: [...cores, cores[0]!] })}>
            Mais uma cor
          </Button>
        )}
        {cores.length > 1 && (
          <Button variante="fantasma" tamanho="pequeno" onClick={() => mudar({ cores: cores.slice(0, -1) })}>
            Tirar a última
          </Button>
        )}
      </div>
      <div className="grid grid-cols-2 gap-2">
        <Numero rotulo="Largura da caixa (mm)" curto="↔" valor={quadro.largura ?? 30} minimo={8} maximo={200} aoMudar={(largura) => mudar({ largura })} />
        <Numero rotulo="Cantos da caixa" curto="Cantos" valor={quadro.raio ?? 3} minimo={0} maximo={100} passo={0.5} aoMudar={(raio) => mudar({ raio })} />
      </div>
      <Marca rotulo="Só o contorno" marcado={Boolean(quadro.contorno)} aoMudar={(contorno) => mudar({ contorno })} />
      <Linha rotulo="Palavra embaixo">{(id) => <input id={id} className={CAMPO} value={quadro.legenda ?? "tamanho"} maxLength={30} onChange={(e) => mudar({ legenda: e.target.value })} />}</Linha>
    </Secao>
  );
}

export function DoSelo({ elemento, aoMudar }: { elemento: Elemento; aoMudar: (mudanca: Partial<Elemento>) => void }) {
  const selo = elemento.selo ?? {};
  const mudar = (mudanca: AparenciaDosSelos) => aoMudar({ selo: { ...selo, ...mudanca } });

  return (
    <Secao titulo="Selos">
      <Linha rotulo="Mostrar">
        {(id) => (
          <select id={id} className={CAMPO} value={selo.mostrar ?? ""} onChange={(e) => mudar({ mostrar: (e.target.value || undefined) as AparenciaDosSelos["mostrar"] })}>
            <option value="">Imagem e nome</option>
            <option value="nome">Só o nome</option>
            <option value="imagem">Só a imagem</option>
          </select>
        )}
      </Linha>
      <Marca rotulo="Um ao lado do outro" marcado={Boolean(selo.deitado)} aoMudar={(deitado) => mudar({ deitado })} />
      <Cor rotulo="Fundo do selo" valor={elemento.fundo ?? "#ffffff"} aoMudar={(fundo) => aoMudar({ fundo })} />
      <Cor rotulo="Borda do selo" valor={elemento.borda ?? elemento.cor} aoMudar={(borda) => aoMudar({ borda })} />
      <Numero rotulo="Cantos do selo" curto="Cantos" valor={elemento.raio ?? 20} minimo={0} maximo={100} passo={0.5} aoMudar={(raio) => aoMudar({ raio })} />
    </Secao>
  );
}
