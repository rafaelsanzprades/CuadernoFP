// Nombre con el que un documento se sube a Google Drive, se descarga o se propone en «Guardar como».
// En Drive se busca por nombre: si dos documentos distintos se llaman igual, el segundo sustituye al primero.
// Por eso los que aún no tienen fichero propio («sin-nombre-pd», «0237-pd»…) llevan fecha y unas letras al azar.
import { useAppStore } from "@/store/useAppStore";

function crearMarca(): string {
  const d = new Date();
  const fecha = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, "0")}${String(d.getDate()).padStart(2, "0")}`;
  // Solo letras: Header.tsx y Sidebar.tsx leen el grupo («1A») y el año a partir del identificador
  const letras = Array.from(crypto.getRandomValues(new Uint8Array(6)), (n) => String.fromCharCode(97 + (n % 26))).join("");
  return `${fecha}-g${letras}`;
}

const sinExtension = (nombre: string) => nombre.replace(/\.(fpp|fpc|json)$/i, "");

export function nombreArchivo(tipo: "programacion" | "curso"): string {
  const s = useAppStore.getState();
  const esPd = tipo === "programacion";
  const ext = esPd ? "fpp" : "fpc";
  const origen = esPd ? s.pdFileSource : s.cursoFileSource;
  const id = sinExtension((esPd ? s.activeModuleId : s.activeCursoId) || tipo);

  // Con fichero propio manda su nombre: es el mismo que tendrá al volver a abrirlo
  if (origen.type === "local" && origen.fileName) return `${sinExtension(origen.fileName)}.${ext}`;

  let marca = origen.marca;
  if (!marca) {
    // Se guarda con el origen, que se renueva al crear o abrir otro documento
    marca = crearMarca();
    useAppStore.setState(esPd ? { pdFileSource: { ...origen, marca } } : { cursoFileSource: { ...origen, marca } });
  }
  return `${id}-${marca}.${ext}`;
}
