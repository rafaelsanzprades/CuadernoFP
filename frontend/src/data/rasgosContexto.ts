// Casillas de Contexto y de los rasgos del grupo. De cada selección sale un texto tipo: utils/textosTipo.ts.
// Si se añade una casilla, hay que añadir también su frase (lo comprueba e2e/textos-tipo.spec.ts).
export interface GrupoRasgos { grupo: string; items: { id: string; label: string }[] }

export const RASGOS_ENTORNO = [
  {
    grupo: "Tipo de entorno", items: [
      { id: "ENT-URBANO", label: "Urbano" },
      { id: "ENT-RURAL", label: "Rural" },
      { id: "ENT-PERIFERIA", label: "Periferia / barrio periférico" },
      { id: "ENT-INDUSTRIAL", label: "Polígono industrial cercano" },
    ]
  },
  {
    grupo: "Turno", items: [
      { id: "TURNO-DIURNO", label: "Diurno" },
      { id: "TURNO-VESPERTINO", label: "Vespertino" },
      { id: "TURNO-MIXTO", label: "Mixto" },
    ]
  },
  {
    grupo: "Modalidad", items: [
      { id: "MOD-PRESENCIAL", label: "Presencial" },
      { id: "MOD-SEMIPRESENCIAL", label: "Semipresencial" },
      { id: "MOD-DISTANCIA", label: "Distancia" },
    ]
  },
];

export const RASGOS_SOCIOECONOMICO = [
  {
    grupo: "Sector predominante", items: [
      { id: "SOCIO-INDUSTRIAL", label: "Industrial" },
      { id: "SOCIO-SERVICIOS", label: "Servicios" },
      { id: "SOCIO-AGRICOLA", label: "Agrícola/ganadero" },
      { id: "SOCIO-TURISTICO", label: "Turístico" },
    ]
  },
  {
    grupo: "Nivel socioeconómico de las familias", items: [
      { id: "SOCIO-NIVEL-ALTO", label: "Alto" },
      { id: "SOCIO-NIVEL-MEDIO", label: "Medio" },
      { id: "SOCIO-NIVEL-BAJO", label: "Bajo" },
      { id: "SOCIO-NIVEL-MIXTO", label: "Mixto" },
    ]
  },
  {
    grupo: "Empleo en la zona", items: [
      { id: "SOCIO-PARO-BAJO", label: "Tasa de paro baja" },
      { id: "SOCIO-PARO-MEDIO", label: "Tasa de paro media" },
      { id: "SOCIO-PARO-ALTO", label: "Tasa de paro alta" },
      { id: "SOCIO-EMPRESAS-SECTOR", label: "Empresas del sector cercanas" },
    ]
  },
];

export const RASGOS_CONTEXTO_ESCOLAR = [
  {
    grupo: "Titularidad", items: [
      { id: "ESC-PUBLICO", label: "Público" },
      { id: "ESC-CONCERTADO", label: "Concertado" },
      { id: "ESC-PRIVADO", label: "Privado" },
    ]
  },
  {
    grupo: "Tamaño del centro", items: [
      { id: "ESC-PEQUENO", label: "Pequeño" },
      { id: "ESC-MEDIANO", label: "Mediano" },
      { id: "ESC-GRANDE", label: "Grande" },
    ]
  },
  {
    grupo: "Oferta educativa", items: [
      { id: "ESC-ESO", label: "ESO" },
      { id: "ESC-BACHILLERATO", label: "Bachillerato" },
      { id: "ESC-FPB", label: "FP grado básico" },
      { id: "ESC-FPGM", label: "FP grado medio" },
      { id: "ESC-FPGS", label: "FP grado superior" },
    ]
  },
];

export const RASGOS_INFRAESTRUCTURA = [
  {
    grupo: "Tipo de aula", items: [
      { id: "INFRA-AULA-TALLER", label: "Aula-taller" },
      { id: "INFRA-AULA-CONVENCIONAL", label: "Aula convencional" },
      { id: "INFRA-AULA-INFORMATICA", label: "Aula de informática" },
    ]
  },
  {
    grupo: "Equipamiento", items: [
      { id: "INFRA-EQUIPO-ACTUALIZADO", label: "Actualizado" },
      { id: "INFRA-EQUIPO-SUFICIENTE", label: "Suficiente" },
      { id: "INFRA-EQUIPO-LIMITADO", label: "Limitado" },
    ]
  },
  {
    grupo: "Conectividad", items: [
      { id: "INFRA-CONECTIVIDAD-BUENA", label: "Buena" },
      { id: "INFRA-CONECTIVIDAD-LIMITADA", label: "Limitada" },
    ]
  },
];

export const RASGOS_GRUPO = [
  { id: "GRUPO-HETEROG", label: "Grupo heterogéneo en edad y procedencia" },
  { id: "GRUPO-COHESION", label: "Buena cohesión y clima de grupo" },
  { id: "GRUPO-CONVIVENCIA", label: "Dificultades de convivencia" },
  { id: "GRUPO-MOTIV-ALTA", label: "Alta motivación e implicación" },
  { id: "GRUPO-MOTIV-BAJA", label: "Desmotivación / baja implicación" },
  { id: "GRUPO-ABSENTISMO", label: "Absentismo significativo" },
  { id: "GRUPO-TRABAJO", label: "Alumnado que compagina estudio y trabajo" },
  { id: "GRUPO-NIVEL-DISPAR", label: "Nivel competencial de partida muy dispar" },
  { id: "GRUPO-REPETIDORES", label: "Presencia significativa de repetidores" },
  { id: "GRUPO-ADULTOS", label: "Alumnado adulto / acceso por otras vías" },
];
