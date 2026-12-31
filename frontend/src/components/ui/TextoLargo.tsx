"use client";
import React, { useEffect, useRef, useState } from "react";
import { registrarTextoPendiente } from "@/utils/textosPendientes";

type Props = Omit<React.TextareaHTMLAttributes<HTMLTextAreaElement>, "onChange" | "value"> & {
  value?: string | null;
  onChange: (e: { target: { value: string } }) => void;
};

const ESPERA_MS = 300;

/**
 * Sustituye a <textarea> en los textos de la programación y del curso. Lo tecleado se ve al momento, pero solo pasa al
 * almacén al hacer una pausa, al salir del cuadro o al guardar. Antes, cada tecla rehacía la página entera: al escribir
 * rápido se perdían letras y React paraba la página (error 185).
 */
export function TextoLargo({ value, onChange, onBlur, ...resto }: Props) {
  const externo = value ?? "";
  const [texto, setTexto] = useState(externo);
  const ultimoConocido = useRef(externo); // lo último que se envió al almacén o llegó de él
  const actual = useRef(externo);
  const reloj = useRef<ReturnType<typeof setTimeout> | null>(null);
  const alCambiar = useRef(onChange);
  useEffect(() => { alCambiar.current = onChange; });

  const volcar = useRef(() => {
    if (reloj.current) { clearTimeout(reloj.current); reloj.current = null; }
    if (actual.current === ultimoConocido.current) return;
    ultimoConocido.current = actual.current;
    alCambiar.current({ target: { value: actual.current } });
  });

  // Cambios que no vienen de este cuadro: deshacer, abrir otro archivo, «Redactar»...
  useEffect(() => {
    if (externo === ultimoConocido.current) return;
    if (reloj.current) { clearTimeout(reloj.current); reloj.current = null; }
    ultimoConocido.current = externo;
    actual.current = externo;
    setTexto(externo);
  }, [externo]);

  useEffect(() => {
    const volcarAhora = volcar.current;
    const quitar = registrarTextoPendiente(volcarAhora);
    window.addEventListener("pagehide", volcarAhora);
    return () => {
      volcarAhora();
      quitar();
      window.removeEventListener("pagehide", volcarAhora);
    };
  }, []);

  return (
    <textarea
      {...resto}
      value={texto}
      onChange={(e) => {
        actual.current = e.target.value;
        setTexto(e.target.value);
        if (reloj.current) clearTimeout(reloj.current);
        reloj.current = setTimeout(volcar.current, ESPERA_MS);
      }}
      onBlur={(e) => { volcar.current(); onBlur?.(e); }}
    />
  );
}
