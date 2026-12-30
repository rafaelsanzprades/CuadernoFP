"use client";
import { Download, RefreshCw, CheckCircle2 } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { isTauri } from "@tauri-apps/api/core";
import { useActualizacion } from "@/hooks/useActualizacion";
import toast from "react-hot-toast";
import { useTranslation } from "react-i18next";

// Autoactualización (Fase 9 del plan Tauri) -- solo tiene sentido dentro de
// la app de escritorio empaquetada, nunca en la web app (no hay nada que
// "actualizar" en una pestaña de navegador). No se muestra nada fuera de
// Tauri.
export function UpdateChecker() {
  const { t } = useTranslation();
  const { estado, comprobando: checking, instalando: installing, comprobar, instalar: handleInstall } = useActualizacion();
  const update = estado && estado !== "al-dia" ? estado : null;
  const checked = estado !== null;

  if (!isTauri()) return null;

  const handleCheck = async () => {
    try {
      if ((await comprobar()) === "al-dia") {
        toast.success(t('campos.actualizaciones.yaAlDia', { defaultValue: 'Ya tienes la última versión.' }));
      }
    } catch (e) {
      console.error("Error comprobando actualizaciones", e);
      toast.error(t('campos.actualizaciones.errorComprobar', { defaultValue: 'No se pudo comprobar si hay actualizaciones.' }));
    }
  };

  return (
    <Card className="p-6 border border-[var(--glass-border)] bg-[var(--glass-bg)] flex flex-col md:flex-row md:items-center justify-between gap-4">
      <div className="flex items-center gap-3">
        <div className={`p-2 rounded-full ${update ? "bg-accent/20 text-accent" : "bg-muted/20 text-muted"}`}>
          {update ? <Download className="w-5 h-5" /> : <CheckCircle2 className="w-5 h-5" />}
        </div>
        <div>
          <p className="font-bold text-foreground">
            {update
              ? t('campos.actualizaciones.disponibleTitulo', { version: update.version, defaultValue: 'Versión {{version}} disponible' })
              : t('campos.actualizaciones.titulo', { defaultValue: 'Actualizaciones' })}
          </p>
          <p className="text-body text-muted">
            {update
              ? t('campos.actualizaciones.disponibleDesc', { defaultValue: 'Hay una nueva versión de Cuaderno FP lista para instalar.' })
              : checked
              ? t('campos.actualizaciones.yaAlDia', { defaultValue: 'Ya tienes la última versión.' })
              : t('campos.actualizaciones.desc', { defaultValue: 'Comprueba si hay una versión más reciente de la app.' })}
          </p>
        </div>
      </div>
      {update ? (
        <Button onClick={handleInstall} disabled={installing} className="gap-2 bg-accent/10 text-accent border border-accent/30 hover:bg-accent/20">
          <Download className="w-4 h-4" /> {installing ? t('campos.actualizaciones.instalando', { defaultValue: 'Instalando...' }) : t('campos.actualizaciones.instalarBoton', { defaultValue: 'Instalar y reiniciar' })}
        </Button>
      ) : (
        <Button onClick={handleCheck} disabled={checking} variant="ghost" className="gap-2">
          <RefreshCw className={`w-4 h-4 ${checking ? "animate-spin" : ""}`} /> {checking ? t('campos.actualizaciones.comprobando', { defaultValue: 'Comprobando...' }) : t('campos.actualizaciones.comprobarBoton', { defaultValue: 'Buscar actualizaciones' })}
        </Button>
      )}
    </Card>
  );
}
