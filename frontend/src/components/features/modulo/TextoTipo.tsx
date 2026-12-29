"use client";
import { useRef } from "react";
import { PenLine } from "lucide-react";
import toast from "react-hot-toast";
import { useTranslation } from "react-i18next";
import { redactarTextoTipo, type Aviso, type DatosGrupo, type SeccionTexto } from "@/utils/textosTipo";

interface TextoTipoProps {
  seccion: SeccionTexto;
  seleccionados: string[];
  datos?: DatosGrupo;
}

/** Redacta el apartado a partir de las casillas marcadas. Cada pulsación alterna entre dos redacciones; nunca pisa sin preguntar lo escrito a mano. */
export function BotonTextoTipo({ seccion, seleccionados, datos, valor, onTexto }: TextoTipoProps & { valor: string; onTexto: (texto: string) => void }) {
  const { t } = useTranslation();
  const ultimo = useRef("");

  const redactar = () => {
    const primera = redactarTextoTipo(seccion, seleccionados, 0, datos).texto;
    if (!primera) {
      toast.error(t('toasts.textoTipo.sinCasillas', {defaultValue: "Marca antes alguna casilla: el texto sale de ellas."}));
      return;
    }
    const texto = valor === primera ? redactarTextoTipo(seccion, seleccionados, 1, datos).texto : primera;
    const escritoAMano = valor.trim() !== "" && valor !== ultimo.current && valor !== redactarTextoTipo(seccion, seleccionados, 1, datos).texto && valor !== primera;
    if (escritoAMano && !window.confirm(t('campos.contexto.confirmarTextoTipo', {defaultValue: "Ya hay un texto escrito. ¿Lo cambio por el texto tipo?"}))) return;
    ultimo.current = texto;
    onTexto(texto);
    toast.success(t('toasts.textoTipo.redactado', {defaultValue: "Texto redactado. Revísalo y adáptalo a tu centro."}));
  };

  return (
    <button
      type="button"
      onClick={redactar}
      className="flex items-center gap-1.5 text-caption font-semibold text-accent hover:text-accent/80 transition-colors"
    >
      <PenLine className="w-3.5 h-3.5" aria-hidden="true" />
      {t('botones.contexto.redactarTexto', {defaultValue: 'Redactar texto'})}
    </button>
  );
}

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');

/** Avisa de lo que falta por marcar y de lo que se contradice, antes de redactar. */
export function AvisosTextoTipo({ seccion, seleccionados, datos }: TextoTipoProps) {
  const { t } = useTranslation();
  const { sinMarcar, avisos } = redactarTextoTipo(seccion, seleccionados, 0, datos);
  const mensaje = (a: Aviso) =>
    a.tipo === "contradiccion" ? t('campos.contexto.avisoContradiccion', {opciones: a.opciones.join(" / "), defaultValue: 'Se contradicen: {{opciones}}. Esa frase no se redacta hasta que dejes una.'})
    : a.tipo === "edades" ? t('campos.contexto.avisoEdades', {n: a.n, defaultValue: 'Faltan {{n}} edades en Matrícula: no se pone la edad media.'})
    : a.tipo === "sinRepetidores" ? t('campos.contexto.avisoSinRepetidores', {defaultValue: 'Has marcado repetidores, pero en Matrícula no consta ninguno.'})
    : t('campos.contexto.avisoSinAlumnado', {defaultValue: 'No hay alumnado en Matrícula: el texto sale solo de las casillas.'});
  if (sinMarcar.length === 0 && avisos.length === 0) return null;
  return (
    <ul className="mt-2 space-y-1 text-caption">
      {avisos.map((a, i) => <li key={i} className="text-warning">{mensaje(a)}</li>)}
      {sinMarcar.length > 0 && (
        <li className="text-muted">
          {t('campos.contexto.avisoSinMarcar', {grupos: sinMarcar.map((g) => t(`checks.contexto.grupo_${slug(g)}`, {defaultValue: g})).join(", "), defaultValue: 'Sin marcar: {{grupos}}.'})}
        </li>
      )}
    </ul>
  );
}
