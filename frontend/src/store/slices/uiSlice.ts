import { StateCreator } from 'zustand';
import { AppState, FileSource, DirRef } from '@/types';

const defaultFileSource: FileSource = { type: 'none' };

type UiSlice = Pick<AppState, 'isSidebarOpen' | 'toggleSidebar' | 'isWizardOpen' | 'setWizardOpen' | 'dataSource' | 'setDataSource' | 'isDriveConnected' | 'setDriveConnected' | 'driveUserEmail' | 'setDriveUserEmail' | 'driveAviso' | 'setDriveAviso' | 'driveConflictos' | 'driveVersiones' | 'googleClientId' | 'setGoogleClientId' | 'isLoadingData' | 'setLoadingData' | 'pdFileSource' | 'setPdFileSource' | 'cursoFileSource' | 'setCursoFileSource' | 'groupFileSource' | 'setGroupFileSource' | 'workspaceHandle' | 'setWorkspaceHandle' | 'syncStatus' | 'setSyncStatus' | 'archivosPorReconectar' | 'conflictosLocales' | 'guardadoEn'>;

export const createUiSlice: StateCreator<AppState, [], [], UiSlice> = (set) => ({
  isSidebarOpen: true,
  toggleSidebar: () => set((state) => ({ isSidebarOpen: !state.isSidebarOpen })),
  isWizardOpen: false,
  setWizardOpen: (open: boolean) => set({ isWizardOpen: open }),
  dataSource: 'demo',
  setDataSource: (source: 'demo' | 'local') => set({ dataSource: source }),
  isDriveConnected: false,
  setDriveConnected: (connected: boolean) => set({ isDriveConnected: connected }),
  driveUserEmail: null,
  setDriveUserEmail: (email: string | null) => set({ driveUserEmail: email }),
  driveAviso: null,
  setDriveAviso: (aviso) => set({ driveAviso: aviso }),
  driveConflictos: [],
  driveVersiones: {},
  googleClientId: "",
  setGoogleClientId: (id: string) => set({ googleClientId: id }),
  isLoadingData: false,
  setLoadingData: (loading: boolean) => set({ isLoadingData: loading }),
  pdFileSource: defaultFileSource,
  setPdFileSource: (source: FileSource) => set({ pdFileSource: source }),
  cursoFileSource: defaultFileSource,
  setCursoFileSource: (source: FileSource) => set({ cursoFileSource: source }),
  groupFileSource: defaultFileSource,
  setGroupFileSource: (source: FileSource) => set({ groupFileSource: source }),
  workspaceHandle: null,
  setWorkspaceHandle: (handle: DirRef | null) => set({ workspaceHandle: handle }),
  archivosPorReconectar: false,
  conflictosLocales: [],
  guardadoEn: null,
  syncStatus: 'idle',
  setSyncStatus: (status) => set({ syncStatus: status }),
});