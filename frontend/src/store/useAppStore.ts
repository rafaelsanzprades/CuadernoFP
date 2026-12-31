import { conEdadesAlDia } from '@/utils/edadAlumnado';
import { getSimulatedToday } from '@/utils/planningGenerator';
import { create } from 'zustand';
import { persist, StateStorage, createJSONStorage } from 'zustand/middleware';
import { temporal } from 'zundo';
import { get, set, del } from 'idb-keyval';
import { isTauri } from '@tauri-apps/api/core';
import { AppState } from '@/types';

function debounce<T extends (...args: any[]) => void>(func: T, wait: number) {
  let timeout: ReturnType<typeof setTimeout> | null = null;
  return function(this: any, ...args: Parameters<T>) {
    if (timeout) clearTimeout(timeout);
    timeout = setTimeout(() => func.apply(this, args), wait);
  };
}

import { createAuthSlice } from './slices/authSlice';
import { createUiSlice } from './slices/uiSlice';
import { createModuleSlice } from './slices/moduleSlice';
import { createGlobalSlice } from './slices/globalSlice';

// IndexedDB storage engine
const idbStorage: StateStorage = {
  getItem: async (name: string): Promise<string | null> => {
    return (await get(name)) || null;
  },
  setItem: async (name: string, value: string): Promise<void> => {
    await set(name, value);
  },
  removeItem: async (name: string): Promise<void> => {
    await del(name);
  },
};

export const useAppStore = create<AppState>()(
  temporal(
    persist(
      (set, get, api) => ({
        ...createAuthSlice(set, get, api),
        ...createUiSlice(set, get, api),
        ...createModuleSlice(set, get, api),
        ...createGlobalSlice(set, get, api),
      }),
      {
        name: 'cdd-store-cache-v3',
        storage: createJSONStorage(() => idbStorage),
        version: 4, // v4: la clave de cifrado deja de persistirse (las versiones anteriores la guardaban en claro)
        migrate: (persistedState: any, version: number) => {
          const { encryptionKey, ...resto } = persistedState || {};
          return resto as AppState;
        },
        partialize: (state) => {
          // encryptionKey NUNCA se persiste: solo vive en memoria (ver services/cifrado.ts)
          const { workspaceHandle, encryptionKey, driveAviso, driveConflictos, archivosPorReconectar, conflictosLocales, guardadoEn, syncStatus, ...rest } = state;
          // Bajo Tauri, moduleData/cursoData/*FileSource NUNCA se cachean en el
          // storage propio del webview -- Rafael ha sido explícito en que los
          // datos del profesor viven SIEMPRE y SOLO en los ficheros .fpg/.fpp/
          // .fpc reales en disco (ver Fase 5 del plan Tauri). La red de
          // seguridad frente a un cierre inesperado es el autoguardado directo
          // al fichero ya abierto (Header.tsx, moduleSlice.ts), no una copia en
          // IndexedDB. En el navegador (web app) este cache sigue existiendo
          // igual que siempre -- ahí SÍ es la única red de seguridad real.
          if (isTauri()) {
            // los identificadores activos tampoco: sin datos en memoria apuntarían a algo que no está (las páginas esperarían para siempre)
            const { moduleData, cursoData, pdFileSource, cursoFileSource, groupFileSource, activeModuleId, activeCursoId, ...uiOnly } = rest;
            return uiOnly;
          }
          // El permiso sobre el archivo no es JSON: guardado así vuelve roto. Se recuerda aparte (services/proyecto.ts)
          const sinRef = ({ fileRef, ...o }: typeof rest.pdFileSource) => o;
          return { ...rest, pdFileSource: sinRef(rest.pdFileSource), cursoFileSource: sinRef(rest.cursoFileSource), groupFileSource: sinRef(rest.groupFileSource) };
        },
      }
    ),
    {
      limit: 20,
      handleSet: (handleSet) => debounce(handleSet, 1000),
      partialize: (state) => ({
        moduleData: state.moduleData,
        cursoData: state.cursoData,
        globalData: state.globalData
      })
    }
  )
);

// La edad se recalcula al abrir un curso, al recuperarlo tras recargar y al
// escribir la fecha de nacimiento (en DEMO, con la fecha simulada).
useAppStore.subscribe((state, prev) => {
  const { cursoData, dataSource } = state;
  if (!cursoData || cursoData === prev.cursoData) return;
  const alDia = conEdadesAlDia(cursoData, dataSource === 'demo' ? getSimulatedToday(cursoData) : new Date());
  if (alDia !== cursoData) useAppStore.setState({ cursoData: alDia });
});

import { useStore } from 'zustand';

export const useTemporalStore = <T,>(
  selector: (state: import('zundo').TemporalState<Pick<AppState, 'moduleData' | 'cursoData'>>) => T,
) => useStore(useAppStore.temporal, selector);

