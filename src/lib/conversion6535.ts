export const parseCronoToDecimal = (str?: string | null): number => {
  if (!str) return 0;
  const parts = String(str).split(':').map(Number);
  if (parts.length !== 2 || isNaN(parts[0]) || isNaN(parts[1])) return 0;
  return parts[0] + parts[1] / 60;
};

export const formatDecimalToHHMM = (decimal: number): string => {
  if (!decimal || decimal <= 0) return '0:00';
  const totalMins = Math.round(decimal * 60);
  const h = Math.floor(totalMins / 60);
  const m = totalMins % 60;
  return `${h}:${String(m).padStart(2, '0')}`;
};

export const esCargaHorasPie = (c: any): boolean => {
  if (!c || c.tipoCarga !== 'EXTRACURRICULAR') return false;
  const desc = String(c.actividadExtracurricular?.descripcion || c.nombre || '')
    .trim()
    .toUpperCase();
  return c.actividadExtracurricularId === 9 || desc.startsWith('HORAS PIE');
};

/**
 * Busca en TablaConversion usando el valor exacto (sin redondeo) de horas pedagógicas
 * mediante interpolación lineal entre los enteros adyacentes (y extrapolación proporcional si supera el máximo).
 */
export function lookupTablaConversionExacta(
  tablaConversion: any[],
  lectPedExacto: number
): { recreoDecimal: number; noLectivasDecimal: number; noLectivasStr: string } {
  if (!lectPedExacto || lectPedExacto <= 0 || !tablaConversion || tablaConversion.length === 0) {
    return { recreoDecimal: 0, noLectivasDecimal: 0, noLectivasStr: '0:00' };
  }

  const byPed = new Map<number, any>();
  for (const row of tablaConversion) {
    if (!byPed.has(row.lectivasPedagogicas)) {
      byPed.set(row.lectivasPedagogicas, row);
    }
  }
  const keys = Array.from(byPed.keys());
  if (keys.length === 0) {
    return { recreoDecimal: 0, noLectivasDecimal: 0, noLectivasStr: '0:00' };
  }
  const maxPed = Math.max(...keys);
  const clamped = Math.min(lectPedExacto, maxPed);
  const low = Math.floor(clamped);
  const high = Math.ceil(clamped);
  const frac = clamped - low;

  const rLow = byPed.get(low);
  const rHigh = byPed.get(high) || rLow;
  if (!rLow && !rHigh) {
    return { recreoDecimal: 0, noLectivasDecimal: 0, noLectivasStr: '0:00' };
  }

  if (!rLow) {
    const rec = parseCronoToDecimal(rHigh.recreoCronologicas);
    const nl = parseCronoToDecimal(rHigh.noLectivasCronologicas);
    return { recreoDecimal: rec, noLectivasDecimal: nl, noLectivasStr: formatDecimalToHHMM(nl) };
  }

  const recLow = parseCronoToDecimal(rLow.recreoCronologicas);
  const recHigh = parseCronoToDecimal(rHigh.recreoCronologicas);
  const nlLow = parseCronoToDecimal(rLow.noLectivasCronologicas);
  const nlHigh = parseCronoToDecimal(rHigh.noLectivasCronologicas);

  if (lectPedExacto > maxPed) {
    const rPrev = byPed.get(maxPed - 1) || rLow;
    const slopeRec = recHigh - parseCronoToDecimal(rPrev.recreoCronologicas);
    const slopeNl = nlHigh - parseCronoToDecimal(rPrev.noLectivasCronologicas);
    const extraPed = lectPedExacto - maxPed;
    const rec = recHigh + slopeRec * extraPed;
    const nl = nlHigh + slopeNl * extraPed;
    return { recreoDecimal: rec, noLectivasDecimal: nl, noLectivasStr: formatDecimalToHHMM(nl) };
  }

  const rec = recLow + (recHigh - recLow) * frac;
  const nl = nlLow + (nlHigh - nlLow) * frac;
  return { recreoDecimal: rec, noLectivasDecimal: nl, noLectivasStr: formatDecimalToHHMM(nl) };
}
