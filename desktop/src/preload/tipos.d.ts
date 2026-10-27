import type { ClezarBridge } from "@shared/tipos";

declare global {
  interface Window {
    clezar: ClezarBridge;
  }
}
