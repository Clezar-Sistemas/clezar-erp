import { useEffect, useState } from "react";
import { Button } from "@/shared/ui/button";
import { VerHistorico } from "@/app/VerHistorico";
import { Input } from "@/shared/ui/campos";
import { Campo } from "@/shared/ui/Campo";
import { Dialogo } from "@/shared/ui/Dialogo";
import { CarregandoConsulta, TelaDeConsulta } from "@/shared/pdv/TelaDeConsulta";
import { IconeNota, IconeUsuario } from "@/shared/ui/icones";
import { Selo, type TomDoSelo } from "@/shared/ui/selo";
import { useNotificar } from "@/shared/ui/Toasts";
import { BlocoLateral, LinhaDoResumo } from "@/shared/pdv/TelaDeLancamento";
import { ItemDaConsulta, ValorDoItem } from "@/shared/pdv/ItemDaConsulta";
import { emReais } from "@/shared/relatorios/quadro";
import { formatarData } from "@/shared/lib/formatos";
import { AcertarFicha } from "./AcertarFicha";
import { NovaFicha } from "./NovaFicha";
import { cancelarFicha, obterFicha, type Ficha, type StatusDaFicha } from "./api";
import { rotuloDoStatus } from "./valores";
import { romaneioDaFicha } from "./romaneio";
import { useImprimirDocumento } from "@/shared/impressao/documento";
import { useFecharComDescarte } from "@/shared/ui/useFecharComDescarte";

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
  const [alterado, setAlterado] = useState(false);
  const fechar = useFecharComDescarte(alterado, aoFechar);
  return (
    <Dialogo aberto={fichaId !== null} aoFechar={fechar} titulo="Ficha" telaCheia semCabecalho>
      {fichaId && <ConteudoDaFicha key={fichaId} fichaId={fichaId} aoFechar={fechar} aoMudar={aoMudar} acaoInicial={acaoInicial} alterado={alterado} aoMudarAlterado={setAlterado} />}
    </Dialogo>
  );
}

