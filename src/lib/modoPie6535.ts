export const ACTIVIDAD_NL_PIE_6535_ID = 11;

export function getModoPie6535(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const userStr = localStorage.getItem('user');
    if (!userStr) return false;
    const u = JSON.parse(userStr);
    if (u?.rol !== 'ADMIN') return false;
    return localStorage.getItem('modoPie6535') === 'true';
  } catch {
    return false;
  }
}

export function setModoPie6535(activo: boolean) {
  if (typeof window === 'undefined') return;
  localStorage.setItem('modoPie6535', activo ? 'true' : 'false');
}
