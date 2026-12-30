"use client";

import { CheckCircle2, Download } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useActualizacion } from "@/hooks/useActualizacion";

/** Cartel de Inicio en la app de escritorio: amarillo si hay versión nueva, verde si está al día. Si no se sabe, no sale. */
export function AvisoActualizacion() {
  const { t } = useTranslation();
  const { estado, instalando, instalar } = useActualizacion({ alEntrar: true });
  const caja = "inline-flex items-center gap-2 px-4 py-1.5 rounded-lg border text-body font-bold whitespace-nowrap";

  if (!estado) return null;
  if (estado === "al-dia") {
    return (
      <span role="status" className={`${caja} bg-success/15 border-success/40 text-success`}>
        <CheckCircle2 className="w-4 h-4 shrink-0" /> {t('campos.actualizaciones.actualizado', { defaultValue: 'Actualizado' })}
      </span>
    );
  }
  return (
    <button
      type="button"
      onClick={instalar}
      disabled={instalando}
      title={t('campos.actualizaciones.descargarAyuda', { version: estado.version, defaultValue: 'Versión {{version}}. Se instala y la aplicación se cierra para terminar.' })}
      className={`${caja} bg-yellow-400 border-yellow-500 text-black hover:bg-yellow-300 disabled:opacity-60 transition-colors`}
    >
      <Download className="w-4 h-4 shrink-0" />
      {instalando ? t('campos.actualizaciones.instalando', { defaultValue: 'Instalando...' }) : t('campos.actualizaciones.descargarBoton', { defaultValue: 'Descargar actualización' })}
    </button>
  );
}
