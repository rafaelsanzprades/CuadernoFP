"use client";
import { BookOpen } from "lucide-react";
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { useTranslation } from "react-i18next";
import { urlManual } from "@/utils/manualEnlaces";

/** Evento con el que TabSync avisa de la pestaña activa (la URL se reescribe sin navegar). */
export const EVENTO_TAB = "cfp:tab";

/** Enlace al capítulo del manual (rafaelsanzprades.es) de la pantalla y pestaña abiertas. */
export function EnlaceManual() {
  const pathname = usePathname();
  const { t } = useTranslation();
  const [tab, setTab] = useState<string | null>(null);

  useEffect(() => {
    setTab(new URLSearchParams(window.location.search).get("tab"));
    const alCambiar = (e: Event) => setTab((e as CustomEvent<string>).detail ?? null);
    window.addEventListener(EVENTO_TAB, alCambiar);
    return () => window.removeEventListener(EVENTO_TAB, alCambiar);
  }, [pathname]);

  const url = urlManual(pathname.replace(/^\//, ""), tab);
  if (!url) return null;
  const texto = t("header.manualPantalla", { defaultValue: "Manual de esta pantalla" }) as string;
  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      className="p-1.5 rounded-md text-muted hover:text-foreground hover:bg-foreground/10 transition-colors"
      title={t("header.manualPantallaTitulo", { defaultValue: "Manual de la pantalla (se abre en rafaelsanzprades.es)" }) as string}
      aria-label={texto}
    >
      <BookOpen className="w-4 h-4" />
    </a>
  );
}
