import React, { useId } from 'react';

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  helpText?: string;
}

export function Input({ label, helpText, className = '', id, ...props }: InputProps) {
  // la etiqueta y el campo se enlazan con id/htmlFor, para que los lectores de pantalla sepan qué campo es
  const idAuto = useId();
  const idCampo = id ?? idAuto;
  return (
    <div className="w-full">
      {label && <label htmlFor={idCampo} className="block text-body font-medium text-foreground/80 mb-1.5">{label}</label>}
      <input
        id={idCampo}
        className={`w-full bg-[var(--input-bg)] border border-[var(--glass-border)] rounded-lg px-3 py-2 text-foreground placeholder:text-muted/50 focus:outline-none focus:border-accent focus:ring-3 focus:ring-accent/15 transition-all text-body ${className}`}
        {...props}
      />
      {helpText && <p className="text-caption text-muted mt-1">{helpText}</p>}
    </div>
  );
}
