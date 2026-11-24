import QRCode from "qrcode";
import { useMemo } from "react";

const MARGEM = 2; // módulos brancos em volta: o leitor do celular precisa dela

/**
 * Desenha o QR code que o WhatsApp mostra para conectar o número. É SVG montado aqui (sem imagem nem rede) e **sempre preto sobre
 * branco** (tokens `--qr-*`, iguais nos dois temas): o leitor do celular não lê o código invertido. O texto do código é um segredo de login, então
 * só é desenhado, nunca guardado nem escrito em log.
 */
export function QrCode({ texto, rotulo, tamanho = 220 }: { texto: string; rotulo: string; tamanho?: number }) {
  const { lado, caminho } = useMemo(() => {
    const modulos = QRCode.create(texto, { errorCorrectionLevel: "M" }).modules;
    const partes: string[] = [];
    for (let y = 0; y < modulos.size; y++) {
      for (let x = 0; x < modulos.size; x++) {
        if (modulos.get(x, y)) partes.push(`M${x + MARGEM} ${y + MARGEM}h1v1h-1z`);
      }
    }
    return { lado: modulos.size + MARGEM * 2, caminho: partes.join("") };
  }, [texto]);

  return (
    <svg role="img" aria-label={rotulo} width={tamanho} height={tamanho} viewBox={`0 0 ${lado} ${lado}`} shapeRendering="crispEdges" className="rounded-lg border border-borda">
      <rect width={lado} height={lado} style={{ fill: "var(--qr-fundo)" }} />
      <path d={caminho} style={{ fill: "var(--qr-tinta)" }} />
    </svg>
  );
}
