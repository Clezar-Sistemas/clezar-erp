import { Campo } from "@/shared/ui/Campo";
import { AreaDeTexto, Input } from "@/shared/ui/campos";
import { Combobox } from "@/shared/ui/combobox";
import type { DocumentoImpresso } from "./documento";
import { PAPEIS, papelDe, type ConfigDoEspelho, type Papel } from "./espelho";

function Marcar({ rotulo, marcado, aoMudar }: { rotulo: string; marcado: boolean; aoMudar: (v: boolean) => void }) {
  return (
    <label className="flex cursor-pointer items-center gap-2 text-sm">
      <input type="checkbox" className="size-4 accent-primaria" checked={marcado} onChange={(e) => aoMudar(e.target.checked)} />
      {rotulo}
    </label>
  );
}

/** As escolhas do espelho. Os campos e colunas oferecidos são os do documento aberto. */
export function EditorDoEspelho({ config, aoMudar, documento }: { config: ConfigDoEspelho; aoMudar: (c: ConfigDoEspelho) => void; documento: DocumentoImpresso }) {
  const mudar = <K extends keyof ConfigDoEspelho>(chave: K, valor: ConfigDoEspelho[K]) => aoMudar({ ...config, [chave]: valor });
  const numero = (chave: "margem" | "letra" | "vias", rotulo: string, minimo: number, maximo: number, passo = 1) => (
    <Campo rotulo={rotulo}>
      {(id) => (
        <Input
          id={id}
          type="number"
          min={minimo}
          max={maximo}
          step={passo}
          value={config[chave]}
          onChange={(e) => {
            const v = Number(e.target.value);
            if (e.target.value !== "" && v >= minimo && v <= maximo) mudar(chave, v);
          }}
        />
      )}
    </Campo>
  );
  const mostrarOuNao = (chave: "camposOcultos" | "colunasOcultas", titulo: string, nomes: string[]) =>
    nomes.length > 0 && (
      <fieldset className="flex flex-col gap-1.5">
        <legend className="mb-1 text-sm font-medium">{titulo}</legend>
        {nomes.map((nome) => (
          <Marcar key={nome} rotulo={nome} marcado={!config[chave].includes(nome)} aoMudar={(v) => mudar(chave, v ? config[chave].filter((n) => n !== nome) : [...config[chave], nome])} />
        ))}
      </fieldset>
    );

  return (
    <div className="flex flex-col gap-4">
      <Campo rotulo="Papel">{(id) => <Combobox id={id} valor={config.papel} aoMudar={(v) => mudar("papel", v as Papel)} opcoes={PAPEIS.map((p) => ({ valor: p.valor, rotulo: p.rotulo }))} somenteDaLista />}</Campo>
      {!papelDe(config).bobina && <Marcar rotulo="Paisagem" marcado={config.paisagem} aoMudar={(v) => mudar("paisagem", v)} />}
      <div className="grid grid-cols-3 gap-2">
        {numero("margem", "Margem (mm)", 0, 40)}
        {numero("letra", "Letra (pt)", 6, 18, 0.5)}
        {numero("vias", "Vias", 1, 3)}
      </div>
      <Campo rotulo="Título">{(id) => <Input id={id} value={config.titulo} maxLength={80} onChange={(e) => mudar("titulo", e.target.value)} />}</Campo>
      <Campo rotulo="Cabeçalho" ajuda="Linhas abaixo do nome da empresa: endereço, telefone...">
        {(id) => <AreaDeTexto id={id} rows={3} maxLength={400} value={config.cabecalho} onChange={(e) => mudar("cabecalho", e.target.value)} />}
      </Campo>
      <Campo rotulo="Rodapé">{(id) => <AreaDeTexto id={id} rows={2} maxLength={400} value={config.rodape} onChange={(e) => mudar("rodape", e.target.value)} />}</Campo>
      <fieldset className="flex flex-col gap-1.5">
        <legend className="mb-1 text-sm font-medium">Mostrar</legend>
        <Marcar rotulo="Nome da empresa" marcado={config.mostrarEmpresa} aoMudar={(v) => mudar("mostrarEmpresa", v)} />
        <Marcar rotulo="Totais" marcado={config.mostrarTotais} aoMudar={(v) => mudar("mostrarTotais", v)} />
        <Marcar rotulo="Observação" marcado={config.mostrarObservacao} aoMudar={(v) => mudar("mostrarObservacao", v)} />
        <Marcar rotulo="Assinatura" marcado={config.mostrarAssinatura} aoMudar={(v) => mudar("mostrarAssinatura", v)} />
      </fieldset>
      {mostrarOuNao("camposOcultos", "Campos", documento.campos.map(([rotulo]) => rotulo))}
      {mostrarOuNao("colunasOcultas", "Colunas", documento.colunas.map((c) => c.titulo))}
    </div>
  );
}
