import { isTauri } from "@tauri-apps/api/core";
import type { AppState } from "@/types";

/** Con la cuenta conectada, cada guardado sube a Drive. Nunca con datos de ejemplo ni en la app de escritorio. */
export const subeADrive = (s: Pick<AppState, "isDriveConnected" | "dataSource">) =>
  s.isDriveConnected && s.dataSource !== "demo" && !isTauri();
