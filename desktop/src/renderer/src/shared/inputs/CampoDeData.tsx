import { useEffect, useLayoutEffect, useRef, useState, type ComponentProps } from "react";
import { Input } from "@/shared/ui/campos";
import { IconeCalendario, IconeDireita, IconeEsquerda } from "@/shared/ui/icones";
import { cn } from "@/shared/lib/utils";
import { posicaoDoCalendario } from "./posicaoDoCalendario";

const ISO = /^\d{4}-\d{2}-\d{2}$/;
const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
const DIAS = ["D", "S", "T", "Q", "Q", "S", "S"];
const dois = (n: number) => String(n).padStart(2, "0");
const paraIso = (a: number, m: number, d: number) => `${a}-${dois(m + 1)}-${dois(d)}`;
const hojeIso = () => {
  const h = new Date();
  return paraIso(h.getFullYear(), h.getMonth(), h.getDate());
};

/** "aaaa-mm-dd" -> "dd/mm/aaaa"; qualquer outra coisa vira vazio. */
const exibir = (iso: string) => (ISO.test(iso) ? iso.split("-").reverse().join("/") : "");

/** Os dígitos digitados viram "dd/mm/aaaa" aos poucos; com hora, seguem como " hh:mm". */
function mascarar(texto: string, comHora: boolean): string {
  const d = texto.replace(/\D/g, "").slice(0, comHora ? 12 : 8);
  const data = d.length <= 2 ? d : d.length <= 4 ? `${d.slice(0, 2)}/${d.slice(2)}` : `${d.slice(0, 2)}/${d.slice(2, 4)}/${d.slice(4, 8)}`;
  if (d.length <= 8) return data;
  return d.length <= 10 ? `${data} ${d.slice(8)}` : `${data} ${d.slice(8, 10)}:${d.slice(10)}`;
}

const HORA = /^([01]\d|2[0-3]):[0-5]\d$/;

/** "dd/mm/aaaa" completo e que existe no calendário -> "aaaa-mm-dd"; senão, nulo. */
function paraIsoSeValida(texto: string): string | null {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(texto);
  if (!m) return null;
  const [d, mes, a] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const data = new Date(a, mes - 1, d);
  return data.getFullYear() === a && data.getMonth() === mes - 1 && data.getDate() === d ? paraIso(a, mes - 1, d) : null;
}

interface Props extends Omit<ComponentProps<"input">, "value" | "onChange" | "type"> {
  /** "aaaa-mm-dd", ou vazio. */
  value: string;
  /** Mesmo jeito do campo de data nativo: recebe um evento com `target.value` em "aaaa-mm-dd" (vazio ao limpar). */
  onChange: (e: { target: { value: string } }) => void;
  /** Quando informado, o campo vira data e hora num só: "dd/mm/aaaa hh:mm". A hora é opcional. */
  hora?: {
    /** "HH:mm", ou vazio. */
    value: string;
    onChange: (hora: string) => void;
  };
}

/** As classes de tamanho vão para a caixa do campo; o resto (cor, borda, altura) fica no campo. */
const DE_LAYOUT = /^(w-|flex-|min-w-|max-w-|shrink|grow)/;

/**
 * Campo de data do sistema: digita-se dd/mm/aaaa (a barra entra sozinha) ou escolhe-se no calendário que abre pelo ícone. Substitui o
 * `<input type="date">`, cujo seletor é do navegador e não acompanha o visual do sistema. Com `hora`, substitui também o `datetime-local`.
 */
