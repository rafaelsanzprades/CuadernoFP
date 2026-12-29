import { useAppStore } from "@/store/useAppStore";

// Identificador de la app web ante Google («Client ID»). Es público por diseño: viaja en la dirección de inicio de
// sesión y no da acceso a nada por sí solo. Aquí no va nunca un «client secret». La app de escritorio no conecta
// cuentas (ver CarpetaNubePanel.tsx).
/** Tipo «Aplicación web»: Google solo lo acepta desde https://cuadernofp.web.app. Se puede cambiar (o vaciar) con la variable. */
const CLIENT_ID_WEB = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID ?? "215337606799-o76fir4lmsuttf0o59pfppmb61illpsd.apps.googleusercontent.com";
/** El que trae la app; vacío si se ha compilado sin ninguno. */
export const clientIdDeLaApp = () => CLIENT_ID_WEB;

/** El que se usa: el de la app o, si no trae ninguno, el que haya escrito el docente. */
export const clientIdGoogle = () => clientIdDeLaApp() || useAppStore.getState().googleClientId.trim();
