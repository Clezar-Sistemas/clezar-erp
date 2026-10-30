/** "2026-10-18" → "18/10/2026". Texto que não é uma data AAAA-MM-DD volta como veio. */
export function formatarData(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : iso;
}
