import type { ClezarBridge } from "@comum/tipos";

declare global {
  interface Window {
    clezar: ClezarBridge;
  }
}
