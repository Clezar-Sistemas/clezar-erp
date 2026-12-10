import { useEffect, useState } from "react";
import { Button } from "@/shared/ui/button";
import { VerHistorico } from "@/app/VerHistorico";
import { Input } from "@/shared/ui/campos";
import { Campo } from "@/shared/ui/Campo";
import { Dialogo } from "@/shared/ui/Dialogo";
import { Carregando } from "@/shared/ui/Estados";
import { Selo, type TomDoSelo } from "@/shared/ui/selo";
import { useNotificar } from "@/shared/ui/Toasts";
import { formatarCentavos } from "@/shared/inputs/dinheiro";
import { formatarData } from "@/shared/lib/formatos";
import { AcertarFicha } from "./AcertarFicha";
import { NovaFicha } from "./NovaFicha";
import { cancelarFicha, obterFicha, type Ficha, type StatusDaFicha } from "./api";
import { rotuloDoStatus } from "./valores";
import { romaneioDaFicha } from "./romaneio";
import { useImprimirDocumento } from "@/shared/impressao/documento";

const emReais = (valor: number | string) => formatarCentavos(Math.round(Number(valor) * 100));

const TOM_DO_STATUS: Record<StatusDaFicha, TomDoSelo> = { Aberta: "neutro", Parcial: "alerta", Finalizada: "sucesso", Cancelada: "neutro" };

interface Props {
  /** A ficha a mostrar; nulo mantém o diálogo fechado. */
  fichaId: string | null;
  aoFechar: () => void;
  /** Depois de acertar ou cancelar: a lista se atualiza. */
  aoMudar: () => void;
  /** Já abre fazendo isto (veio do menu da lista). */
  acaoInicial?: "acertar" | "cancelar" | "editar";
}

/** A ficha por inteiro (itens e acertos), o acerto e o cancelamento (que pede o motivo). */
export function DetalheDaFicha({ fichaId, aoFechar, aoMudar, acaoInicial }: Props) {
  return (
    <Dialogo aberto={fichaId !== null} aoFechar={aoFechar} titulo="Ficha" largura="max-w-3xl">
      {fichaId && <ConteudoDaFicha key={fichaId} fichaId={fichaId} aoFechar={aoFechar} aoMudar={aoMudar} acaoInicial={acaoInicial} />}
    </Dialogo>
  );
}