function ConteudoDaFicha({ fichaId, aoFechar, aoMudar, acaoInicial, alterado, aoMudarAlterado }: { fichaId: string; aoFechar: () => void; aoMudar: () => void; acaoInicial?: "acertar" | "cancelar" | "editar"; alterado: boolean; aoMudarAlterado: (alterado: boolean) => void }) {
  const notificar = useNotificar();
  const imprimir = useImprimirDocumento();
  const [ficha, setFicha] = useState<Ficha | null>(null);
  const [acertando, setAcertando] = useState(acaoInicial === "acertar");
  const [cancelando, setCancelando] = useState(acaoInicial === "cancelar");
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

  if (!ficha) return <CarregandoConsulta rotulo="Carregando a ficha" aoVoltar={aoFechar} />;

  // Abrir é editar: só a ficha que já não muda (com acerto, finalizada ou cancelada) abre como consulta.
  const editavel = ficha.status === "Aberta" && ficha.acertos.length === 0;
  const salveAntes = alterado ? "Salve as alterações antes." : undefined;
  const aceitaAcerto = ficha.status === "Aberta" || ficha.status === "Parcial";
  const selos = (
    <>
      {ficha.atrasada && <Selo tom="perigo">Atrasada</Selo>}
      <Selo tom={TOM_DO_STATUS[ficha.status]}>{rotuloDoStatus(ficha.status)}</Selo>
    </>
  );
  const lateral = (
    <>
      <BlocoLateral fixo titulo="Ficha" icone={<IconeUsuario />}>
        <dl className="flex flex-col gap-1.5">
          <LinhaDoResumo rotulo="Revendedor" valor={ficha.revendedor} />
          <LinhaDoResumo rotulo="Enviada em" valor={formatarData(ficha.dataDeEnvio)} />
          {ficha.prazoDeAcerto && <LinhaDoResumo rotulo="Acerto até" valor={formatarData(ficha.prazoDeAcerto)} />}
          {Number(ficha.comissaoPercentual) > 0 && <LinhaDoResumo rotulo="Comissão" valor={`${String(Number(ficha.comissaoPercentual)).replace(".", ",")}%`} />}
        </dl>
        {ficha.observacao && <p className="mt-2 text-sm text-suave">{ficha.observacao}</p>}
      </BlocoLateral>
      <BlocoLateral titulo="Resumo" icone={<IconeNota />}>
        <dl className="flex flex-col gap-1.5">
          <LinhaDoResumo rotulo="Com o revendedor" valor={`${Number(ficha.emPoder)} ${Number(ficha.emPoder) === 1 ? "peça" : "peças"}`} />
          <LinhaDoResumo rotulo="Valor no atacado" valor={emReais(ficha.valorEmPoder)} forte />
        </dl>
      </BlocoLateral>
    </>
  );

  const formularioDeCancelamento = (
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
            <Button type="submit" variante="perigo" ocupado={enviando} motivoDesabilitado={motivo.trim().length < 3 ? "Explique o motivo do cancelamento." : undefined}>
              {enviando ? "Cancelando..." : "Cancelar ficha"}
            </Button>
          </div>
        </form>
  );

  const operacoes = (
    <>
      <VerHistorico entidade="Ficha" id={ficha.id} />
      {ficha.status === "Aberta" && (
        <Button type="button" variante="contorno" motivoDesabilitado={salveAntes} onClick={() => setCancelando(true)}>
          Cancelar ficha
        </Button>
      )}
      {aceitaAcerto && (
        <Button type="button" variante={editavel ? "contorno" : "primaria"} motivoDesabilitado={salveAntes} onClick={() => setAcertando(true)}>
          Acertar
        </Button>
      )}
    </>
  );

  const acerto = (
    <AcertarFicha
      ficha={acertando ? ficha : null}
      aoFechar={() => setAcertando(false)}
      aoAcertada={() => {
        aoMudar();
        void obterFicha(ficha.id).then(({ registro }) => registro && setFicha(registro));
      }}
    />
  );

  if (editavel) {
    return (
      <>
        <div className="h-full overflow-auto">
          <NovaFicha
            key={ficha.versao}
            editando={ficha}
            aoRegistrada={(atualizada) => {
              setFicha(atualizada);
              aoMudar();
            }}
            registro={{
              titulo: `${ficha.referencia} · ${ficha.revendedor}`,
              selos: selos,
              operacoes,
              aoVoltar: aoFechar,
              imprimir: () => void imprimir(romaneioDaFicha(ficha)),
              aoMudarAlterado,
            }}
          />
        </div>
        <Dialogo aberto={cancelando} aoFechar={() => setCancelando(false)} titulo={`Cancelar ${ficha.referencia}`}>
          {formularioDeCancelamento}
        </Dialogo>
        {acerto}
      </>
    );
  }

  return (
    <>
      <TelaDeConsulta
        titulo={`${ficha.referencia} · ${ficha.revendedor}`}
        subtitulo={<>
          Enviada em {formatarData(ficha.dataDeEnvio)}
            {ficha.prazoDeAcerto ? ` · acerto até ${formatarData(ficha.prazoDeAcerto)}` : ""}
            {Number(ficha.comissaoPercentual) > 0 && ` · comissão de ${String(Number(ficha.comissaoPercentual)).replace(".", ",")}%`}
        </>}
        selos={selos}
        aoVoltar={aoFechar}
        imprimir={{ aoClicar: () => void imprimir(romaneioDaFicha(ficha)) }}
        lateral={lateral}
        rodape={cancelando ? formularioDeCancelamento : <div className="flex flex-wrap justify-end gap-3">{operacoes}</div>}
      >
      {ficha.status === "Cancelada" && (
        <p className="rounded-padrao bg-fundo-suave px-3 py-2 text-sm">
          Cancelada{ficha.canceladaEm ? ` em ${formatarData(ficha.canceladaEm)}` : ""}: {ficha.motivoDoCancelamento}
        </p>
      )}

      <ul aria-label="Peças da ficha" className="flex flex-col gap-2">
        {ficha.itens.map((i) => (
          <ItemDaConsulta key={i.id} imagemUrl={i.imagemUrl} produtoId={i.produtoId} nome={i.produto} referencia={i.referencia} tamanho={i.tamanho}>
            <ValorDoItem rotulo="Enviou">{Number(i.enviada)}</ValorDoItem>
            <ValorDoItem rotulo="Vendeu">{Number(i.vendida)}</ValorDoItem>
            <ValorDoItem rotulo="Devolveu">{Number(i.devolvida)}</ValorDoItem>
            <ValorDoItem rotulo="Passou">{Number(i.transferida)}</ValorDoItem>
            <ValorDoItem rotulo="Com ele">{ficha.status === "Cancelada" ? 0 : Number(i.saldo)}</ValorDoItem>
            <ValorDoItem rotulo="Atacado">{emReais(i.precoUnitario)}</ValorDoItem>
          </ItemDaConsulta>
        ))}
      </ul>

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
      </TelaDeConsulta>

      {acerto}
    </>
  );
}
