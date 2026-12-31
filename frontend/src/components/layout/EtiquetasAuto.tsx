"use client";
import { useEffect } from "react";

const CONTROLES = "input:not([type=hidden]),select,textarea";
let contador = 0;

/** Enlaza cada <label> con su campo cuando el código no lo hace (label seguida de un campo, sin htmlFor). */
function enlazar(raiz: ParentNode) {
  raiz.querySelectorAll("label:not([for])").forEach((l) => {
    if (l.querySelector(CONTROLES)) return; // el campo va dentro de la etiqueta: ya está asociado
    // el campo puede venir justo detrás o tras un texto de ayuda (<p>) intercalado
    let campo: Element | null = null;
    let sig = l.nextElementSibling;
    for (let k = 0; k < 3 && sig && !campo; k++, sig = sig.nextElementSibling) {
      if (sig.matches(CONTROLES)) campo = sig;
      else {
        const dentro = sig.querySelectorAll(CONTROLES);
        if (dentro.length === 1) campo = dentro[0];
        else if (dentro.length > 1) break;
      }
    }
    if (!campo || campo.getAttribute("aria-label") || campo.getAttribute("aria-labelledby")) return;
    if (!campo.id) campo.id = `auto-campo-${++contador}`;
    if (!document.querySelector(`label[for="${CSS.escape(campo.id)}"]`)) l.setAttribute("for", campo.id);
  });
}

/** Campos dentro de una tabla sin etiqueta: se nombran con la cabecera de su columna y el rótulo de su fila. */
function nombrarCeldas(raiz: ParentNode) {
  raiz.querySelectorAll("td input:not([type=hidden]),td select,td textarea").forEach((c) => {
    if (c.getAttribute("aria-label") || c.getAttribute("aria-labelledby") || c.getAttribute("title")) return;
    if (c.id && document.querySelector(`label[for="${CSS.escape(c.id)}"]`)) return;
    if (c.closest("label")) return;
    const td = c.closest("td");
    const tabla = td?.closest("table");
    if (!td || !tabla) return;
    const cab = tabla.querySelectorAll("thead th")[(td as HTMLTableCellElement).cellIndex]?.textContent?.trim() || "";
    const primera = td.parentElement?.firstElementChild;
    const fila = primera && primera !== td ? (primera.textContent || "").trim().slice(0, 40) : "";
    const nombre = [cab, fila].filter(Boolean).join(" · ") || (c as HTMLInputElement).value || "";
    if (nombre) c.setAttribute("aria-label", nombre);
  });
}

export function EtiquetasAuto() {
  // La rueda del ratón cambiaba el número de la casilla activa al desplazar la página: ahora solo desplaza
  useEffect(() => {
    const alGirar = () => {
      const a = document.activeElement;
      if (a instanceof HTMLInputElement && a.type === "number") a.blur();
    };
    window.addEventListener("wheel", alGirar, { passive: true });
    return () => window.removeEventListener("wheel", alGirar);
  }, []);
  useEffect(() => {
    let pendiente = 0;
    const lanzar = () => {
      cancelAnimationFrame(pendiente);
      pendiente = requestAnimationFrame(() => { enlazar(document); nombrarCeldas(document); });
    };
    lanzar();
    const obs = new MutationObserver(lanzar);
    obs.observe(document.body, { childList: true, subtree: true });
    return () => { obs.disconnect(); cancelAnimationFrame(pendiente); };
  }, []);
  return null;
}
