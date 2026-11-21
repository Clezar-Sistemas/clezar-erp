import { useState } from "react";
import { useController, type UseFormReturn } from "react-hook-form";
import { Button } from "@/shared/ui/button";
import { Combobox } from "@/shared/ui/combobox";
import { Input, Label } from "@/shared/ui/campos";
import { useSomenteLeitura } from "@/shared/form/contexto";
import { decimalComDuasCasas } from "@/shared/lib/numeros";
import { LogoDaBandeira } from "@/shared/ui/LogoDeMarca";
import { BANDEIRAS, chaveDaCelula, copiarColuna, linhasPara, preencherColuna, temTaxaEmBandeiraSecundaria, type Bandeira, type Celulas, type LinhaDaTabela } from "./taxas";
import type { ValoresDeMeio } from "./valores";

/** As bandeiras dos atalhos de copiar e preencher: "Qualquer bandeira" não é uma bandeira, só a coluna da taxa de reserva, e fica de fora. */
const OPCOES_DE_BANDEIRA = BANDEIRAS.filter((b) => b.id !== "Qualquer").map((b) => ({
  valor: b.id,
  rotulo: b.rotulo,
  conteudo: (
    <span className="flex items-center gap-2">
      <LogoDaBandeira bandeira={b.id} />
      {b.rotulo}
    </span>
  ),
}));

function Celula({ form, linha, bandeira }: { form: UseFormReturn<ValoresDeMeio>; linha: LinhaDaTabela; bandeira: (typeof BANDEIRAS)[number] }) {
  const somenteLeitura = useSomenteLeitura();
  const { field, fieldState } = useController({ control: form.control, name: `taxas.${chaveDaCelula(linha.id, bandeira.id)}` });
  const texto = field.value ?? "";
  return (
    <span className="relative inline-block">
      <Input
        {...field}
        value={texto}
        onChange={(e) => field.onChange(decimalComDuasCasas(e.target.value))}
        aria-label={`${linha.rotulo}, ${bandeira.rotulo} (%)`}
        inputMode="decimal"
        autoComplete="off"
        disabled={somenteLeitura}
        aria-invalid={fieldState.invalid || undefined}
        // O valor fica no meio do campo; o "%" mora no canto, e o recuo igual dos dois lados mantém o centro.
        className="h-8 w-20 px-6 text-center tabular-nums"
      />
      {texto !== "" && (
        <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 right-2 flex items-center text-sm text-suave">
          %
        </span>
      )}
    </span>
  );
}

/**
 * A tabela de taxas de um meio de cartão: uma linha por número de parcelas (no débito, uma só), uma coluna por bandeira, e em cada
 * célula o percentual que a operadora cobra. Célula vazia é "sem taxa para isso". Dois atalhos poupam digitação: copiar uma coluna para outra e preencher uma coluna com um percentual só.
 */
