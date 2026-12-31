"use client";
import { Menu, AlertTriangle } from "lucide-react";
import { useState, useEffect, useRef, useCallback } from "react";
import { useAppStore, useTemporalStore } from "@/store/useAppStore";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useTheme } from "next-themes";
import toast from "react-hot-toast";
import { navGroups } from "@/config/navigation";
import { getAcronym } from "@/utils/catalogFormat";
import { showRichToast } from "@/utils/toast";
import { useTranslation } from "react-i18next";
import { driveService } from "@/services/driveService";
import { estadoGuardado, guardarProyecto, reconectarAlAbrir } from "@/services/proyecto";
import { avisarGuardado } from "@/components/features/archivos/avisosProyecto";
import { ConflictoArchivos } from "@/components/features/archivos/ConflictoArchivos";
import { isTauri } from "@tauri-apps/api/core";


/** Guardar sube el número de versión: ese cambio no se anuncia como «Guardando…». */
const soloCambiaVersion = (a: any, b: any) => a === b || (!!a && !!b &&
  [...new Set([...Object.keys(a), ...Object.keys(b)])].every((k) => k === '__version__' || a[k] === b[k]));

export default function Header({ title, breadcrumbSuffix }: { title?: React.ReactNode; breadcrumbSuffix?: React.ReactNode }) {
  const { activeModuleId, activeCursoId, moduleData, cursoData, pdFileSource, cursoFileSource, saveModuleData, saveCursoData, toggleSidebar, isDriveConnected, setDriveAviso } = useAppStore();
  const [isSaving, setIsSaving] = useState(false);
  const pathname = usePathname();
  const router = useRouter();
  const { t } = useTranslation();
  const saveTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const cursoSaveTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const initialLoadRef = useRef<boolean>(true);
  const lastSavedModuleDataRef = useRef<any>(null);
  const lastSavedCursoDataRef = useRef<any>(null);

  const pastStatesLength = useTemporalStore((state) => state.pastStates.length);
  const futureStatesLength = useTemporalStore((state) => state.futureStates.length);
  const undo = useTemporalStore((state) => state.undo);
  const redo = useTemporalStore((state) => state.redo);

  const { theme, setTheme } = useTheme();

  let currentItem = "";
  if (pathname === '/inicio') {
    currentItem = t('nav.inicio', {defaultValue: 'Inicio'});
  } else if (pathname === '/ayuda') {
    currentItem = t('nav.ayuda', {defaultValue: 'Ayuda'});
  } else {
    for (const group of navGroups) {
      const found = group.items.find(item => item.href === pathname);
      if (found) {
        currentItem = t('nav.' + found.href.replace('/', ''), { defaultValue: found.label }) as string;
        break;
      }
    }
  }


  // Título de la pestaña del navegador por pantalla (la app es de una sola página y todas compartían el mismo)
  useEffect(() => {
    const base = '/' + (pathname.split('/')[1] || '');
    const item = navGroups.flatMap(g => g.items).find(i => i.href.split('?')[0] === base);
    const nombre = item ? (t('nav.' + base.replace('/', ''), { defaultValue: item.label }) as string) : currentItem;
    if (!nombre) return;
    const titulo = nombre + ' · Cuaderno FP';
    document.title = titulo;
    // Next vuelve a poner el título general al terminar de hidratar: se vigila unos segundos
    const tituloEl = document.querySelector('title');
    if (!tituloEl) return;
    const vigia = new MutationObserver(() => { if (document.title !== titulo) document.title = titulo; });
    vigia.observe(tituloEl, { childList: true, characterData: true, subtree: true });
    const fin = setTimeout(() => vigia.disconnect(), 5000);
    return () => { clearTimeout(fin); vigia.disconnect(); };
  }, [pathname, currentItem, t]);

  // En la web la conexión con Drive no sobrevive a una recarga: se señala ya, sin esperar a que falle un guardado
  useEffect(() => {
    if (isDriveConnected && !isTauri() && !driveService.tieneSesion()) setDriveAviso('sesion');
  }, [isDriveConnected, setDriveAviso]);

  // Al volver a cfp: recuperar los archivos con los que se estaba trabajando (o avisar de que hace falta un clic)
  useEffect(() => {
    const ir = () => { reconectarAlAbrir().catch((e) => console.error(e)); };
    if (useAppStore.persist.hasHydrated()) ir();
    return useAppStore.persist.onFinishHydration(ir);
  }, []);

  // Autosave Effect for moduleData
  useEffect(() => {
    if (initialLoadRef.current) {
      initialLoadRef.current = false;
      lastSavedModuleDataRef.current = moduleData;
      return;
    }

    if (!moduleData || !activeModuleId) return;
    
    // Skip save if the data reference hasn't changed (e.g. during Fast Refresh)
    if (moduleData === lastSavedModuleDataRef.current) return;
    const cambio = !soloCambiaVersion(moduleData, lastSavedModuleDataRef.current);

    if (saveTimeoutRef.current) {
      clearTimeout(saveTimeoutRef.current);
    }

    lastSavedModuleDataRef.current = moduleData;

    if (cambio && ['equipo', 'drive'].includes(estadoGuardado(useAppStore.getState()))) useAppStore.getState().setSyncStatus('unsaved');
    saveTimeoutRef.current = setTimeout(async () => {
      await saveModuleData();
      // Update ref to the newly saved data so it doesn't trigger another save loop
      lastSavedModuleDataRef.current = useAppStore.getState().moduleData;
    }, 3000);

    return () => {
      if (saveTimeoutRef.current) clearTimeout(saveTimeoutRef.current);
    };
  }, [moduleData, activeModuleId, saveModuleData]);

  // Autosave Effect for cursoData
  useEffect(() => {
    if (!cursoData || !activeCursoId) {
      lastSavedCursoDataRef.current = cursoData;
      return;
    }

    if (cursoData === lastSavedCursoDataRef.current) return;
    const cambio = !soloCambiaVersion(cursoData, lastSavedCursoDataRef.current);

    if (cursoSaveTimeoutRef.current) {
      clearTimeout(cursoSaveTimeoutRef.current);
    }

    lastSavedCursoDataRef.current = cursoData;

    if (cambio && ['equipo', 'drive'].includes(estadoGuardado(useAppStore.getState()))) useAppStore.getState().setSyncStatus('unsaved');
    cursoSaveTimeoutRef.current = setTimeout(async () => {
      await saveCursoData();
      // Update ref to the newly saved data so it doesn't trigger another save loop
      lastSavedCursoDataRef.current = useAppStore.getState().cursoData;
    }, 3000);

    return () => {
      if (cursoSaveTimeoutRef.current) clearTimeout(cursoSaveTimeoutRef.current);
    };
  }, [cursoData, activeCursoId, saveCursoData]);

  const handleSave = useCallback(async () => {
    setIsSaving(true);
    avisarGuardado(await guardarProyecto(), t);
    setIsSaving(false);
  }, [t]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 's') {
        e.preventDefault();
        handleSave();
      } else if ((e.ctrlKey || e.metaKey) && e.key === 'z') {
        if (e.shiftKey) {
          if (futureStatesLength > 0) redo();
        } else {
          if (pastStatesLength > 0) undo();
        }
      } else if ((e.ctrlKey || e.metaKey) && e.key === 'y') {
        if (futureStatesLength > 0) redo();
      } else if ((e.ctrlKey || e.metaKey) && e.key === '/') {
        e.preventDefault();
        // Navigate to help
        router.push('/inicio');
      } else if ((e.ctrlKey || e.metaKey) && e.key === 'k') {
        e.preventDefault();
        // Toggle command palette (placeholder)
        toast(t('toasts.header.paletaNoImplementada', {defaultValue: "Paleta de comandos no implementada todavía."}));
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [undo, redo, pastStatesLength, futureStatesLength, handleSave]);

  let friendlyModuleName = t('campos.header.creaOAbreProgramacion', {defaultValue: 'Crea o abre una programación'});
  if (activeModuleId) {
    const code = activeModuleId.split('-')[0];
    if (moduleData && moduleData.info_modulo) {
      const { codigo, nombre, titulo_codigo, titulo_fp } = moduleData.info_modulo;
      const actualCode = codigo || code;
      
      let degreeCode = actualCode;
      if (titulo_codigo) {
        degreeCode = titulo_codigo;
      } else if (titulo_fp) {
        const lowerCiclo = titulo_fp.toLowerCase();
        const firstWord = titulo_fp.split(' ')[0];
        if (/^[A-Z]{2,4}\d{2,3}$/i.test(firstWord) || /^[A-Z]+-\d+$/i.test(firstWord)) {
          degreeCode = firstWord;
        } else if (lowerCiclo.includes("superior")) {
          degreeCode = "GS";
        } else if (lowerCiclo.includes("básico") || lowerCiclo.includes("basico") || lowerCiclo.includes("profesional")) {
          degreeCode = "GB";
        } else if (lowerCiclo.includes("técnico") || lowerCiclo.includes("tecnico")) {
          degreeCode = "GM";
        } else {
          degreeCode = firstWord;
        }
      }
      
      const acronym = (nombre && getAcronym(nombre)) || nombre;
      friendlyModuleName = `P - ${degreeCode} - ${actualCode} - ${acronym || t('campos.archivos.programacionFallback', {defaultValue: 'Programación'})}`;
    } else {
      const namePart = activeModuleId.replace('-pd', '').toUpperCase();
      friendlyModuleName = `P - ${namePart}`;
    }
  }

  let friendlyCursoName = t('campos.header.creaOAbreCurso', {defaultValue: 'Crea o abre un curso'});
  if (activeCursoId) {
    const parts = activeCursoId.split('-');
    const rawYear = parts[parts.length - 1];
    
    // Normalize year dynamically (e.g. 26 -> 2025-26, 27 -> 2026-27, 202526 -> 2025-26)
    let year = rawYear;
    if (year && year.length === 2) {
      year = `20${parseInt(year) - 1}-${year}`;
    } else if (year && year.length === 6 && !year.includes('-')) {
      year = `${year.slice(0, 4)}-${year.slice(4)}`;
    } else if (!year || !year.includes('-')) {
      const today = new Date();
      const currentY = today.getMonth() < 6 ? today.getFullYear() - 1 : today.getFullYear();
      year = `${currentY}-${String(currentY + 1).slice(-2)}`;
    }

    // Identify group suffix dynamically instead of hardcoding 1A/1B/1C
    const matchGroup = activeCursoId.match(/-([1-9][A-Z])$/i);
    const groupSuffix = matchGroup ? matchGroup[1].toUpperCase() : '';

    if (groupSuffix) {
      // It's a derived group from a module
      friendlyCursoName = `C - ${year} - ${groupSuffix}-GM - FP`;
    } else {
      let nameParts = parts.slice(0, -1);
      if (nameParts.length > 0 && nameParts[nameParts.length - 1].startsWith('202')) {
        nameParts = nameParts.slice(0, -1);
      }
      const namePart = nameParts.join(' ').toUpperCase();
      friendlyCursoName = `C - ${year} - ${namePart}`;
    }
  }

  return (
    <>
      <ConflictoArchivos />
      {/* Barra solo-móvil: el resto de la fila (Telegram, deshacer/rehacer,
          configuración) vive ahora en la zona fija del Sidebar -- en
          escritorio no queda ninguna barra aquí, para dar más espacio a la
          página. */}
      <div className="lg:hidden w-full flex items-center z-40 sticky top-0 bg-background backdrop-blur-xl border-b border-[var(--glass-border)]">
        <button
          onClick={toggleSidebar}
          className="p-2 m-1 rounded-md text-foreground hover:bg-foreground/10 transition-colors"
          aria-label={t('aria.header.menuPrincipal', {defaultValue: 'Menú principal'})}
        >
          <Menu className="w-6 h-6" />
        </button>
      </div>

      {/* "En obras" -- esquina superior derecha de la página, en todas las
          páginas (antes al final del menú del Sidebar, molestaba más ahí;
          petición de Rafael, 2026-09-29). Solo escritorio, mismo criterio
          que el resto de esta cabecera. */}
      <div className="hidden lg:flex fixed top-3 right-3 z-50 items-center gap-1.5 px-3 py-1.5 bg-orange-500/10 border border-orange-500/30 rounded-lg text-orange-500 shadow-sm">
        <AlertTriangle className="w-4 h-4 shrink-0" strokeWidth={2.5} />
        <span className="text-caption font-bold tracking-widest">{t('sidebar.en_obras')}</span>
      </div>

      {title && (
        <header className="w-full flex items-center justify-center px-8 pt-4 pb-2">
          <div className="border-2 border-[#14a085] rounded-xl px-8 py-3 shadow-[0_4px_15px_rgba(20,160,133,0.1)] bg-background/50 backdrop-blur-sm">
            <h2 className="text-heading whitespace-nowrap font-extrabold tracking-tight primary-gradient-text m-0 leading-none">
              {title}
            </h2>
          </div>
        </header>
      )}
    </>
  );
}
