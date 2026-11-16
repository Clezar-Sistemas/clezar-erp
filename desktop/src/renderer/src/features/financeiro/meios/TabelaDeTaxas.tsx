import { useState } from "react";
import { useController, type UseFormReturn } from "react-hook-form";
import { Button } from "@/shared/ui/button";
import { Combobox } from "@/shared/ui/combobox";
import { Input, Label } from "@/shared/ui/campos";
import { useSomenteLeitura } from "@/shared/form/contexto";
import { decimalComDuasCasas } from "@/shared/lib/numeros";
import { BANDEIRAS, chaveDaCelula, copiarColuna, linhasPara, preencherColuna, temTaxaEmBandeiraSecundaria, type Bandeira, type Celulas, type LinhaDaTabela } from "./taxas";
import type { ValoresDeMeio } from "./valores";

const OPCOES_DE_BANDEIRA = BANDEIRAS.map((b) => ({ valor: b.id, rotulo: b.rotulo }));

/** As mensagens de erro da tabela (uma por tipo de erro, sem repetir). */
function mensagensDeErro(erro: unknown, achadas = new Set<string>()): Set<string> {
  if (typeof erro !== "object" || erro === null) return achadas;
  const { message } = erro as { message?: unknown };
  if (typeof message === "string" && message) achadas.add(message);
  for (const [chave, valor] of Object.entries(erro)) if (chave !== "ref" && chave !== "types") mensagensDeErro(valor, achadas);
  return achadas;
}

function Celula({ form, linha, bandeira }: { form: UseFormReturn<ValoresDeMeio>; linha: LinhaDaTabela; bandeira: (typeof BANDEIRAS)[number] }) {
  const somenteLeitura = useSomenteLeitura();
  const { field, fieldState } = useController({ control: form.control, name: `taxas.${chaveDaCelula(linha.id, bandeira.id)}` });
  return (
    <Input
      {...field}
      value={field.value ?? ""}
      onChange={(e) => field.onChange(decimalComDuasCasas(e.target.value))}
      aria-label={`${linha.rotulo}, ${bandeira.rotulo} (%)`}
      inputMode="decimal"
      autoComplete="off"
      placeholder="—"
      disabled={somenteLeitura}
      aria-invalid={fieldState.invalid || undefined}
      className="h-8 w-20 px-2 text-right tabular-nums"
    />
  );
}

/**
 * A tabela de taxas de um meio de cartão: uma linha por número de parcelas (no débito, uma só), uma coluna por bandeira, e em cada
 * célula o percentual que a operadora cobra. Célula vazia é "sem taxa para isso". A coluna "Qualquer bandeira" vale quando a venda não
 * diz a bandeira. Dois atalhos poupam digitação: copiar uma coluna para outra e preencher uma coluna com um percentual só.
 */
export function TabelaDeTaxas({ form, credito }: { form: UseFormReturn<ValoresDeMeio>; credito: boolean }) {
  const somenteLeitura = useSomenteLeitura();
  const taxas = form.watch("taxas") as Celulas;
  const linhas = linhasPara(credito, taxas);
  const [todas, setTodas] = useState(() => temTaxaEmBandeiraSecundaria(taxas));
  const visiveis = BANDEIRAS.filter((b) => todas || b.principal);

  const [de, setDe] = useState<Bandeira>("Visa");
  const [para, setPara] = useState<Bandeira>("Mastercard");
  const [coluna, setColuna] = useState<Bandeira>("Qualquer");
  const [valor, setValor] = useState("");

  const aplicar = (novas: Celulas) => form.setValue("taxas", novas, { shouldDirty: true, shouldValidate: true });
  const mensagens = [...mensagensDeErro(form.formState.errors.taxas)];

  return (
    <div className="flex flex-col gap-4">
      {!somenteLeitura && (
        <div className="flex flex-col gap-3 rounded-xl border border-borda bg-fundo p-3 text-sm">
          <div className="flex flex-wrap items-end gap-2">
            <span className="pb-2 text-suave">Copiar as taxas de</span>
            <div className="w-44">
              <Combobox id="copiar-de" aria-label="Copiar da bandeira" valor={de} aoMudar={(v) => setDe(v as Bandeira)} opcoes={OPCOES_DE_BANDEIRA} somenteDaLista />
            </div>
            <span className="pb-2 text-suave">para</span>
            <div className="w-44">
              <Combobox id="copiar-para" aria-label="Copiar para a bandeira" valor={para} aoMudar={(v) => setPara(v as Bandeira)} opcoes={OPCOES_DE_BANDEIRA} somenteDaLista />
            </div>
            <Button variante="contorno" motivoDesabilitado={de === para ? "Escolha duas bandeiras diferentes" : undefined} onClick={() => aplicar(copiarColuna(taxas, linhas, de, para))}>
              Copiar
            </Button>
          </div>
          <div className="flex flex-wrap items-end gap-2">
            <span className="pb-2 text-suave">Preencher</span>
            <div className="flex flex-col gap-1">
              <Label htmlFor="preencher-valor" className="sr-only">
                Percentual para preencher
              </Label>
              <Input id="preencher-valor" value={valor} onChange={(e) => setValor(decimalComDuasCasas(e.target.value))} inputMode="decimal" placeholder="0,00" autoComplete="off" className="h-9 w-20 text-right tabular-nums" />
            </div>
            <span className="pb-2 text-suave">% em toda a coluna</span>
            <div className="w-44">
              <Combobox id="preencher-coluna" aria-label="Preencher a bandeira" valor={coluna} aoMudar={(v) => setColuna(v as Bandeira)} opcoes={OPCOES_DE_BANDEIRA} somenteDaLista />
            </div>
            <Button variante="contorno" motivoDesabilitado={valor.trim() === "" ? "Digite o percentual" : undefined} onClick={() => aplicar(preencherColuna(taxas, linhas, coluna, valor))}>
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
                <th key={b.id} scope="col" className="px-2 py-2 text-right font-medium">
                  {b.rotulo}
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
                  <td key={b.id} className="px-2 py-1.5 text-right">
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

      {mensagens.map((mensagem) => (
        <p key={mensagem} role="alert" className="text-xs text-perigo">
          {mensagem}
        </p>
      ))}
    </div>
  );
}
