import { TextoLargo } from "@/components/ui/TextoLargo";
import React from 'react';
import { useAppStore } from '@/store/useAppStore';
import type { ModuleData } from '@/types';
import { useTranslation } from 'react-i18next';

interface NarrativeFieldProps {
  id: keyof ModuleData; // the key in moduleData (textos_pd_* fields belong to Programación)
  title: string;
  description: string;
}

export function NarrativeField({ id, title, description }: NarrativeFieldProps) {
  const { t } = useTranslation();
  const { moduleData, updateModuleData } = useAppStore();
  const value = moduleData?.[id] || '';

  const handleChange = (e: { target: { value: string } }) => {
    updateModuleData(id, e.target.value);
  };

  return (
    <div className="flex flex-col gap-2">
      <div>
        <h3 id={`narrativa-${id}`} className="text-body font-semibold text-foreground">{title}</h3>
        <p className="text-caption text-muted mt-0.5">{description}</p>
      </div>
      <TextoLargo
        aria-labelledby={`narrativa-${id}`}
        value={value as string}
        onChange={handleChange}
        className="w-full min-h-[160px] p-4 rounded-md bg-foreground/15 border border-[var(--glass-border)] text-body resize-y focus:outline-none focus:border-info text-foreground"
        placeholder={t('placeholders.comun.escribeSobre', {tema: title.toLowerCase(), defaultValue: `Escribe aquí sobre: ${title.toLowerCase()}...`})}
      />
    </div>
  );
}
