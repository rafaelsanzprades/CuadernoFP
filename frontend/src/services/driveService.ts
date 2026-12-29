import { isTauri } from "@tauri-apps/api/core";
import { estaCifrado } from "@/services/cifrado";

let tokenClient: any;
let accessToken: string | null = null;
let scriptLoaded = false;

/** "sesion": no hay token o Google ya no lo acepta (hay que volver a conectar). */
export type ResultadoSubida = "ok" | "sesion" | "error";

const ESPERA_MS = 30_000;

const SCOPES = 'https://www.googleapis.com/auth/drive.file';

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

  login(clientId: string): Promise<{ success: boolean; email?: string }> {
    return new Promise(async (resolve) => {
      try {
        await this.loadGsiScript();
      } catch (e) {
        resolve({ success: false });
        return;
      }

      tokenClient = window.google.accounts.oauth2.initTokenClient({
        client_id: clientId,
        scope: SCOPES,
        callback: async (tokenResponse: any) => {
          if (tokenResponse && tokenResponse.access_token) {
            accessToken = tokenResponse.access_token;
            // Get user info (email)
            try {
              const userInfoRes = await fetch("https://www.googleapis.com/oauth2/v3/userinfo", {
                headers: { Authorization: `Bearer ${accessToken}` },
              });
              const userInfo = await userInfoRes.json();
              resolve({ success: true, email: userInfo.email });
            } catch {
              resolve({ success: true, email: "Profesorado conectado" });
            }
          } else {
            resolve({ success: false });
          }
        },
        error_callback: () => {
          resolve({ success: false });
        }
      });

      // Request token
      tokenClient.requestAccessToken({ prompt: 'consent' });
    });
  },

  logout() {
    if (accessToken) {
      window.google?.accounts?.oauth2?.revoke(accessToken, () => {});
    }
    accessToken = null;
  },

  /** `content` es el texto tal como se guarda en disco: cifrado si el usuario tiene una clave, JSON en claro si no. */
  /** Token de acceso: el del flujo web (Google Identity Services) o, en la app de escritorio, el del inicio de sesión nativo. */
  async tokenDeAcceso(): Promise<string | null> {
    if (accessToken) return accessToken;
    if (!isTauri()) return null;
    const { useAppStore } = await import("@/store/useAppStore");
    const clientId = useAppStore.getState().googleClientId;
    if (!clientId) return null;
    const { getValidGoogleAccessToken } = await import("@/services/nativeOAuth");
    return getValidGoogleAccessToken(clientId);
  },

  /** En la web el token solo vive en memoria: tras recargar no hay sesión aunque la cuenta figure como conectada. */
  tieneSesionWeb(): boolean {
    return accessToken !== null;
  },

  async saveFile(filename: string, content: string): Promise<ResultadoSubida> {
    const fallo = (res: Response): ResultadoSubida => {
      console.error("Google Drive ha rechazado la subida", res.status);
      if (res.status !== 401) return "error";
      accessToken = null; // caducado: que el siguiente guardado no lo reutilice
      return "sesion";
    };

    try {
      const token = await this.tokenDeAcceso().catch((e) => {
        // Escritorio: Google rechaza renovar el permiso (400/401) → hay que volver a conectar. Sin red, es un error normal.
        if (/^Error 40[01] /.test(e instanceof Error ? e.message : "")) return null;
        throw e;
      });
      if (!token) return "sesion";

      // 1. Search if file exists
      const consulta = encodeURIComponent(`name='${filename.replace(/[\\']/g, "\\$&")}' and trashed=false`);
      const searchRes = await fetch(`https://www.googleapis.com/drive/v3/files?q=${consulta}`, {
        headers: { Authorization: `Bearer ${token}` },
        signal: AbortSignal.timeout(ESPERA_MS),
      });
      // Si la búsqueda falla no se sabe si el fichero ya existe: crear otro lo duplicaría
      if (!searchRes.ok) return fallo(searchRes);
      const searchData = await searchRes.json();
      const existingFile = searchData.files && searchData.files.length > 0 ? searchData.files[0] : null;

      const mimeType = estaCifrado(content) ? 'text/plain' : 'application/json';
      const metadata = {
        name: filename,
        mimeType
      };

      const form = new FormData();
      form.append('metadata', new Blob([JSON.stringify(metadata)], { type: 'application/json' }));
      form.append('file', new Blob([content], { type: mimeType }));

      if (existingFile) {
        // Update existing file
        const updateRes = await fetch(`https://www.googleapis.com/upload/drive/v3/files/${existingFile.id}?uploadType=multipart`, {
          method: 'PATCH',
          headers: { Authorization: `Bearer ${token}` },
          body: form,
          signal: AbortSignal.timeout(ESPERA_MS),
        });
        return updateRes.ok ? "ok" : fallo(updateRes);
      } else {
        // Create new file
        const createRes = await fetch(`https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}` },
          body: form,
          signal: AbortSignal.timeout(ESPERA_MS),
        });
        return createRes.ok ? "ok" : fallo(createRes);
      }
    } catch (e) {
      console.error("Error saving to Drive", e);
      return "error";
    }
  }
};

// Types for window.google
declare global {
  interface Window {
    google?: any;
  }
}
