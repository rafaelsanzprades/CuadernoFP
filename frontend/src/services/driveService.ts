import { estaCifrado } from "@/services/cifrado";

let tokenClient: any;
let accessToken: string | null = null;
let scriptLoaded = false;

/** "sesion": no hay token o Google ya no lo acepta (hay que volver a conectar).
 *  "conflicto": lo que hay en Drive no es lo último que se guardó desde aquí (se ha guardado desde otro equipo). */
export type FalloDrive = "sesion" | "error";
export type ResultadoSubida = { estado: "ok"; version: string } | { estado: FalloDrive | "conflicto" };
export interface ArchivoDrive { id: string; name: string; modifiedTime: string; md5Checksum?: string }

/** Se acepta sustituir lo que haya en Drive, sea lo que sea */
export const CUALQUIER_VERSION = "*";
export const CARPETA_DRIVE = "Cuaderno FP";

const ESPERA_MS = 30_000;
// drive.file: la app solo ve los archivos que ha creado ella, nunca el resto del Drive
const SCOPES = "https://www.googleapis.com/auth/drive.file";
const API = "https://www.googleapis.com/drive/v3/files";
const API_SUBIDA = "https://www.googleapis.com/upload/drive/v3/files";
const TIPO_CARPETA = "application/vnd.google-apps.folder";

class ErrorDrive extends Error {
  constructor(public motivo: FalloDrive) { super(motivo); }
}

async function pedir(url: string, opciones: RequestInit = {}): Promise<Response> {
  if (!accessToken) throw new ErrorDrive("sesion");
  const res = await fetch(url, {
    ...opciones,
    headers: { ...opciones.headers, Authorization: `Bearer ${accessToken}` },
    signal: AbortSignal.timeout(ESPERA_MS),
  });
  if (res.ok) return res;
  console.error("Google Drive ha rechazado la petición", res.status);
  if (res.status !== 401) throw new ErrorDrive("error");
  accessToken = null; // caducado: que el siguiente guardado no lo reutilice
  throw new ErrorDrive("sesion");
}

const motivoDe = (e: unknown): FalloDrive => {
  if (e instanceof ErrorDrive) return e.motivo;
  console.error("Error con Google Drive", e);
  return "error";
};

async function buscar(q: string): Promise<ArchivoDrive[]> {
  const params = new URLSearchParams({ q, orderBy: "modifiedTime desc", pageSize: "1000", fields: "files(id,name,modifiedTime,md5Checksum)" });
  return (await (await pedir(`${API}?${params}`)).json()).files || [];
}

let carpetaEnCurso: Promise<string> | null = null;
/** Id de la carpeta «Cuaderno FP», creándola si falta. Una sola búsqueda a la vez, para no crear dos carpetas. */
function idCarpeta(): Promise<string> {
  carpetaEnCurso ??= (async () => {
    const [carpeta] = await buscar(`name='${CARPETA_DRIVE}' and mimeType='${TIPO_CARPETA}' and trashed=false`);
    if (carpeta) return carpeta.id;
    const res = await pedir(`${API}?fields=id`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: CARPETA_DRIVE, mimeType: TIPO_CARPETA }),
    });
    return (await res.json()).id as string;
  })().finally(() => { carpetaEnCurso = null; });
  return carpetaEnCurso;
}

export const driveService = {
  loadGsiScript(): Promise<void> {
    return new Promise((resolve, reject) => {
      if (scriptLoaded || window.google) {
        scriptLoaded = true;
        resolve();
        return;
      }
      const script = document.createElement("script");
      script.src = "https://accounts.google.com/gsi/client";
      script.async = true;
      script.defer = true;
      script.onload = () => {
        scriptLoaded = true;
        resolve();
      };
      script.onerror = () => reject(new Error("No se pudo cargar Google Identity Services"));
      document.body.appendChild(script);
    });
  },

  /** `cuenta`: al volver a conectar, para que Google no vuelva a preguntar con cuál. */
  async login(clientId: string, cuenta?: string | null): Promise<{ success: boolean; email?: string }> {
    try {
      await this.loadGsiScript();
    } catch {
      return { success: false };
    }
    const token = await new Promise<string | null>((resolve) => {
      tokenClient = window.google.accounts.oauth2.initTokenClient({
        client_id: clientId,
        scope: SCOPES,
        ...(cuenta?.includes("@") ? { login_hint: cuenta } : {}),
        callback: (r: any) => resolve(r?.access_token || null),
        error_callback: () => resolve(null),
      });
      // Sin prompt «consent»: Google solo pide el permiso la primera vez
      tokenClient.requestAccessToken({ prompt: "" });
    });
    if (!token) return { success: false };
    accessToken = token;
    try {
      const datos = await (await pedir("https://www.googleapis.com/drive/v3/about?fields=user(emailAddress)")).json();
      return { success: true, email: datos.user?.emailAddress };
    } catch {
      return { success: true };
    }
  },

  logout() {
    if (accessToken) {
      window.google?.accounts?.oauth2?.revoke(accessToken, () => {});
    }
    accessToken = null;
  },

  /** El token solo vive en memoria: tras recargar no hay sesión aunque la cuenta figure como conectada. */
  tieneSesion(): boolean {
    return accessToken !== null;
  },

  /** `content` es el texto tal como se guarda en disco: cifrado si el usuario tiene una clave, JSON en claro si no.
   *  `conocida` es la versión (md5) que se guardó o abrió por última vez desde aquí: si en Drive hay otra, no se toca. */
  async saveFile(filename: string, content: string, conocida?: string): Promise<ResultadoSubida> {
    try {
      const [existente] = await buscar(`name='${filename.replace(/[\\']/g, "\\$&")}' and trashed=false`);
      if (existente && conocida !== CUALQUIER_VERSION && existente.md5Checksum !== conocida) return { estado: "conflicto" };

      const mimeType = estaCifrado(content) ? "text/plain" : "application/json";
      // Si ya existe se actualiza donde esté, aunque el usuario lo haya movido de carpeta
      const metadata = { name: filename, mimeType, ...(existente ? {} : { parents: [await idCarpeta()] }) };
      const form = new FormData();
      form.append("metadata", new Blob([JSON.stringify(metadata)], { type: "application/json" }));
      form.append("file", new Blob([content], { type: mimeType }));

      const res = await pedir(`${API_SUBIDA}${existente ? `/${existente.id}` : ""}?uploadType=multipart&fields=id,md5Checksum`, {
        method: existente ? "PATCH" : "POST",
        body: form,
      });
      return { estado: "ok", version: (await res.json()).md5Checksum || CUALQUIER_VERSION };
    } catch (e) {
      return { estado: motivoDe(e) };
    }
  },

  /** Programaciones y cursos que la app ha guardado en Drive, del más reciente al más antiguo. */
  async listar(): Promise<ArchivoDrive[] | FalloDrive> {
    try {
      return (await buscar(`mimeType!='${TIPO_CARPETA}' and trashed=false`)).filter((f) => /\.(fpp|fpc)$/i.test(f.name));
    } catch (e) {
      return motivoDe(e);
    }
  },

  async descargar(id: string): Promise<{ texto: string } | FalloDrive> {
    try {
      return { texto: await (await pedir(`${API}/${encodeURIComponent(id)}?alt=media`)).text() };
    } catch (e) {
      return motivoDe(e);
    }
  },
};

// Types for window.google
declare global {
  interface Window {
    google?: any;
  }
}
