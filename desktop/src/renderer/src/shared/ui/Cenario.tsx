/**
 * O fundo do app: uma única luz larga e suave atrás dos painéis de vidro, na cor do módulo aberto. Nenhuma outra cor.
 */
export function Cenario({ modulo = "inicio" }: { modulo?: string }) {
  return <div aria-hidden="true" data-modulo={modulo} className="cenario pointer-events-none absolute inset-0 -z-10" />;
}
