import type { MenuItemConstructorOptions } from "electron";

/** A barra de menus do macOS em português. No Windows o app não tem barra de menus: o topo é o do próprio app. */
export function modeloDoMenu(nome: string, desenvolvimento: boolean): MenuItemConstructorOptions[] {
  const separador: MenuItemConstructorOptions = { type: "separator" };
  return [
    {
      label: nome,
      submenu: [
        { role: "about", label: `Sobre o ${nome}` },
        separador,
        { role: "services", label: "Serviços" },
        separador,
        { role: "hide", label: `Ocultar o ${nome}` },
        { role: "hideOthers", label: "Ocultar Outros" },
        { role: "unhide", label: "Mostrar Tudo" },
        separador,
        { role: "quit", label: `Encerrar o ${nome}` },
      ],
    },
    {
      label: "Editar",
      submenu: [
        { role: "undo", label: "Desfazer" },
        { role: "redo", label: "Refazer" },
        separador,
        { role: "cut", label: "Recortar" },
        { role: "copy", label: "Copiar" },
        { role: "paste", label: "Colar" },
        { role: "pasteAndMatchStyle", label: "Colar sem Formatação" },
        { role: "delete", label: "Apagar" },
        { role: "selectAll", label: "Selecionar Tudo" },
      ],
    },
    {
      label: "Visualizar",
      submenu: [
        ...(desenvolvimento
          ? ([{ role: "reload", label: "Recarregar" }, { role: "toggleDevTools", label: "Ferramentas do Desenvolvedor" }, separador] satisfies MenuItemConstructorOptions[])
          : []),
        { role: "resetZoom", label: "Tamanho Real" },
        { role: "zoomIn", label: "Aumentar Zoom" },
        { role: "zoomOut", label: "Diminuir Zoom" },
        separador,
        { role: "togglefullscreen", label: "Tela Cheia" },
      ],
    },
    {
      label: "Janela",
      // "window" faz o macOS listar as janelas abertas aqui.
      role: "window",
      submenu: [
        { role: "minimize", label: "Minimizar" },
        { role: "zoom", label: "Ampliar" },
        // Sem o Cmd+W da janela: no app ele fecha a aba (atalho que a pessoa pode trocar); a janela fecha no botão vermelho.
        { role: "close", label: "Fechar", registerAccelerator: false },
        separador,
        { role: "front", label: "Trazer Tudo para a Frente" },
      ],
    },
  ];
}
