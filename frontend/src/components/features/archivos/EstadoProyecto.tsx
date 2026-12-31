"use client";
import { AlertTriangle, CloudOff, Cloud, HardDrive, Hourglass, Link2Off, Save } from "lucide-react";
import Link from "next/link";
import { useTranslation } from "react-i18next";
import { estadoGuardado } from "@/services/proyecto";
import { useAppStore } from "@/store/useAppStore";

const hora = (ms: number) => new Date(ms).toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" });

/** Cómo está lo que hay abierto: se dice lo mismo en la barra lateral y en Archivos, y nunca «Guardado» si no lo está. */
export function EstadoProyecto({ enlazar = false }: { enlazar?: boolean }) {
  const { t } = useTranslation();
  const s = useAppStore();
  const estado = estadoGuardado(s);
  const ico = "w-3.5 h-3.5 shrink-0";

  if (estado === "demo" || estado === "nada") return null;
  const aArchivos = (texto: string, clase: string) => enlazar
    ? <Link href="/archivos?tab=datos" className={`${clase} underline`}>{texto}</Link>
    : <span className={clase}>{texto}</span>;

  if (estado === "reconectar") return <><Link2Off className={`${ico} text-warning`} />{aArchivos(t('campos.proyecto.estadoReconectar', { defaultValue: 'Pulsa «Continuar»' }), "text-warning")}</>;
  if (estado === "sin-archivo") return <><AlertTriangle className={`${ico} text-warning`} />{aArchivos(t('campos.proyecto.estadoSinArchivo', { defaultValue: 'Sin guardar en tu equipo' }), "text-warning")}</>;
  if (s.syncStatus === "saving" || s.syncStatus === "unsaved") return <><Hourglass className={`${ico} text-warning`} /><span className="text-warning">{t('header.guardando', { defaultValue: 'Guardando...' })}</span></>;
  if (s.driveAviso) return <><CloudOff className={`${ico} text-danger`} /><Link href="/archivos?tab=nube" className="text-danger underline">{t('header.sinSubirDrive', { defaultValue: 'Sin subir a Drive' })}</Link></>;
  if (s.syncStatus === "error") return <><AlertTriangle className={`${ico} text-danger`} />{aArchivos(t('campos.proyecto.estadoError', { defaultValue: 'No se ha podido guardar' }), "text-danger")}</>;
  if (s.guardadoEn) return <><Save className={`${ico} text-success`} /><span className="text-success">{t('campos.proyecto.estadoGuardado', { hora: hora(s.guardadoEn), defaultValue: 'Guardado a las {{hora}}' })}</span></>;
  return estado === "drive"
    ? <><Cloud className={`${ico} text-muted`} /><span>{t('campos.proyecto.estadoDrive', { defaultValue: 'Se guarda en Drive' })}</span></>
    : <><HardDrive className={`${ico} text-muted`} /><span>{t('campos.proyecto.estadoEquipo', { defaultValue: 'Se guarda en tu carpeta' })}</span></>;
}
