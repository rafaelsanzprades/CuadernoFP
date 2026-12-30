import { useCallback, useEffect, useState } from "react";
import { isTauri } from "@tauri-apps/api/core";
import toast from "react-hot-toast";
import { useTranslation } from "react-i18next";
import { useAppStore } from "@/store/useAppStore";
import { checkForUpdates, downloadAndInstallUpdate, type UpdateInfo } from "@/services/updater";

/** null: sin comprobar, o no se ha podido (sin conexión). Nunca se dice «Actualizado» sin saberlo. */
export type EstadoActualizacion = null | "al-dia" | UpdateInfo;

const VALE_MS = 30 * 60_000;
let ultima: { estado: EstadoActualizacion; cuando: number } | null = null;

/** Autoactualización de la app de escritorio. En la web no hace nada: se actualiza sola al recargar. */
export function useActualizacion({ alEntrar = false } = {}) {
  const { t } = useTranslation();
  const [estado, setEstado] = useState<EstadoActualizacion>(null);
  const [comprobando, setComprobando] = useState(false);
  const [instalando, setInstalando] = useState(false);

  const comprobar = useCallback(async () => {
    setComprobando(true);
    try {
      const nuevo = (await checkForUpdates()) ?? "al-dia";
      ultima = { estado: nuevo, cuando: Date.now() };
      setEstado(nuevo);
      return nuevo;
    } finally {
      setComprobando(false);
    }
  }, []);

  useEffect(() => {
    if (!alEntrar || !isTauri()) return;
    if (ultima && Date.now() - ultima.cuando < VALE_MS) setEstado(ultima.estado);
    else comprobar().catch((e) => console.warn("No se ha podido comprobar si hay actualizaciones", e));
  }, [alEntrar, comprobar]);

  /** Instalar cierra la app: antes se guarda, y si hay algo que aún no tiene fichero se avisa. */
  const instalar = useCallback(async () => {
    const s = useAppStore.getState();
    const sinFichero = s.dataSource !== "demo" &&
      ((!!s.moduleData && !s.pdFileSource.fileRef) || (!!s.cursoData && !s.cursoFileSource.fileRef));
    if (sinFichero && !window.confirm(t('campos.actualizaciones.confirmarSinGuardar', { defaultValue: 'Al actualizar, la aplicación se cierra y perderás lo que aún no has guardado en un archivo. ¿Continuar?' }))) return;
    setInstalando(true);
    try {
      const guardado = [await s.saveModuleData(), await s.saveCursoData()];
      const hacia = [!!s.moduleData && !!s.activeModuleId, !!s.cursoData && !!s.activeCursoId];
      if (guardado.some((ok, i) => hacia[i] && ok !== true)) {
        toast.error(t('campos.actualizaciones.errorGuardar', { defaultValue: 'No se ha podido guardar tu trabajo. Guárdalo antes de actualizar.' }));
        setInstalando(false);
        return;
      }
      toast.loading(t('campos.actualizaciones.descargando', { defaultValue: 'Descargando actualización...' }), { id: "update-install" });
      await downloadAndInstallUpdate();
      toast.success(t('campos.actualizaciones.instalada', { defaultValue: 'Actualización instalada, reiniciando...' }), { id: "update-install" });
    } catch (e) {
      console.error("Error instalando actualización", e);
      toast.error(t('campos.actualizaciones.errorInstalar', { defaultValue: 'No se pudo instalar la actualización.' }), { id: "update-install" });
      setInstalando(false);
    }
  }, [t]);

  return { estado, comprobando, instalando, comprobar, instalar };
}
