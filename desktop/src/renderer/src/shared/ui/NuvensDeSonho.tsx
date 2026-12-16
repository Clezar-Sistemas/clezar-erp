import type { ReactNode } from "react";

/** Cada nuvem é um desenho próprio: o que boia é o elemento inteiro, que a placa de vídeo move sem redesenhar. */
function Nuvem({ className, children }: { className: string; children: ReactNode }) {
  return (
    <svg aria-hidden="true" className={`${className} absolute inset-0 size-full overflow-visible`} viewBox="0 0 200 280" preserveAspectRatio="xMidYMax slice">
      {children}
    </svg>
  );
}

/** O céu atrás da coruja: nuvens de sonho que boiam devagar. As cores vêm do CSS (classes `nuvem-*`). */
export function NuvensDeSonho() {
  return (
    <>
      <Nuvem className="nuvem nuvem-longe">
        <circle cx="30" cy="62" r="17" />
        <circle cx="52" cy="54" r="23" />
        <circle cx="76" cy="64" r="15" />
      </Nuvem>
      <Nuvem className="nuvem nuvem-longe">
        <circle cx="146" cy="100" r="13" />
        <circle cx="165" cy="93" r="19" />
        <circle cx="184" cy="102" r="12" />
      </Nuvem>
      <Nuvem className="nuvem nuvem-perto">
        <circle cx="28" cy="250" r="36" />
        <circle cx="78" cy="238" r="42" />
        <circle cx="132" cy="244" r="38" />
        <circle cx="178" cy="254" r="32" />
        <rect x="-10" y="250" width="220" height="40" />
      </Nuvem>
    </>
  );
}
