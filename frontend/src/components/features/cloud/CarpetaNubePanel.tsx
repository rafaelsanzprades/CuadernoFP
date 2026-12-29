"use client";

import { Card } from "@/components/ui/Card";
import { FolderSync, Info } from "lucide-react";
import { useTranslation } from "react-i18next";

/** App de escritorio: los ficheros son ficheros normales del equipo, así que la nube la pone el programa de Google
 *  Drive u OneDrive. No hay cuentas que conectar (Google exigiría llevar un «client secret» dentro del instalador). */
export function CarpetaNubePanel() {
  const { t } = useTranslation();
  const pasos = [
    t('campos.cloud.carpetaPaso1', {defaultValue: 'Instala Google Drive para ordenador, o usa OneDrive, que suele venir con Windows, e inicia sesión con tu cuenta.'}),
    t('campos.cloud.carpetaPaso2', {defaultValue: 'En Archivos › Datos, pulsa «Guardar como» (el icono de copiar, junto a «Guardar») en la programación y en el curso, y elige una carpeta de tu Google Drive u OneDrive.'}),
    t('campos.cloud.carpetaPaso3', {defaultValue: 'Trabaja como siempre: cada vez que se guarda un archivo, ese programa lo sube a tu nube.'}),
  ];
  return (
    <Card className="p-8 border border-[var(--glass-border)] rounded-2xl bg-foreground/5 shadow-lg w-full">
      <h2 className="text-subheading font-bold text-foreground flex items-center gap-2">
        <FolderSync className="w-6 h-6 text-success" /> {t('campos.cloud.carpetaTitulo', {defaultValue: 'Guarda en tu carpeta de Google Drive u OneDrive'})}
      </h2>
      <p className="text-muted mt-2">
        {t('campos.cloud.carpetaDescripcion', {defaultValue: 'En la app de escritorio no hace falta conectar ninguna cuenta: basta con guardar tus archivos en una carpeta que ya se suba sola.'})}
      </p>
      <ol className="list-decimal pl-6 mt-6 flex flex-col gap-3 text-foreground">
        {pasos.map((paso) => <li key={paso}>{paso}</li>)}
      </ol>
      <p className="text-body text-muted flex items-start gap-2 bg-background/50 rounded-lg p-4 mt-6 border border-[var(--glass-border)]">
        <Info className="w-4 h-4 shrink-0 mt-1" />
        {t('campos.cloud.carpetaAviso', {defaultValue: 'Antes de seguir en otro ordenador, espera a que termine de subir, y no abras el mismo archivo en dos equipos a la vez. Si contiene datos del alumnado, activa el cifrado en Inicio › Tu privacidad y usa solo una nube que permita tu centro.'})}
      </p>
    </Card>
  );
}
