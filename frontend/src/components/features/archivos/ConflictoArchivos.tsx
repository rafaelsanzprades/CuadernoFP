"use client";
import { useState } from "react";
import { AlertTriangle } from "lucide-react";
import toast from "react-hot-toast";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { resolverConflicto } from "@/services/proyecto";
import { useAppStore } from "@/store/useAppStore";

/** El archivo del equipo ha cambiado desde el último guardado (otro ordenador, Drive): se pregunta antes de pisar nada. */
export function ConflictoArchivos() {
  const { t } = useTranslation();
  const conflictos = useAppStore((s) => s.conflictosLocales);
  const pd = useAppStore((s) => s.pdFileSource.fileName);
  const curso = useAppStore((s) => s.cursoFileSource.fileName);
  const [ocupado, setOcupado] = useState(false);
  const d = conflictos[0];
  if (!d) return null;

  const elegir = async (cual: "equipo" | "navegador") => {
    setOcupado(true);
    if (await resolverConflicto(d, cual)) toast.success(t('toasts.proyecto.conflictoResuelto', { defaultValue: 'Hecho. Sigues con esa versión.' }));
    else toast.error(t('toasts.proyecto.error', { defaultValue: 'No se ha podido guardar. Puede que el archivo esté abierto en otro programa o que la carpeta ya no exista.' }));
    setOcupado(false);
  };

  return (
    <div className="fixed inset-0 z-[110] flex items-center justify-center p-4 bg-background/80 backdrop-blur-sm" role="dialog" aria-modal="true" aria-labelledby="conflicto-titulo">
      <Card className="w-full max-w-xl p-6 shadow-2xl border-[var(--glass-border)]">
        <h2 id="conflicto-titulo" className="text-subheading font-bold mb-3 flex items-center gap-2">
          <AlertTriangle className="w-5 h-5 text-warning" /> {t('campos.proyecto.conflictoTitulo', { defaultValue: 'Hay dos versiones distintas' })}
        </h2>
        <p className="text-body mb-2"><strong>{d === "programacion" ? pd : curso}</strong></p>
        <p className="text-body text-muted mb-5">
          {t('campos.proyecto.conflictoDesc', { defaultValue: 'El archivo de tu carpeta ha cambiado desde la última vez que cfp lo guardó, por ejemplo desde otro ordenador. ¿Con cuál sigues?' })}
        </p>
        <div className="flex flex-col gap-3">
          <Button disabled={ocupado} onClick={() => elegir("equipo")} className="justify-center">
            {t('botones.proyecto.usarEquipo', { defaultValue: 'La de la carpeta' })}
          </Button>
          <Button disabled={ocupado} variant="secondary" onClick={() => elegir("navegador")} className="justify-center">
            {t('botones.proyecto.usarNavegador', { defaultValue: 'La que tengo en pantalla (se guarda una copia de la otra)' })}
          </Button>
        </div>
      </Card>
    </div>
  );
}