function ConteudoDaFicha({ fichaId, aoFechar, aoMudar, acaoInicial }: { fichaId: string; aoFechar: () => void; aoMudar: () => void; acaoInicial?: "acertar" | "cancelar" | "editar" }) {
  const notificar = useNotificar();
  const imprimir = useImprimirDocumento();
  const [ficha, setFicha] = useState<Ficha | null>(null);
  const [acertando, setAcertando] = useState(acaoInicial === "acertar");
  const [cancelando, setCancelando] = useState(acaoInicial === "cancelar");
  const [editando, setEditando] = useState(acaoInicial === "editar");
  const [motivo, setMotivo] = useState("");
  const [enviando, setEnviando] = useState(false);

  useEffect(() => {
    let atual = true;
    void obterFicha(fichaId).then(({ registro }) => {
      if (!atual) return;
      if (registro) setFicha(registro);
      else {
        notificar({ tipo: "erro", texto: "Não foi possível abrir a ficha." });
        aoFechar();
      }
    });
    return () => {
      atual = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fichaId]);

  async function cancelar() {
    if (!ficha || enviando) return;
    setEnviando(true);
    try {
      const resultado = await cancelarFicha(ficha.id, motivo.trim());
      if (resultado.ok) {
        notificar({ tipo: "sucesso", texto: `${resultado.registro.referencia} cancelada: as peças voltaram ao estoque.` });
        aoMudar();
        setFicha(resultado.registro);
        setCancelando(false);
        return;
      }
      const primeiroCampo = Object.values(resultado.campos ?? {})[0];
      notificar({ tipo: "erro", texto: primeiroCampo ?? resultado.erro ?? "Não foi possível cancelar a ficha." });
    } finally {
      setEnviando(false);
    }
  }

  if (!ficha) return <Carregando rotulo="Carregando a ficha" linhas={5} />;

  const motivoParaNaoEditar = ficha.status === "Aberta" && ficha.acertos.length === 0 ? undefined : "Só se edita a ficha aberta, sem acerto.";
  const aceitaAcerto = ficha.status === "Aberta" || ficha.status === "Parcial";
  return (
    <div className="flex flex-col gap-4">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-semibold">
            {ficha.referencia} · {ficha.revendedor}
          </h2>
          <p className="text-sm text-suave">
            Enviada em {formatarData(ficha.dataDeEnvio)}
            {ficha.prazoDeAcerto ? ` · acerto até ${formatarData(ficha.prazoDeAcerto)}` : ""}
            {Number(ficha.comissaoPercentual) > 0 && ` · comissão de ${String(Number(ficha.comissaoPercentual)).replace(".", ",")}%`}
          </p>
        </div>
        <span className="flex items-center gap-2">
          {ficha.atrasada && <Selo tom="perigo">Atrasada</Selo>}
          <Selo tom={TOM_DO_STATUS[ficha.status]}>{rotuloDoStatus(ficha.status)}</Selo>
        </span>
      </header>

      {ficha.status === "Cancelada" && (
        <p className="rounded-padrao bg-fundo-suave px-3 py-2 text-sm">
          Cancelada{ficha.canceladaEm ? ` em ${formatarData(ficha.canceladaEm)}` : ""}: {ficha.motivoDoCancelamento}
        </p>
      )}

      <div className="max-h-60 overflow-auto rounded-padrao border border-borda">
        <table className="w-full border-collapse text-sm">
          <caption className="sr-only">Itens da ficha</caption>
          <thead className="sticky top-0 bg-fundo text-left text-xs text-suave">
            <tr>
              <th scope="col" className="px-3 py-1.5 font-normal">Produto</th>
              <th scope="col" className="px-3 py-1.5 text-right font-normal">Enviou</th>
              <th scope="col" className="px-3 py-1.5 text-right font-normal">Vendeu</th>
              <th scope="col" className="px-3 py-1.5 text-right font-normal">Devolveu</th>
              <th scope="col" className="px-3 py-1.5 text-right font-normal">Passou</th>
              <th scope="col" className="px-3 py-1.5 text-right font-normal">Com ele</th>
              <th scope="col" className="px-3 py-1.5 text-right font-normal">Atacado</th>
            </tr>
          </thead>
          <tbody>
            {ficha.itens.map((i) => (
              <tr key={i.id} className="border-t border-borda">
                <td className="px-3 py-1.5">
                  {i.referencia} · {i.produto} · {i.tamanho}
                </td>
                <td className="px-3 py-1.5 text-right tabular-nums">{Number(i.enviada)}</td>
                <td className="px-3 py-1.5 text-right tabular-nums">{Number(i.vendida)}</td>
                <td className="px-3 py-1.5 text-right tabular-nums">{Number(i.devolvida)}</td>
                <td className="px-3 py-1.5 text-right tabular-nums">{Number(i.transferida)}</td>
                <td className="px-3 py-1.5 text-right font-medium tabular-nums">{ficha.status === "Cancelada" ? 0 : Number(i.saldo)}</td>
                <td className="px-3 py-1.5 text-right tabular-nums">{emReais(i.precoUnitario)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <p className="text-sm">
        Com o revendedor: <span className="font-semibold tabular-nums">{Number(ficha.emPoder)} {Number(ficha.emPoder) === 1 ? "peça" : "peças"}</span>
        <span className="text-suave"> · {emReais(ficha.valorEmPoder)} no atacado</span>
      </p>

      {ficha.acertos.length > 0 && (
        <section aria-label="Acertos" className="flex flex-col gap-1">
          <h3 className="text-sm font-medium">Acertos</h3>
          <ul className="flex flex-col divide-y divide-borda rounded-padrao border border-borda text-sm">
            {ficha.acertos.map((a) => (
              <li key={a.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-1.5">
                <span>
                  {formatarData(a.data)} · vendeu {Number(a.vendidas)}, devolveu {Number(a.devolvidas)}
                  {Number(a.mantidas) > 0 ? `, passou ${Number(a.mantidas)}` : ""}
                </span>
                <span className="flex items-center gap-2 text-suave">
                  {a.vendaReferencia && (
                    <span>
                      {a.vendaReferencia}
                      {a.vendaCancelada ? " (cancelada)" : ""}
                    </span>
                  )}
                  {a.novaFichaReferencia && <span>→ {a.novaFichaReferencia}</span>}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {ficha.observacao && <p className="text-sm text-suave">{ficha.observacao}</p>}

      {cancelando ? (
        <form
          className="flex flex-col gap-3 rounded-padrao border border-perigo px-3 py-3"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            void cancelar();
          }}
        >
          <p className="text-sm">Todas as peças voltam ao estoque. Só se cancela a ficha que ainda não teve acerto.</p>
          <Campo rotulo="Motivo do cancelamento">{(id) => <Input id={id} data-foco-inicial maxLength={300} value={motivo} onChange={(e) => setMotivo(e.target.value)} />}</Campo>
          <div className="flex justify-end gap-3">
            <Button type="button" variante="fantasma" onClick={() => setCancelando(false)}>
              Voltar
            </Button>
            <Button type="submit" variante="perigo" motivoDesabilitado={enviando ? "Cancelando..." : motivo.trim().length < 3 ? "Explique o motivo do cancelamento." : undefined}>
              {enviando ? "Cancelando..." : "Cancelar ficha"}
            </Button>
          </div>
        </form>
      ) : (
        <div className="flex flex-wrap justify-end gap-3">
          <VerHistorico entidade="Ficha" id={ficha.id} />
          <Button type="button" variante="contorno" onClick={() => void imprimir(romaneioDaFicha(ficha))}>
            Romaneio em PDF
          </Button>
          <Button type="button" variante="contorno" motivoDesabilitado={motivoParaNaoEditar} onClick={() => setEditando(true)}>
            Editar
          </Button>
          {ficha.status === "Aberta" && (
            <Button type="button" variante="contorno" onClick={() => setCancelando(true)}>
              Cancelar ficha
            </Button>
          )}
          {aceitaAcerto && (
            <Button type="button" onClick={() => setAcertando(true)}>
              Acertar
            </Button>
          )}
          <Button type="button" variante="fantasma" onClick={aoFechar}>
            Fechar
          </Button>
        </div>
      )}

      <Dialogo aberto={editando && !motivoParaNaoEditar} aoFechar={() => setEditando(false)} titulo={`Editar ${ficha.referencia}`} largura="max-w-6xl">
        {editando && !motivoParaNaoEditar && (
          <div className="h-[75vh] overflow-auto">
            <NovaFicha
              editando={ficha}
              aoCancelar={() => setEditando(false)}
              aoRegistrada={(atualizada) => {
                setFicha(atualizada);
                setEditando(false);
                aoMudar();
              }}
            />
          </div>
        )}
      </Dialogo>

      <AcertarFicha
        ficha={acertando ? ficha : null}
        aoFechar={() => setAcertando(false)}
        aoAcertada={() => {
          aoMudar();
          void obterFicha(ficha.id).then(({ registro }) => registro && setFicha(registro));
        }}
      />
    </div>
  );
}
