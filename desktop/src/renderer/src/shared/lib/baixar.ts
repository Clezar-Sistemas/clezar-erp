/** Baixa um texto como arquivo (o Electron abre o diálogo de salvar). */
export function baixar(nome: string, texto: string, tipo: string) {
  const url = URL.createObjectURL(new Blob([texto], { type: `${tipo};charset=utf-8` }));
  const ancora = document.createElement("a");
  ancora.href = url;
  ancora.download = nome;
  ancora.click();
  URL.revokeObjectURL(url);
}
