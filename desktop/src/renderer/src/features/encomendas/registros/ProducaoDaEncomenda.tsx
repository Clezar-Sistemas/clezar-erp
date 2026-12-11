import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/campos";
import { Dialogo } from "@/shared/ui/Dialogo";
import type { Encomenda } from "./api";
import { useProducaoDaEncomenda } from "./useProducaoDaEncomenda";
import { faltaFabricar } from "./valores";

interface Props {
  encomenda: Encomenda | null;
  aoFechar: () => void;
  aoRegistrada: (encomenda: Encomenda) => void;
}

/** Os campos só existem enquanto o diálogo está aberto: cada abertura começa do zero. */
export function ProducaoDaEncomenda(props: Props) {
  return props.encomenda ? <FormularioDaProducao {...props} encomenda={props.encomenda} /> : null;
}

/** Registra o que foi fabricado agora, por item (positivo soma; com sinal de menos corrige). A produção não mexe no estoque. */
function FormularioDaProducao({ encomenda, aoFechar, aoRegistrada }: Props & { encomenda: Encomenda }) {
  const itens = encomenda.itens.filter((i) => !i.doEstoque);
  const producao = useProducaoDaEncomenda(encomenda, (atualizada) => {
    aoRegistrada(atualizada);
    aoFechar();
  });

  return (
    <Dialogo aberto aoFechar={aoFechar} titulo={`Produção da ${encomenda.referencia}`} largura="max-w-2xl">
      <form
        className="flex flex-col gap-4"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void producao.registrar();
        }}
      >
        <p className="text-sm text-suave">Digite quanto foi fabricado agora em cada item. O fabricado fica reservado para o cliente e não entra no estoque.</p>
        <div className="max-h-72 overflow-auto rounded-padrao border border-borda">
          <table className="w-full border-collapse text-sm">
            <caption className="sr-only">Itens da encomenda</caption>
            <thead className="sticky top-0 bg-fundo text-left text-xs text-suave">
              <tr>
                <th scope="col" className="px-2 py-1.5 font-normal">Produto</th>
                <th scope="col" className="w-20 px-2 py-1.5 text-right font-normal">Pedido</th>
                <th scope="col" className="w-24 px-2 py-1.5 text-right font-normal">Fabricado</th>
                <th scope="col" className="w-24 px-2 py-1.5 text-right font-normal">Falta</th>
                <th scope="col" className="w-28 px-2 py-1.5 text-right font-normal">Fabricou agora</th>
              </tr>
            </thead>
            <tbody>
              {itens.map((i) => (
                <tr key={i.id} className="border-t border-borda">
                  <td className="px-2 py-1">
                    <span className="font-medium">{i.referencia}</span> · {i.produto} · <span className="font-medium">{i.tamanho}</span>
                    {i.observacao && <span className="block text-xs text-suave">{i.observacao}</span>}
                  </td>
                  <td className="px-2 py-1 text-right tabular-nums">{Number(i.solicitada)}</td>
                  <td className="px-2 py-1 text-right tabular-nums">{Number(i.fabricada)}</td>
                  <td className="px-2 py-1 text-right tabular-nums">{faltaFabricar(i)}</td>
                  <td className="px-1.5 py-1">
                    <Input aria-label={`Fabricou agora de ${i.referencia} ${i.tamanho}`} inputMode="numeric" autoComplete="off" className="text-right tabular-nums" value={producao.valor(i.id)} onFocus={(e) => e.currentTarget.select()} onChange={(e) => producao.mudar(i.id, e.target.value.replace(/[^\d+-]/g, "").slice(0, 6))} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="flex justify-end gap-3">
          <Button type="button" variante="fantasma" onClick={aoFechar}>
            Cancelar
          </Button>
          <Button type="submit" motivoDesabilitado={producao.salvando ? "Registrando..." : producao.motivo}>
            {producao.salvando ? "Registrando..." : "Registrar produção"}
          </Button>
        </div>
      </form>
    </Dialogo>
  );
}
