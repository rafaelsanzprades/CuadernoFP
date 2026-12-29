"use client";

import { useAppStore } from "@/store/useAppStore";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { CheckCircle2, Cloud, CloudOff, Info, RefreshCw, XCircle, Key } from "lucide-react";
import toast from "react-hot-toast";
import { driveService } from "@/services/driveService";
import { limpiarAvisoDrive } from "@/services/driveSync";
import { connectGoogleDrive, disconnectGoogleDrive } from "@/services/nativeOAuth";
import { clientIdDeLaApp, clientIdGoogle } from "@/config/google";
import { isTauri } from "@tauri-apps/api/core";
import { useMounted } from "@/hooks/useMounted";
import { Input } from "@/components/ui/Input";
import { useTranslation } from "react-i18next";

export function GoogleDriveSyncPanel() {
  const montado = useMounted();
  const {
    isDriveConnected, driveUserEmail, autoSyncDrive, googleClientId, dataSource,
    setDriveConnected, setDriveUserEmail, setAutoSyncDrive, setGoogleClientId,
    driveAviso, saveModuleData, saveCursoData
  } = useAppStore();
  const { t } = useTranslation();
  const caducada = montado && isDriveConnected && (driveAviso === 'sesion' || (!isTauri() && !driveService.tieneSesionWeb()));

  /** Tras conectar se sube ya lo que esté abierto: puede haber cambios que no llegaron a Drive. */
  const alConectar = async (email?: string) => {
    setDriveUserEmail(email || t('campos.cloud.usuarioDrive', {defaultValue: 'Usuario de Drive'}));
    setDriveConnected(true);
    limpiarAvisoDrive();
    toast.success(t('toasts.googleDrive.conectado', {defaultValue: "Google Drive conectado correctamente."}), { id: "drive-connect" });
    if (autoSyncDrive) {
      await saveModuleData();
      await saveCursoData();
    }
  };

  const handleConnect = async () => {
    if (dataSource === 'demo') {
      toast.error(t('toasts.googleDrive.sinDemo', {defaultValue: "No puedes sincronizar con Drive en modo demo."}));
      return;
    }
    const clientId = clientIdGoogle();
    if (!clientId) {
      toast.error(t('toasts.googleDrive.faltaClientId', {defaultValue: "Introduce tu Google Client ID primero."}));
      return;
    }

    toast.loading(t('toasts.googleDrive.conectando', {defaultValue: "Conectando con Google Drive..."}), { id: "drive-connect" });

    // Bajo Tauri, el popup de Google Identity Services (driveService.login)
    // no puede funcionar -- depende de un origen http(s) real ya registrado
    // en Google, y el origen del webview de Tauri no lo es. Login nativo por
    // navegador del sistema + loopback en su lugar (Fase 7 del plan Tauri).
    if (isTauri()) {
      try {
        const result = await connectGoogleDrive(clientId);
        await alConectar(result.email);
      } catch (e) {
        console.error("Error conectando Google Drive (nativo)", e);
        toast.error(t('toasts.googleDrive.errorConectar', {defaultValue: "Fallo al conectar con Google Drive."}), { id: "drive-connect" });
      }
      return;
    }

    const result = await driveService.login(clientId);

    if (result.success) {
      await alConectar(result.email);
    } else {
      toast.error(t('toasts.googleDrive.errorConectar', {defaultValue: "Fallo al conectar con Google Drive."}), { id: "drive-connect" });
    }
  };

  const handleDisconnect = () => {
    if (isTauri()) {
      disconnectGoogleDrive().catch(() => {});
    } else {
      driveService.logout();
    }
    setDriveConnected(false);
    setDriveUserEmail(null);
    setAutoSyncDrive(false);
    limpiarAvisoDrive();
    toast(t('toasts.googleDrive.desconectado', {defaultValue: "Desconectado de Google Drive"}), { icon: "👋" });
  };

  const toggleAutoSync = () => {
    if (dataSource === 'demo') {
      toast.error(t('toasts.googleDrive.autoguardadoSinDemo', {defaultValue: "El autoguardado no está disponible en modo demo."}));
      return;
    }
    if (!isDriveConnected) {
      toast.error(t('toasts.googleDrive.faltaConectar', {defaultValue: "Conecta tu cuenta de Google Drive primero."}));
      return;
    }
    const newVal = !autoSyncDrive;
    setAutoSyncDrive(newVal);
    if (newVal) {
      toast.success(t('toasts.googleDrive.autoguardadoActivado', {defaultValue: "Autoguardado en la nube activado."}));
    } else {
      toast(t('toasts.googleDrive.autoguardadoDesactivado', {defaultValue: "Autoguardado en la nube desactivado."}));
    }
  };

  return (
    <Card className="p-8 border border-[var(--glass-border)] rounded-2xl bg-foreground/5 shadow-lg relative overflow-hidden group h-full w-full">
      <div className="absolute top-0 right-0 p-4 opacity-10 group-hover:opacity-20 transition-opacity">
        <Cloud className="w-32 h-32 text-[#4285F4]" />
      </div>

      <div className="relative z-10 flex flex-col gap-6 h-full">
        <div>
          <h2 className="text-subheading font-bold text-foreground flex items-center gap-2">
            <Cloud className="w-6 h-6 text-[#4285F4]" /> Google Drive
          </h2>
          <p className="text-muted mt-2">
            {t('campos.cloud.driveDescripcion', {defaultValue: 'Guarda tus archivos .fpp y .fpc automáticamente en la nube de Google para acceder a ellos desde cualquier dispositivo sin necesidad de descargarlos manualmente.'})}
          </p>
        </div>

        <div className="mt-auto flex flex-col gap-4">
          {/* Estado de conexión */}
          <div className="flex flex-col md:flex-row gap-4 items-center justify-between p-5 rounded-xl border bg-background/50 border-[var(--glass-border)]">
            <div className="flex items-center gap-4">
              <div className={`p-3 rounded-full ${caducada ? "bg-danger/20 text-danger" : isDriveConnected ? "bg-success/20 text-success" : "bg-muted/20 text-muted"}`}>
                {isDriveConnected && !caducada ? <CheckCircle2 className="w-6 h-6" /> : <CloudOff className="w-6 h-6" />}
              </div>
              <div>
                <p className="font-bold text-foreground">
                  {caducada ? t('campos.cloud.conexionCaducada', {defaultValue: 'Conexión caducada'}) : isDriveConnected ? t('campos.cloud.conectado', {defaultValue: 'Conectado'}) : t('campos.cloud.noConectado', {defaultValue: 'No conectado'})}
                </p>
                <p className="text-body text-muted">
                  {caducada ? t('campos.cloud.conexionCaducadaDesc', {defaultValue: 'Vuelve a conectar tu cuenta para seguir subiendo a Drive.'}) : isDriveConnected ? t('campos.cloud.sincronizandoCon', {email: driveUserEmail, defaultValue: 'Sincronizando con {{email}}'}) : t('campos.cloud.iniciaSesionGoogle', {defaultValue: 'Inicia sesión con tu cuenta de Google'})}
                </p>
              </div>
            </div>
            <div className="flex gap-2">
              {caducada && (
                <Button onClick={handleConnect} className="border bg-[#4285F4]/20 text-[#4285F4] hover:bg-[#4285F4]/30 border-[#4285F4]/30">
                  {t('botones.cloud.volverAConectar', {defaultValue: 'Volver a conectar'})}
                </Button>
              )}
              {isDriveConnected ? (
                <Button onClick={handleDisconnect} variant="ghost" className="text-danger hover:bg-danger/10">
                  {t('botones.cloud.desconectar', {defaultValue: 'Desconectar'})}
                </Button>
              ) : (
                <Button 
                  onClick={handleConnect} 
                  className={`border transition-all ${dataSource === 'demo' ? 'bg-muted/20 text-muted border-muted/30 cursor-not-allowed opacity-70' : 'bg-[#4285F4]/20 text-[#4285F4] hover:bg-[#4285F4]/30 border-[#4285F4]/30'}`}
                  title={dataSource === 'demo' ? t('botones.cloud.accionNoPermitidaDemo', {defaultValue: 'Acción no permitida en modo demo'}) : t('botones.cloud.conectarCuenta', {defaultValue: 'Conectar cuenta'})}
                >
                  {t('botones.cloud.conectarCuenta', {defaultValue: 'Conectar cuenta'})}
                </Button>
              )}
            </div>
          </div>

          {/* Auto-sync Switch */}
          <div className={`p-5 rounded-xl border transition-colors ${autoSyncDrive ? "border-success/40 bg-success/5" : "border-[var(--glass-border)] bg-background/50"} flex items-center justify-between`}>
            <div>
              <h3 className="font-bold text-foreground flex items-center gap-2">
                <RefreshCw className={`w-4 h-4 ${autoSyncDrive ? "text-success animate-spin-slow" : "text-muted"}`} />
                {t('campos.cloud.autoguardadoAutomaticoTitulo', {defaultValue: 'Autoguardado automático'})}
              </h3>
              <p className="text-body text-muted">
                {t('campos.cloud.autoguardadoAutomaticoDesc', {defaultValue: 'Sube automáticamente a Drive cada vez que pulses "Guardar" en la app.'})}
              </p>
            </div>
            <button
              onClick={toggleAutoSync}
              disabled={dataSource === 'demo'}
              className={`w-14 h-8 rounded-full p-1 transition-colors ${
                dataSource === 'demo' ? "bg-muted/20 cursor-not-allowed opacity-50" : autoSyncDrive ? "bg-success" : "bg-muted/30"
              }`}
              title={dataSource === 'demo' ? t('botones.cloud.accionNoPermitidaDemo', {defaultValue: 'Acción no permitida en modo demo'}) : ""}
            >
              <div className={`w-6 h-6 bg-white rounded-full shadow-md transform transition-transform ${autoSyncDrive ? "translate-x-6" : "translate-x-0"}`} />
            </button>
          </div>

          {/* Client ID: solo se pide si la app no trae el suyo (config/google.ts) */}
          {montado && !isDriveConnected && !clientIdDeLaApp() && (
            <div className="flex flex-col gap-3 p-5 rounded-xl border bg-background/50 border-[var(--glass-border)]">
              <h3 className="font-bold text-foreground flex items-center gap-2">
                <Key className="w-5 h-5 text-[#4285F4]" /> {t('campos.cloud.credencialesOAuthTitulo', {defaultValue: 'Credenciales OAuth'})}
              </h3>
              <p className="text-body text-muted">
                {t('campos.cloud.introduceClientIdPre', {defaultValue: 'Introduce el'})} <strong>Client ID</strong> {t('campos.cloud.introduceClientIdPost', {defaultValue: 'de tu proyecto de Google Cloud para autorizar la aplicación. Este dato se guarda en tu navegador de forma segura.'})}
              </p>
              {montado && isTauri() && (
                <p className="text-caption text-muted flex items-start gap-2 bg-background/50 rounded-lg p-3 border border-[var(--glass-border)]">
                  <Info className="w-4 h-4 shrink-0 mt-0.5" />
                  {t('campos.cloud.clientIdTauriHint', {defaultValue: 'En la app de escritorio (Tauri) necesitas un Client ID de tipo "Desktop app", distinto del que usas en el navegador — puedes registrarlo en el mismo proyecto de Google Cloud.'})}
                </p>
              )}
              <Input
                type="password"
                placeholder={t('campos.cloud.clientIdPlaceholder', {defaultValue: 'Ej: 123456789-abcde.apps.googleusercontent.com'})}
                value={googleClientId}
                onChange={(e) => setGoogleClientId(e.target.value)}
                className="font-mono text-body"
              />
            </div>
          )}
        </div>
      </div>
    </Card>
  );
}

