/** Barra fina de 0 a 100. */
export function BarraDeProgresso({ valor, rotulo }: { valor: number; rotulo: string }) {
  return (
    <div role="progressbar" aria-label={rotulo} aria-valuemin={0} aria-valuemax={100} aria-valuenow={valor} className="h-2 w-full overflow-hidden rounded-full bg-campo">
      <div className="h-full rounded-full bg-primaria transition-[width] duration-300" style={{ width: `${valor}%` }} />
    </div>
  );
}
