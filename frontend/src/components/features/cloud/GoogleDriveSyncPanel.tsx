"use client";

import { useCallback, useEffect, useState } from "react";
import { useAppStore } from "@/store/useAppStore";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { AlertTriangle, BookOpen, CheckCircle2, Cloud, CloudOff, Key, RefreshCw, Users } from "lucide-react";
import toast from "react-hot-toast";
import { driveService, CARPETA_DRIVE, type ArchivoDrive } from "@/services/driveService";
import { abrirDeDrive, limpiarAvisoDrive, sustituirEnDrive } from "@/services/driveSync";
import { clientIdDeLaApp, clientIdGoogle } from "@/config/google";
import { useMounted } from "@/hooks/useMounted";
import { Input } from "@/components/ui/Input";
import { useTranslation } from "react-i18next";

export function GoogleDriveSyncPanel() {
  const montado = useMounted();
  const {
    isDriveConnected, driveUserEmail, googleClientId, dataSource, driveAviso, driveConflictos,
    setDriveConnected, setDriveUserEmail, setGoogleClientId, setDriveAviso, saveModuleData, saveCursoData
  } = useAppStore();
  const { t, i18n } = useTranslation();
  const caducada = montado && isDriveConnected && (driveAviso === 'sesion' || !driveService.tieneSesion());
  const activa = montado && isDriveConnected && !caducada;

  // null: sin leer todavía
  const [archivos, setArchivos] = useState<ArchivoDrive[] | null>(null);
  const [errorLista, setErrorLista] = useState(false);
  const [ocupado, setOcupado] = useState(false);

  const cargarLista = useCallback(async () => {
    const r = await driveService.listar();
    setErrorLista(r === 'error');
    if (r === 'sesion') setDriveAviso('sesion');
    if (typeof r !== 'string') setArchivos(r);
    return typeof r === 'string' ? null : r;
  }, [setDriveAviso]);

  // Al entrar en la pestaña con la cuenta ya conectada
  useEffect(() => {
    if (driveService.tieneSesion()) cargarLista();
  }, [cargarLista]);

  const handleConnect = async () => {
    const clientId = clientIdGoogle();
    if (!clientId) {
      toast.error(t('toasts.googleDrive.faltaClientId', {defaultValue: "Introduce tu Google Client ID primero."}));
      return;
    }

    toast.loading(t('toasts.googleDrive.conectando', {defaultValue: "Conectando con Google Drive..."}), { id: "drive-connect" });
    const result = await driveService.login(clientId, isDriveConnected ? driveUserEmail : null);
    if (!result.success) {
      toast.error(t('toasts.googleDrive.errorConectar', {defaultValue: "Fallo al conectar con Google Drive."}), { id: "drive-connect" });
      return;
    }

    setDriveUserEmail(result.email || t('campos.cloud.usuarioDrive', {defaultValue: 'Usuario de Drive'}));
    setDriveConnected(true);
    limpiarAvisoDrive();
    toast.success(t('toasts.googleDrive.conectado', {defaultValue: "Google Drive conectado correctamente."}), { id: "drive-connect" });
    // Se sube ya lo que esté abierto: puede haber cambios que no llegaron a Drive
    await saveModuleData();
    await saveCursoData();
    await cargarLista();
  };

  const handleDisconnect = () => {
    driveService.logout();
    setDriveConnected(false);
    setDriveUserEmail(null);
    setArchivos(null);
    limpiarAvisoDrive();
    toast(t('toasts.googleDrive.desconectado', {defaultValue: "Desconectado de Google Drive"}), { icon: "👋" });
  };

  const abrir = async (archivo: ArchivoDrive, confirmado = false) => {
    const s = useAppStore.getState();
    const hayAbierto = s.dataSource !== 'demo' && !!(/\.fpc$/i.test(archivo.name) ? s.cursoData : s.moduleData);
    if (hayAbierto && !confirmado && !window.confirm(t('campos.cloud.confirmarAbrir', {defaultValue: 'Sustituirá lo que tienes abierto. Si tienes cambios sin guardar, se perderán. ¿Continuar?'}))) return;
    setOcupado(true);
    const ok = await abrirDeDrive(archivo);
    setOcupado(false);
    if (ok) toast.success(t('toasts.googleDrive.archivoAbierto', {nombre: archivo.name, interpolation: {escapeValue: false}, defaultValue: "Abierto desde Google Drive: {{nombre}}"}));
    else toast.error(t('toasts.googleDrive.errorAbrir', {defaultValue: "No se pudo abrir el archivo de Google Drive."}));
  };

  const usarLaDeDrive = async (nombre: string) => {
    // Se vuelve a leer la lista: puede haber cambiado desde que se mostró
    const archivo = (await cargarLista())?.find((a) => a.name === nombre);
    if (archivo) await abrir(archivo, true);
    else toast.error(t('toasts.googleDrive.errorAbrir', {defaultValue: "No se pudo abrir el archivo de Google Drive."}));
  };

  const usarLaMia = async (nombre: string) => {
    setOcupado(true);
    await sustituirEnDrive(nombre);
    await cargarLista();
    setOcupado(false);
  };

  const fecha = (iso: string) => new Date(iso).toLocaleString(i18n.language === 'ba' || i18n.language === 'va' ? 'ca' : i18n.language, { dateStyle: 'medium', timeStyle: 'short' });
  const azul = "border bg-[#4285F4]/20 text-[#4285F4] hover:bg-[#4285F4]/30 border-[#4285F4]/30";

  return (
    <Card className="p-8 border border-[var(--glass-border)] rounded-2xl bg-foreground/5 shadow-lg w-full">
      <div className="flex flex-col gap-6">
      <div>
        <h2 className="text-subheading font-bold text-foreground flex items-center gap-2">
          <Cloud className="w-6 h-6 text-[#4285F4]" /> Google Drive
        </h2>
        <p className="text-muted mt-2">
          {t('campos.cloud.driveDescripcion', {carpeta: CARPETA_DRIVE, defaultValue: 'Conecta tu cuenta y listo: cada vez que se guarda tu trabajo, se sube a la carpeta «{{carpeta}}» de tu Drive, y puedes abrirlo desde cualquier ordenador. La app solo ve los archivos que guarda ella.'})}
        </p>
      </div>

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
            {activa && dataSource === 'demo' && (
              <p className="text-body text-muted">{t('campos.cloud.demoNoSube', {defaultValue: 'Los datos de ejemplo no se suben.'})}</p>
            )}
          </div>
        </div>
        <div className="flex gap-2">
          {(caducada || !isDriveConnected) && (
            <Button onClick={handleConnect} className={azul}>
              {caducada ? t('botones.cloud.volverAConectar', {defaultValue: 'Volver a conectar'}) : t('botones.cloud.conectarGoogle', {defaultValue: 'Conectar con Google'})}
            </Button>
          )}
          {isDriveConnected && (
            <Button onClick={handleDisconnect} variant="ghost" className="text-danger hover:bg-danger/10">
              {t('botones.cloud.desconectar', {defaultValue: 'Desconectar'})}
            </Button>
          )}
        </div>
      </div>

      {/* En Drive hay otra versión: decide el usuario, nunca se sustituye sola */}
      {activa && driveConflictos.map((nombre) => (
        <div key={nombre} role="alert" className="flex flex-col gap-3 p-5 rounded-xl border border-warning/40 bg-warning/10">
          <p className="font-bold text-foreground flex items-start gap-2 break-all">
            <AlertTriangle className="w-5 h-5 text-warning shrink-0" />
            {t('campos.cloud.conflictoTitulo', {nombre, interpolation: {escapeValue: false}, defaultValue: 'En Drive hay otra versión de «{{nombre}}»'})}
          </p>
          <p className="text-body text-muted">
            {t('campos.cloud.conflictoDesc', {defaultValue: 'Seguramente lo guardaste desde otro ordenador. No se ha cambiado nada: elige con cuál te quedas. La otra se sustituye.'})}
          </p>
          <div className="flex flex-wrap gap-2">
            <Button disabled={ocupado} onClick={() => usarLaDeDrive(nombre)} className={azul}>{t('botones.cloud.abrirLaDeDrive', {defaultValue: 'Abrir la de Drive'})}</Button>
            <Button disabled={ocupado} onClick={() => usarLaMia(nombre)} variant="ghost">{t('botones.cloud.subirLaMia', {defaultValue: 'Subir la que tengo abierta'})}</Button>
          </div>
        </div>
      ))}

      {/* Abrir desde Drive */}
      {activa && (
        <div className="flex flex-col gap-3 p-5 rounded-xl border bg-background/50 border-[var(--glass-border)]">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-bold text-foreground">{t('campos.cloud.tusArchivos', {defaultValue: 'Tus archivos en Drive'})}</h3>
            <Button variant="ghost" onClick={cargarLista} title={t('botones.cloud.actualizarLista', {defaultValue: 'Actualizar la lista'})} aria-label={t('botones.cloud.actualizarLista', {defaultValue: 'Actualizar la lista'})}>
              <RefreshCw className="w-4 h-4" />
            </Button>
          </div>
          {errorLista && <p className="text-body text-danger">{t('campos.cloud.errorLista', {defaultValue: 'No se ha podido leer la lista. Comprueba la conexión y vuelve a intentarlo.'})}</p>}
          {archivos?.length === 0 && <p className="text-body text-muted">{t('campos.cloud.sinArchivos', {defaultValue: 'Todavía no hay ninguno. Aparecerán aquí cuando guardes.'})}</p>}
          {!!archivos?.length && (
            <ul className="flex flex-col gap-2 max-h-96 overflow-y-auto">
              {archivos.map((a) => (
                <li key={a.id} className="flex items-center justify-between gap-3 p-3 rounded-lg bg-foreground/5">
                  <div className="flex items-center gap-3 min-w-0">
                    {/\.fpc$/i.test(a.name) ? <Users className="w-4 h-4 shrink-0 text-success" /> : <BookOpen className="w-4 h-4 shrink-0 text-[#4285F4]" />}
                    <div className="min-w-0">
                      <p className="text-body font-medium text-foreground break-all">{a.name}</p>
                      <p className="text-caption text-muted">{fecha(a.modifiedTime)}</p>
                    </div>
                  </div>
                  <Button disabled={ocupado} onClick={() => abrir(a)} variant="ghost" aria-label={`${t('botones.cloud.abrir', {defaultValue: 'Abrir'})} ${a.name}`}>{t('botones.cloud.abrir', {defaultValue: 'Abrir'})}</Button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {/* Client ID: solo se pide si la app no trae el suyo (config/google.ts) */}
      {montado && !isDriveConnected && !clientIdDeLaApp() && (
        <div className="flex flex-col gap-3 p-5 rounded-xl border bg-background/50 border-[var(--glass-border)]">
          <h3 className="font-bold text-foreground flex items-center gap-2">
            <Key className="w-5 h-5 text-[#4285F4]" /> {t('campos.cloud.credencialesOAuthTitulo', {defaultValue: 'Credenciales OAuth'})}
          </h3>
          <p className="text-body text-muted">
            {t('campos.cloud.introduceClientIdPre', {defaultValue: 'Introduce el'})} <strong>Client ID</strong> {t('campos.cloud.introduceClientIdPost', {defaultValue: 'de tu proyecto de Google Cloud para autorizar la aplicación. Este dato se guarda en tu navegador de forma segura.'})}
          </p>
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
    </Card>
  );
}
