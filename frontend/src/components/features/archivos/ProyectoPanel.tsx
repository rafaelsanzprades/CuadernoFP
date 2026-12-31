"use client";
import { useCallback, useEffect, useRef, useState, type ChangeEvent } from "react";
import { BookOpen, FilePlus2, FolderKanban, FolderOpen, FolderSync, Link2, Save, Users } from "lucide-react";
import { useRouter } from "next/navigation";
import toast from "react-hot-toast";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { avisarGuardado } from "@/components/features/archivos/avisosProyecto";
import { EstadoProyecto } from "@/components/features/archivos/EstadoProyecto";
import {
  abrirArchivos, abrirDeCarpeta, documentosAbiertos, elegirCarpeta, guardarProyecto, hayTrabajoSinArchivo, listarProyectos, nombreProyecto, reconectar,
  type ProyectoEnCarpeta,
} from "@/services/proyecto";
import { supportsFileSystemAccess } from "@/services/fileBackend";
import { useAppStore } from "@/store/useAppStore";
import { useMounted } from "@/hooks/useMounted";

const ICONO = { proyecto: FolderKanban, programacion: BookOpen, curso: Users } as const;

/** Archivos › Datos: el proyecto abierto (programación y curso juntos), con un solo «Guardar». */
export function ProyectoPanel() {
  const { t } = useTranslation();
  const router = useRouter();
  const s = useAppStore();
  const montado = useMounted();
  const selector = useRef<HTMLInputElement>(null);
  const [ocupado, setOcupado] = useState(false);
  const [lista, setLista] = useState<ProyectoEnCarpeta[] | null>(null);
  const { workspaceHandle, groupFileSource, pdFileSource, cursoFileSource } = s;

  const leerCarpeta = useCallback(() => {
    if (!workspaceHandle) { setLista(null); return; }
    listarProyectos(workspaceHandle).then(setLista).catch(() => setLista([]));
  }, [workspaceHandle]);
  useEffect(() => { leerCarpeta(); }, [leerCarpeta, groupFileSource.fileName, pdFileSource.fileName, cursoFileSource.fileName]);

  if (!montado) return null;

  const demo = s.dataSource === "demo";
  const docs = demo ? [] : documentosAbiertos(s);
  const hayProyecto = docs.length > 0;
  const conCarpeta = supportsFileSystemAccess();
  const nombre = nombreProyecto(s);

  const hacer = async (f: () => Promise<void>) => { setOcupado(true); try { await f(); } finally { setOcupado(false); } };
  const seguro = () => !hayTrabajoSinArchivo() || window.confirm(t('toasts.proyecto.confirmarSinGuardar', { defaultValue: 'Lo que tienes abierto no está guardado en ningún archivo y se perderá. ¿Seguir?' }));

  const guardar = () => hacer(async () => { avisarGuardado(await guardarProyecto(), t); leerCarpeta(); });
  const continuar = () => hacer(async () => {
    const r = await reconectar();
    if (r === "ok") toast.success(t('toasts.proyecto.continuar', { defaultValue: 'Listo: cfp vuelve a guardar en tus archivos.' }));
    else if (r !== "conflicto") avisarGuardado({ estado: r }, t);
  });
  const abrir = () => conCarpeta ? abrirCarpeta() : selector.current?.click();
  const abrirCarpeta = () => hacer(async () => {
    const dir = await elegirCarpeta();
    if (!dir) return;
    const L = await listarProyectos(dir);
    setLista(L);
    if (L.length === 1) await abrirUno(L[0]);
    else if (!L.length) toast(t('toasts.proyecto.carpetaVacia', { defaultValue: 'En esa carpeta no hay archivos de cfp.' }), { icon: 'ℹ️' });
  });
  const abrirElegidos = (e: ChangeEvent<HTMLInputElement>) => {
    const archivos = Array.from(e.target.files || []);
    e.target.value = "";
    if (!archivos.length || !seguro()) return;
    hacer(async () => {
      const L = await abrirArchivos(archivos);
      if (L.length) toast.success(t('toasts.proyecto.abierto', { nombre: L.join(", "), defaultValue: 'Abierto: {{nombre}}' }));
      else toast.error(t('toasts.proyecto.errorAbrir', { defaultValue: 'No se ha podido abrir. Puede que falte alguno de sus archivos.' }));
    });
  };
  const abrirUno = async (x: ProyectoEnCarpeta) => {
    const dir = useAppStore.getState().workspaceHandle;
    if (!dir || !seguro()) return;
    if (await abrirDeCarpeta(dir, x)) toast.success(t('toasts.proyecto.abierto', { nombre: x.nombre, defaultValue: 'Abierto: {{nombre}}' }));
    else toast.error(t('toasts.proyecto.errorAbrir', { defaultValue: 'No se ha podido abrir. Puede que falte alguno de sus archivos.' }));
  };

  const parte = (Icono: typeof BookOpen, rotulo: string, fichero?: string, abierta = false) => (
    <div className="flex items-center gap-2 min-w-0 text-body">
      <Icono className={`w-4 h-4 shrink-0 ${abierta ? 'text-accent' : 'text-muted/50'}`} />
      <span className="text-muted shrink-0">{rotulo}:</span>
      <span className="truncate" title={fichero}>{abierta ? (fichero || t('campos.proyecto.sinArchivo', { defaultValue: 'sin archivo todavía' })) : '—'}</span>
    </div>
  );
  const enArchivo = (o: typeof pdFileSource) => (o.type === "local" ? o.fileName : undefined);

  return (
    <Card className="p-6 border border-[var(--glass-border)] rounded-2xl shadow-lg space-y-5" id="proyecto-panel">
      {s.archivosPorReconectar && !demo && (
        <div className="flex flex-col sm:flex-row sm:items-center gap-3 p-4 rounded-xl border border-warning/40 bg-warning/10">
          <p className="text-body flex-1">{t('campos.proyecto.continuarDesc', { defaultValue: 'Tu trabajo sigue aquí. Falta un clic para que cfp vuelva a guardar en tus archivos: el navegador lo pide en cada visita.' })}</p>
          <Button onClick={continuar} disabled={ocupado} className="gap-2 shrink-0"><Link2 className="w-4 h-4" /> {t('botones.proyecto.continuar', { defaultValue: 'Continuar' })}</Button>
        </div>
      )}

      {!conCarpeta && <input ref={selector} type="file" multiple accept=".fpp,.fpc,.json" className="hidden" onChange={abrirElegidos} />}
      <div className="flex flex-col lg:flex-row lg:items-start gap-5">
        <div className="flex-1 min-w-0 space-y-2">
          <h3 className="text-subheading font-bold flex items-center gap-2 min-w-0">
            <FolderKanban className="w-5 h-5 text-accent shrink-0" />
            <span className="truncate">{hayProyecto ? nombre || t('campos.proyecto.sinNombre', { defaultValue: 'Proyecto sin nombre' }) : demo ? t('campos.proyecto.ejemplo', { defaultValue: 'Proyecto de ejemplo' }) : t('campos.proyecto.ninguno', { defaultValue: 'Ningún proyecto abierto' })}</span>
          </h3>
          {hayProyecto ? (
            <>
              {parte(BookOpen, t('campos.verificacion.programacionTitulo', { defaultValue: 'Programación' }), enArchivo(pdFileSource), docs.includes("programacion"))}
              {parte(Users, t('campos.verificacion.cursoTitulo', { defaultValue: 'Curso' }), enArchivo(cursoFileSource), docs.includes("curso"))}
              <div className="flex items-center gap-1.5 text-body pt-1" role="status"><EstadoProyecto /></div>
            </>
          ) : (
            <p className="text-body text-muted">{t('campos.proyecto.ayuda', { defaultValue: 'Un proyecto reúne tu programación y tu curso. Se abren y se guardan juntos, y después se guardan solos.' })}</p>
          )}
        </div>
        <div className="flex flex-wrap gap-2 shrink-0">
          {hayProyecto && <Button onClick={guardar} disabled={ocupado} className="gap-2"><Save className="w-4 h-4" /> {t('common.guardar', { defaultValue: 'Guardar' })}</Button>}
          <Button variant="secondary" onClick={abrir} disabled={ocupado} className="gap-2"><FolderOpen className="w-4 h-4" /> {t('botones.proyecto.abrir', { defaultValue: 'Abrir' })}</Button>
          <Button variant="secondary" onClick={() => router.push("/catalogo?tab=ra-ce")} disabled={ocupado} className="gap-2"><FilePlus2 className="w-4 h-4" /> {t('botones.proyecto.nuevo', { defaultValue: 'Nuevo' })}</Button>
        </div>
      </div>

      {lista && lista.length > 0 && (
        <div className="space-y-2 pt-4 border-t border-[var(--glass-border)]">
          <div className="flex items-center justify-between gap-3">
            <h4 className="text-body font-bold">{t('campos.proyecto.enCarpeta', { defaultValue: 'En tu carpeta' })}</h4>
            <Button variant="ghost" size="sm" onClick={abrir} disabled={ocupado} className="gap-1.5"><FolderSync className="w-3.5 h-3.5" /> {t('botones.proyecto.otraCarpeta', { defaultValue: 'Otra carpeta' })}</Button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
            {lista.map((x) => {
              const Icono = ICONO[x.tipo];
              const abierto = !demo && [enArchivo(groupFileSource), enArchivo(pdFileSource), enArchivo(cursoFileSource)].includes(x.archivo);
              return (
                <button key={x.archivo} disabled={ocupado || abierto} onClick={() => hacer(() => abrirUno(x))}
                  className={`w-full text-left p-3 rounded-lg border transition-colors flex items-center gap-2 min-w-0 ${abierto ? 'border-accent/50 bg-accent/10' : 'border-[var(--glass-border)] hover:bg-foreground/5'}`}>
                  <Icono className="w-4 h-4 shrink-0 text-accent" />
                  <span className="text-body truncate flex-1" title={x.archivo}>{x.nombre}</span>
                  <span className="text-caption text-muted shrink-0">
                    {abierto ? t('campos.proyecto.abierto', { defaultValue: 'Abierto' })
                      : x.faltan?.length ? t('campos.proyecto.faltaArchivo', { defaultValue: 'Falta un archivo' })
                      : x.tipo === "programacion" ? t('campos.proyecto.soloProgramacion', { defaultValue: 'Solo programación' })
                      : x.tipo === "curso" ? t('campos.proyecto.soloCurso', { defaultValue: 'Solo curso' }) : ''}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </Card>
  );
}