export function CampoDeData({ value, onChange, hora, className, min, max, disabled, ...props }: Props) {
  const [texto, setTexto] = useState<string | null>(null);
  const [aberto, setAberto] = useState(false);
  // Onde o calendário fica quando, para baixo, passaria do que está à vista (vazio: logo abaixo do campo).
  const [topo, setTopo] = useState<number>();
  const calendario = useRef<HTMLDivElement>(null);
  const [mes, setMes] = useState(() => mesDe(value));
  const raiz = useRef<HTMLDivElement>(null);
  const emitir = (iso: string) => onChange({ target: { value: iso } });
  const exibido = [exibir(value), exibir(value) && hora?.value].filter(Boolean).join(" ");

  function limpar() {
    emitir("");
    hora?.onChange("");
  }

  /** Dia escolhido no calendário. Com hora, o calendário fica aberto para informá-la. */
  function escolher(iso: string) {
    emitir(iso);
    setTexto(null);
    setMes(mesDe(iso));
    if (!hora) setAberto(false);
  }

  useLayoutEffect(() => {
    const campo = raiz.current?.getBoundingClientRect();
    const altura = calendario.current?.offsetHeight;
    if (!aberto || !campo || !altura) return setTopo(undefined);
    // O rodapé preso da tela cobre o que passa dele.
    const limite = raiz.current?.closest("form")?.querySelector("[data-rodape-do-formulario]")?.getBoundingClientRect().top ?? window.innerHeight;
    setTopo(posicaoDoCalendario(campo, altura, limite));
  }, [aberto]);

  useEffect(() => {
    if (!aberto) return;
    const fora = (e: MouseEvent) => {
      if (!raiz.current?.contains(e.target as Node)) setAberto(false);
    };
    const tecla = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        setAberto(false);
      }
    };
    document.addEventListener("mousedown", fora);
    document.addEventListener("keydown", tecla, true);
    return () => {
      document.removeEventListener("mousedown", fora);
      document.removeEventListener("keydown", tecla, true);
    };
  }, [aberto]);

  const classes = (className ?? "").split(/\s+/).filter(Boolean);
  const daCaixa = classes.filter((c) => DE_LAYOUT.test(c)).join(" ");
  const doCampo = classes.filter((c) => !DE_LAYOUT.test(c)).join(" ");

  function aoDigitar(bruto: string) {
    // Vindo de fora já em "aaaa-mm-dd" (colar, testes): vale como está.
    if (ISO.test(bruto)) {
      setTexto(null);
      emitir(bruto);
      return;
    }
    const mascarado = mascarar(bruto, !!hora);
    setTexto(mascarado);
    if (mascarado === "") return limpar();
    const [data = "", horario = ""] = mascarado.split(" ");
    hora?.onChange(HORA.test(horario) ? horario : "");
    const iso = paraIsoSeValida(data);
    if (iso) {
      emitir(iso);
      setMes(mesDe(iso));
    }
  }

  const fora = (iso: string) => (min && iso < min) || (max && iso > max);
  const primeiro = new Date(mes.ano, mes.mes, 1).getDay();
  const diasNoMes = new Date(mes.ano, mes.mes + 1, 0).getDate();
  const hoje = hojeIso();

  function trocarMes(delta: number) {
    const d = new Date(mes.ano, mes.mes + delta, 1);
    setMes({ ano: d.getFullYear(), mes: d.getMonth() });
  }

  return (
    <div ref={raiz} className={cn("relative", daCaixa)}>
      <Input
        {...props}
        type="text"
        inputMode="numeric"
        autoComplete="off"
        disabled={disabled}
        maxLength={hora ? 16 : 10}
        className={cn("w-full pr-10", doCampo)}
        value={texto ?? exibido}
        onChange={(e) => aoDigitar(e.target.value)}
        onBlur={() => setTexto(null)}
      />
      <button
        type="button"
        aria-label="Abrir calendário"
        aria-expanded={aberto}
        disabled={disabled}
        className="absolute inset-y-0 right-1.5 my-auto inline-flex size-7 items-center justify-center rounded-full text-suave transition-colors hover:bg-realce hover:text-tinta disabled:pointer-events-none [&_svg]:size-4"
        onClick={() => {
          setMes(mesDe(value));
          setAberto((a) => !a);
        }}
      >
        <IconeCalendario />
      </button>

      {aberto && (
        <div ref={calendario} role="dialog" aria-label="Calendário" style={topo === undefined ? undefined : { top: topo, marginTop: 0 }} className="menu-descendo absolute left-0 top-full z-50 mt-1.5 w-72 rounded-2xl border border-borda bg-cartao p-3 shadow-lg">
          <div className="mb-2 flex items-center justify-between">
            <span className="px-1 text-sm font-semibold capitalize">
              {MESES[mes.mes]} de {mes.ano}
            </span>
            <span className="flex gap-0.5">
              <button type="button" aria-label="Mês anterior" className="inline-flex size-8 items-center justify-center rounded-full text-suave hover:bg-realce hover:text-texto" onClick={() => trocarMes(-1)}>
                <IconeEsquerda className="size-4" />
              </button>
              <button type="button" aria-label="Próximo mês" className="inline-flex size-8 items-center justify-center rounded-full text-suave hover:bg-realce hover:text-texto" onClick={() => trocarMes(1)}>
                <IconeDireita className="size-4" />
              </button>
            </span>
          </div>
          <div className="grid grid-cols-7 gap-y-0.5 text-center text-xs">
            {DIAS.map((d, i) => (
              <span key={i} aria-hidden="true" className="py-1 text-suave">
                {d}
              </span>
            ))}
            {Array.from({ length: primeiro }, (_, i) => (
              <span key={`v${i}`} />
            ))}
            {Array.from({ length: diasNoMes }, (_, i) => {
              const dia = i + 1;
              const iso = paraIso(mes.ano, mes.mes, dia);
              const escolhido = iso === value;
              return (
                <button
                  key={dia}
                  type="button"
                  disabled={!!fora(iso)}
                  aria-label={`${dia} de ${MESES[mes.mes]} de ${mes.ano}`}
                  aria-pressed={escolhido}
                  className={cn(
                    "mx-auto inline-flex size-8 items-center justify-center rounded-full text-sm tabular-nums transition-colors hover:bg-realce disabled:pointer-events-none disabled:opacity-30",
                    iso === hoje && !escolhido && "border border-primaria text-tinta",
                    escolhido && "bg-primaria font-semibold text-primaria-texto hover:bg-primaria",
                  )}
                  onClick={() => escolher(iso)}
                >
                  {dia}
                </button>
              );
            })}
          </div>
          {hora && (
            <label className="mt-2 flex items-center justify-between gap-3 border-t border-borda px-1 pt-2 text-sm text-suave">
              Hora (opcional)
              <Input
                type="time"
                className="w-32"
                disabled={!value}
                value={hora.value}
                onChange={(e) => {
                  setTexto(null);
                  hora.onChange(e.target.value);
                }}
              />
            </label>
          )}
          <div className="mt-2 flex items-center justify-between border-t border-borda pt-2 text-sm">
            <button
              type="button"
              className="rounded-full px-3 py-1 text-suave hover:bg-realce hover:text-texto"
              onClick={() => {
                limpar();
                setTexto(null);
                setAberto(false);
              }}
            >
              Limpar
            </button>
            <button
              type="button"
              disabled={!!fora(hoje)}
              className="rounded-full px-3 py-1 font-medium text-tinta hover:bg-realce disabled:pointer-events-none disabled:opacity-30"
              onClick={() => escolher(hoje)}
            >
              Hoje
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function mesDe(iso: string): { ano: number; mes: number } {
  const base = ISO.test(iso) ? iso : hojeIso();
  return { ano: Number(base.slice(0, 4)), mes: Number(base.slice(5, 7)) - 1 };
}
