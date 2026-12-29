import { isTauri } from "@tauri-apps/api/core";
import { useAppStore } from "@/store/useAppStore";

// Identificadores de la app ante Google (tipo «Client ID»). Son públicos por diseño: viajan en la dirección de inicio
// de sesión y no dan acceso a nada por sí solos. Aquí no va nunca un «client secret».
/** Tipo «Aplicación web»: Google solo lo acepta desde https://cuadernofp.web.app. Se puede cambiar (o vaciar) con la variable. */
const CLIENT_ID_WEB = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID ?? "215337606799-o76fir4lmsuttf0o59pfppmb61illpsd.apps.googleusercontent.com";
/** Tipo «Aplicación de escritorio». */
const CLIENT_ID_ESCRITORIO = "215337606799-fmiqlfk195hruogh83mth2k0odsknsul.apps.googleusercontent.com";

/** El que trae la app para esta versión (web o escritorio); vacío si aún no tiene. */
export const clientIdDeLaApp = () => (isTauri() ? CLIENT_ID_ESCRITORIO : CLIENT_ID_WEB);

/** El que se usa: el de la app o, si no trae ninguno, el que haya escrito el docente. */
export const clientIdGoogle = () => clientIdDeLaApp() || useAppStore.getState().googleClientId.trim();
