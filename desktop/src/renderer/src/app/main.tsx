import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { pausarEmSegundoPlano } from "./pausarEmSegundoPlano";
import "@/styles/global.css";

pausarEmSegundoPlano();

createRoot(document.getElementById("raiz")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
