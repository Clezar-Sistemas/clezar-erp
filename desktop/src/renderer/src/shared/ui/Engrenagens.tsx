/** Engrenagens girando no céu do quadro da coruja em manutenção. As cores vêm do CSS (classe `engrenagem`). */
export function Engrenagens() {
  return (
    <svg aria-hidden="true" className="absolute inset-0 size-full" viewBox="0 0 200 280" preserveAspectRatio="xMidYMax slice">
      <Engrenagem x={46} y={58} raio={22} />
      <Engrenagem x={84} y={82} raio={14} />
      <Engrenagem x={166} y={108} raio={18} />
    </svg>
  );
}

function Engrenagem({ x, y, raio }: { x: number; y: number; raio: number }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <g className="engrenagem">
        {[0, 45, 90, 135, 180, 225, 270, 315].map((angulo) => (
          <rect key={angulo} x={-raio * 0.16} y={-raio * 1.3} width={raio * 0.32} height={raio * 0.5} rx="2" transform={`rotate(${angulo})`} />
        ))}
        <circle r={raio} />
        <circle r={raio * 0.42} className="engrenagem-furo" />
      </g>
    </g>
  );
}
