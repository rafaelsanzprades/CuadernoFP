"use client";

import React, { ReactNode, useEffect } from "react";
import { I18nextProvider } from "react-i18next";
import i18n from "./index";

// Los códigos internos «ba» (balear) y «va» (valenciano) no son etiquetas de idioma válidas: «ba» es el baskir en ISO 639-1
// y «va» no existe. Al <html lang> va una etiqueta BCP 47 correcta para que los lectores de pantalla pronuncien bien.
const LANG_HTML: Record<string, string> = { ba: "ca", va: "ca-valencia" };

export function I18nProvider({ children }: { children: ReactNode }) {
  useEffect(() => {
    const syncHtmlLang = (lng: string) => {
      document.documentElement.lang = LANG_HTML[lng] ?? lng;
    };
    syncHtmlLang(i18n.language);
    i18n.on("languageChanged", syncHtmlLang);
    return () => {
      i18n.off("languageChanged", syncHtmlLang);
    };
  }, []);

  return <I18nextProvider i18n={i18n}>{children}</I18nextProvider>;
}
