// Roda antes de o estilo chegar (ao abrir ou recarregar): marca o tema na página, e o fundo do tema (index.html) já vale, sem tela branca.
// Fica em arquivo próprio porque o CSP do app instalado não aceita script dentro do HTML.
let preferencia: string | null = null;
try {
  preferencia = localStorage.getItem("clezar.tema");
} catch {
  // sem armazenamento: vale o tema do sistema
}
const escuro = preferencia === "escuro" || (preferencia !== "claro" && window.matchMedia("(prefers-color-scheme: dark)").matches);
document.documentElement.dataset["tema"] = escuro ? "escuro" : "claro";
document.documentElement.style.colorScheme = escuro ? "dark" : "light";
