import { logoDaBandeira, logoDoBanco } from "@/shared/logos/logos";
import { cn } from "@/shared/lib/utils";

/** O logo como vem: os de banco já são um quadrado com o fundo da própria marca, então não ganham moldura. */
function Moldura({ src, nome, className }: { src: string; nome: string; className?: string }) {
  return <img src={src} alt={nome} draggable={false} className={cn("h-6 w-auto max-w-14 shrink-0 rounded-md object-contain", className)} />;
}

/** O ícone de banco quando não há logo (a maioria dos bancos da lista do Brasil). */
function BancoGenerico({ className }: { className?: string }) {
  return (
    <span className={cn("inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-fundo text-suave ring-1 ring-borda", className)}>
      <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
        <path d="M3 10 12 4l9 6M5 10v8M9.5 10v8M14.5 10v8M19 10v8M3 20h18" />
      </svg>
    </span>
  );
}

/** O logo da bandeira de cartão, ou nada quando a bandeira não é uma marca (`Qualquer`, `Outras`) ou não tem logo. */
export function LogoDaBandeira({ bandeira, nome, className }: { bandeira: string; nome?: string; className?: string }) {
  const src = logoDaBandeira(bandeira);
  return src ? <Moldura src={src} nome={nome ?? bandeira} className={className} /> : null;
}

/** O logo do banco pelo código do Banco Central; sem logo, o ícone genérico de banco. */
export function LogoDoBanco({ codigo, nome, className }: { codigo: string; nome?: string; className?: string }) {
  const src = logoDoBanco(codigo);
  return src ? <Moldura src={src} nome={nome ?? `Banco ${codigo}`} className={className} /> : <BancoGenerico className={className} />;
}
