"use client";
import React, { useState } from "react";

type Props = Omit<React.InputHTMLAttributes<HTMLInputElement>, "onChange" | "value" | "type" | "min" | "max"> & {
  value?: number | null;
  onChange: (n: number) => void;
  min?: number;
  max?: number;
  /** Con 0 se ve la casilla vacía (matrices). */
  vacioSiCero?: boolean;
};

const aTexto = (n: number | null | undefined, vacioSiCero?: boolean) =>
  n == null || Number.isNaN(Number(n)) || (vacioSiCero && Number(n) === 0) ? "" : String(n).replace(".", ",");

/**
 * Número con decimales: admite coma y punto («1,32» y «1.32») y no deja salir del intervalo.
 * Con <input type="number"> el punto se perdía en un navegador en español, y la rueda del ratón cambiaba el valor.
 */
export function CampoDecimal({ value, onChange, min = 0, max, vacioSiCero, onBlur, ...resto }: Props) {
  const [borrador, setBorrador] = useState<string | null>(null);
  const limitar = (n: number) => Math.max(min, max == null ? n : Math.min(max, n));
  return (
    <input
      {...resto}
      type="text"
      inputMode="decimal"
      value={borrador ?? aTexto(value, vacioSiCero)}
      onChange={(e) => {
        const s = e.target.value.trim();
        if (!/^\d*[.,]?\d*$/.test(s)) return;
        setBorrador(s);
        onChange(limitar(Number(s.replace(",", ".")) || 0));
      }}
      onBlur={(e) => { setBorrador(null); onBlur?.(e); }}
    />
  );
}
