export const ACTIVIDAD_NL_PIE_6535_ID = 11;

export type EscenarioVisualizacion = 'ESTANDAR' | 'PIE_NO_6535' | 'PIE_6535';

export function getEscenarioVisualizacion(): EscenarioVisualizacion {
  if (typeof window === 'undefined') return 'ESTANDAR';
  try {
    const userStr = localStorage.getItem('user');
    if (!userStr) return 'ESTANDAR';
    const u = JSON.parse(userStr);
    if (u?.rol !== 'ADMIN') return 'ESTANDAR';

    const saved = localStorage.getItem('escenarioVisualizacion');
    if (saved === 'ESTANDAR' || saved === 'PIE_NO_6535' || saved === 'PIE_6535') {
      return saved;
    }
    if (localStorage.getItem('modoPie6535') === 'true') {
      return 'PIE_6535';
    }
    return 'ESTANDAR';
  } catch {
    return 'ESTANDAR';
  }
}

export function setEscenarioVisualizacion(escenario: EscenarioVisualizacion) {
  if (typeof window === 'undefined') return;
  localStorage.setItem('escenarioVisualizacion', escenario);
  localStorage.setItem('modoPie6535', escenario === 'PIE_6535' ? 'true' : 'false');
}

export function getModoPie6535(): boolean {
  return getEscenarioVisualizacion() === 'PIE_6535';
}

export function setModoPie6535(activo: boolean) {
  setEscenarioVisualizacion(activo ? 'PIE_6535' : 'ESTANDAR');
}
