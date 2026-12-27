// Asistencia (presente/falta/retraso) por fecha y alumno/a. Vivía en el
// servidor (tabla attendance_records) hasta el 2026-09-22, cuando se migró a
// local (Ítem 45, 00 IDEAS.md) por contradecir "el servidor es ciego" -- ver
// también 01 Histórico.md de esa fecha. Se guarda en cursoData.attendance_ledger,
// con la forma { [fecha_ISO]: { [alumno_ID]: AttendanceStatus } }.

export type AttendanceStatus = "presente" | "falta" | "retraso" | "";

export interface AttendanceLedger {
  [dateStr: string]: { [studentId: string]: AttendanceStatus };
}

export interface AttendanceRecordFlat {
  student_id: string;
  date_str: string;
  status: AttendanceStatus;
}

/** Estado de un alumno en una fecha concreta, o "" si no hay registro. */
export function getAttendanceStatus(
  ledger: AttendanceLedger | undefined,
  dateStr: string,
  studentId: string
): AttendanceStatus {
  return ledger?.[dateStr]?.[studentId] || "";
}

/** Todos los estados registrados en una fecha, como { alumno_ID: estado }. */
export function getAttendanceForDate(
  ledger: AttendanceLedger | undefined,
  dateStr: string
): Record<string, AttendanceStatus> {
  return ledger?.[dateStr] || {};
}

/**
 * Aplana el ledger (anidado por fecha) a una lista plana de registros, la
 * misma forma que devolvía antes `GET /api/attendance/{id}` -- para no tener
 * que reescribir toda la lógica de los consumidores (AttendanceAccumulated,
 * AlertaAbandonoTab, ExpedienteTab), que ya trabajaban sobre un array plano.
 */
export function flattenAttendanceLedger(ledger: AttendanceLedger | undefined): AttendanceRecordFlat[] {
  if (!ledger) return [];
  const out: AttendanceRecordFlat[] = [];
  for (const dateStr of Object.keys(ledger)) {
    const dia = ledger[dateStr] || {};
    for (const studentId of Object.keys(dia)) {
      const status = dia[studentId];
      if (status) out.push({ student_id: studentId, date_str: dateStr, status });
    }
  }
  return out;
}

/**
 * Devuelve un nuevo ledger con el estado de un alumno en una fecha
 * actualizado (o borrado, si status es "" o null) -- para pasar directo a
 * updateCursoData("attendance_ledger", ...).
 */
export function withAttendanceStatus(
  ledger: AttendanceLedger | undefined,
  dateStr: string,
  studentId: string,
  status: AttendanceStatus | null
): AttendanceLedger {
  const next: AttendanceLedger = { ...(ledger || {}) };
  const dia = { ...(next[dateStr] || {}) };
  if (!status) {
    delete dia[studentId];
  } else {
    dia[studentId] = status;
  }
  next[dateStr] = dia;
  return next;
}

/**
 * Horas que falta cada alumno/a cada día: { [fecha_ISO]: { [alumno_ID]: horas } }, en cursoData.attendance_hours.
 * Va aparte del ledger de estados para que los cursos anteriores a 2026-12-27 sigan abriéndose: una falta sin horas
 * anotadas cuenta como el día completo y se marca «sin detallar».
 */
export interface AttendanceHours {
  [dateStr: string]: { [studentId: string]: number };
}

const DIAS_HORARIO = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];

/** Horas de clase del módulo un día (aaaa-mm-dd), según el horario semanal. */
export function horasDelDia(horario: Record<string, unknown> | undefined, dateStr: string): number {
  const [y, m, d] = dateStr.split("-").map(Number);
  if (!y || !m || !d) return 0;
  return Number(horario?.[DIAS_HORARIO[new Date(y, m - 1, d).getDay()]]) || 0;
}

/** Horas de una falta ya marcada. `detallada` es false si el día tiene varias horas y no se anotó a cuántas faltó. */
export function horasDeFalta(
  horas: AttendanceHours | undefined,
  horario: Record<string, unknown> | undefined,
  dateStr: string,
  studentId: string
): { horas: number; detallada: boolean } {
  const anotadas = horas?.[dateStr]?.[studentId];
  if (typeof anotadas === "number" && anotadas > 0) return { horas: anotadas, detallada: true };
  const delDia = horasDelDia(horario, dateStr) || 1;
  return { horas: delDia, detallada: delDia <= 1 };
}

/** Nuevo registro de horas con las de un alumno/a en una fecha (o sin ellas, si es null o 0). */
export function withAttendanceHours(
  horas: AttendanceHours | undefined,
  dateStr: string,
  studentId: string,
  valor: number | null
): AttendanceHours {
  const next: AttendanceHours = { ...(horas || {}) };
  const dia = { ...(next[dateStr] || {}) };
  if (!valor) delete dia[studentId];
  else dia[studentId] = valor;
  if (Object.keys(dia).length) next[dateStr] = dia;
  else delete next[dateStr];
  return next;
}