export function TabelaDeTaxas({ form, credito }: { form: UseFormReturn<ValoresDeMeio>; credito: boolean }) {
  const somenteLeitura = useSomenteLeitura();
  const taxas = form.watch("taxas") as Celulas;
  const linhas = linhasPara(credito, taxas);
  const [todas, setTodas] = useState(() => temTaxaEmBandeiraSecundaria(taxas));
  // "Qualquer bandeira" não tem coluna: é só a taxa de reserva do servidor. O que já estiver salvo nela segue no formulário e é enviado como está.
  const visiveis = BANDEIRAS.filter((b) => b.id !== "Qualquer" && (todas || b.principal));

  const [de, setDe] = useState<Bandeira>("Visa");
  const [para, setPara] = useState<Bandeira>("Mastercard");
  const [coluna, setColuna] = useState<Bandeira>("Visa");
  const [valor, setValor] = useState("");

  const aplicar = (novas: Celulas) => form.setValue("taxas", novas, { shouldDirty: true, shouldValidate: true });

  return (
    <div className="flex flex-col gap-4">
      {!somenteLeitura && (
        // Duas linhas na mesma grade de colunas (rótulo | campo | ligação | campo | botão), tudo na mesma altura; sem rolagem própria, para a lista de escolha poder abrir por cima da caixa: os campos e os botões se alinham.
        <div className="grid grid-cols-[5.5rem_8rem_4.5rem_11rem_1fr] items-center gap-x-3 gap-y-3 rounded-xl border border-borda bg-fundo p-4 text-sm text-suave">
          <span>Copiar de</span>
          <Combobox id="copiar-de" aria-label="Copiar da bandeira" valor={de} aoMudar={(v) => setDe(v as Bandeira)} opcoes={OPCOES_DE_BANDEIRA} somenteDaLista />
          <span>para</span>
          <Combobox id="copiar-para" aria-label="Copiar para a bandeira" valor={para} aoMudar={(v) => setPara(v as Bandeira)} opcoes={OPCOES_DE_BANDEIRA} somenteDaLista />
          <div className="w-28 justify-self-end">
            <Button variante="contorno" className="w-full" motivoDesabilitado={de === para ? "Escolha duas bandeiras diferentes" : undefined} onClick={() => aplicar(copiarColuna(taxas, linhas, de, para))}>
              Copiar
            </Button>
          </div>

          <span>Preencher</span>
          <div className="relative">
            <Label htmlFor="preencher-valor" className="sr-only">
              Percentual para preencher
            </Label>
            <Input id="preencher-valor" value={valor} onChange={(e) => setValor(decimalComDuasCasas(e.target.value))} inputMode="decimal" autoComplete="off" className="pr-8 text-right tabular-nums" />
            <span aria-hidden="true" className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2">
              %
            </span>
          </div>
          <span>na coluna</span>
          <Combobox id="preencher-coluna" aria-label="Preencher a bandeira" valor={coluna} aoMudar={(v) => setColuna(v as Bandeira)} opcoes={OPCOES_DE_BANDEIRA} somenteDaLista />
          <div className="w-28 justify-self-end">
            <Button variante="contorno" className="w-full" motivoDesabilitado={valor.trim() === "" ? "Digite o percentual" : undefined} onClick={() => aplicar(preencherColuna(taxas, linhas, coluna, valor))}>
              Preencher
            </Button>
          </div>
        </div>
      )}

      <div className="overflow-x-auto rounded-xl border border-borda">
        <table className="w-full border-collapse text-sm">
          <caption className="sr-only">Taxa em porcentagem por parcelas e bandeira</caption>
          <thead>
            <tr className="bg-fundo text-left text-xs text-suave">
              <th scope="col" className="sticky left-0 bg-fundo px-3 py-2 font-medium">
                {credito ? "Parcelas" : "Tipo"}
              </th>
              {visiveis.map((b) => (
                <th key={b.id} scope="col" className="px-2 py-2 text-center font-medium">
                  <span className="inline-flex items-center justify-center gap-2">
                    <LogoDaBandeira bandeira={b.id} />
                    {b.rotulo}
                  </span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {linhas.map((linha) => (
              <tr key={linha.id} className="border-t border-borda">
                <th scope="row" className="sticky left-0 whitespace-nowrap bg-superficie px-3 py-1.5 text-left font-medium">
                  {linha.rotulo}
                </th>
                {visiveis.map((b) => (
                  <td key={b.id} className="px-2 py-1.5 text-center">
                    <Celula form={form} linha={linha} bandeira={b} />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div>
        <Button variante="fantasma" onClick={() => setTodas((t) => !t)} motivoDesabilitado={todas && temTaxaEmBandeiraSecundaria(taxas) ? "Há taxas nas outras bandeiras" : undefined}>
          {todas ? "Mostrar só as bandeiras principais" : "Mostrar todas as bandeiras"}
        </Button>
      </div>

    </div>
  );
}
