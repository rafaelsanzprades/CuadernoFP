"use client";
import { ArrowDown, ArrowUp, Paperclip, Plus, Trash2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/Button";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { TextoLargo } from "@/components/ui/TextoLargo";
import { useAppStore } from "@/store/useAppStore";
import { siguienteId } from "@/utils/siguienteId";

type Anexo = { id: string; titulo?: string; texto?: string };

/** Anexos que escribe el docente: salen al final de PD= y de PD+, detrás de las rúbricas y en este orden. */
export function AnexosBloque() {
  const { t } = useTranslation();
  const { moduleData, updateModuleData } = useAppStore();
  const anexos: Anexo[] = moduleData?.df_anexos || [];
  // Se lee lo último guardado: el título y el texto pueden cambiar a la vez
  const cambiar = (f: (a: Anexo[]) => Anexo[]) => updateModuleData("df_anexos", f(useAppStore.getState().moduleData?.df_anexos || []));
  const poner = (id: string, campo: "titulo" | "texto", valor: string) => cambiar((L) => L.map((a) => (a.id === id ? { ...a, [campo]: valor } : a)));
  const mover = (i: number, d: number) => cambiar((L) => {
    const r = [...L];
    [r[i], r[i + d]] = [r[i + d], r[i]];
    return r;
  });
  const quitar = (a: Anexo) => {
    if ((a.titulo || a.texto) && !window.confirm(t('toasts.contexto.confirmarQuitarAnexo', { defaultValue: '¿Quitar este anexo y su texto?' }))) return;
    cambiar((L) => L.filter((x) => x.id !== a.id));
  };

  return (
    <div className="space-y-3">
      <SectionHeading id="contexto-anexos" icon={Paperclip} scrollMt="260px">
        {t('campos.contexto.anexosTitulo', { defaultValue: 'Anexos' })}
      </SectionHeading>
      <div className="glass-card p-6 border-t-4 border-t-slate-500 space-y-5">
        <p className="text-caption text-muted">{t('campos.contexto.anexosDesc', { defaultValue: 'Salen al final de PD= y de PD+, detrás de las rúbricas. Puedes pegar tablas de Word o de Excel. No pongas datos personales del alumnado.' })}</p>
        {anexos.map((a, i) => (
          <div key={a.id} className="space-y-2 p-4 rounded-lg border border-[var(--glass-border)]" data-anexo={a.id}>
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={a.titulo || ""}
                onChange={(e) => poner(a.id, "titulo", e.target.value)}
                aria-label={t('campos.contexto.anexoTituloCampo', { defaultValue: 'Título del anexo' })}
                placeholder={t('placeholders.contexto.anexoTitulo', { defaultValue: 'Ej. Anexo A. Ficha de prácticas' })}
                className="flex-1 min-w-0 bg-foreground/15 border border-[var(--glass-border)] rounded-lg p-2 text-body text-foreground focus:border-info focus:outline-none"
              />
              <Button variant="ghost" size="sm" disabled={i === 0} onClick={() => mover(i, -1)} aria-label={t('botones.contexto.subirAnexo', { defaultValue: 'Subir el anexo' })}><ArrowUp className="w-4 h-4" /></Button>
              <Button variant="ghost" size="sm" disabled={i === anexos.length - 1} onClick={() => mover(i, 1)} aria-label={t('botones.contexto.bajarAnexo', { defaultValue: 'Bajar el anexo' })}><ArrowDown className="w-4 h-4" /></Button>
              <Button variant="ghost" size="sm" onClick={() => quitar(a)} aria-label={t('botones.contexto.quitarAnexo', { defaultValue: 'Quitar el anexo' })}><Trash2 className="w-4 h-4" /></Button>
            </div>
            <TextoLargo
              value={a.texto || ""}
              onChange={(e) => poner(a.id, "texto", e.target.value)}
              aria-label={t('campos.contexto.anexoTextoCampo', { defaultValue: 'Texto del anexo' })}
              placeholder={t('placeholders.contexto.anexoTexto', { defaultValue: 'Escribe o pega aquí el contenido del anexo...' })}
              className="w-full min-h-[160px] p-3 rounded-lg bg-foreground/15 border border-[var(--glass-border)] text-body text-foreground resize-y focus:border-info focus:outline-none"
            />
          </div>
        ))}
        <Button variant="secondary" onClick={() => cambiar((L) => [...L, { id: siguienteId("ANX", L, "id"), titulo: "", texto: "" }])} className="gap-2">
          <Plus className="w-4 h-4" /> {t('botones.contexto.anadirAnexo', { defaultValue: 'Añadir un anexo' })}
        </Button>
      </div>
    </div>
  );
}
