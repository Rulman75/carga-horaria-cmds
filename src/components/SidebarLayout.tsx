"use client";
import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { logoutUsuario, getEstablecimientos, changeOwnPassword, getCurrentUserFromSession } from '../app/actions';
import { usePathname } from 'next/navigation';
import { APP_VERSION, GIT_COMMIT } from '@/lib/version';
import { evaluatePasswordStrength } from '@/lib/passwordPolicy';
import {
  EscenarioVisualizacion,
  getEscenarioVisualizacion,
  setEscenarioVisualizacion
} from '@/lib/modoPie6535';

export default function SidebarLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const [isMobileOpen, setIsMobileOpen] = useState(false);
  const [menuCargaOpen, setMenuCargaOpen] = useState(true);
  const [menuConfigOpen, setMenuConfigOpen] = useState(true);
  const [menuEstablecimientoOpen, setMenuEstablecimientoOpen] = useState(true);

  const [userData, setUserData] = useState<{
    nombre?: string;
    rol?: string;
    establecimientoId?: number;
    establecimientoNombre?: string;
  }>({});
  const [establecimientos, setEstablecimientos] = useState<any[]>([]);
  const [selectedRbd, setSelectedRbd] = useState<string>('');
  const [estBloqueado, setEstBloqueado] = useState<boolean>(false);
  const [escenario, setEscenarioState] = useState<EscenarioVisualizacion>('ESTANDAR');
  const [showChangePassModal, setShowChangePassModal] = useState<boolean>(false);
  const [cpCurrent, setCpCurrent] = useState<string>('');
  const [cpNew, setCpNew] = useState<string>('');
  const [cpConfirm, setCpConfirm] = useState<string>('');
  const [cpError, setCpError] = useState<string>('');
  const [cpSaving, setCpSaving] = useState<boolean>(false);

  useEffect(() => {
    if (pathname === '/login') return;

    const hydrateFromUser = (u: any) => {
      setUserData({
        nombre: u.nombre || u.username || u.email,
        rol: u.rol,
        establecimientoId: u.establecimientoId,
        establecimientoNombre: u.establecimientoNombre
      });
      if (u.establecimientoBloqueado) {
        setEstBloqueado(true);
      }

      const saved = localStorage.getItem('selectedEstablecimientoId');
      if (saved) setSelectedRbd(saved);
      setEscenarioState(getEscenarioVisualizacion());

      getEstablecimientos().then((ests) => {
        setEstablecimientos(ests);
        const targetId = (u.rol === 'ADMIN' || u.rol === 'SLEP') ? Number(saved) : u.establecimientoId;
        if (targetId) {
          const found = ests.find((e: any) => e.esedSec === targetId);
          if (found) {
            setEstBloqueado(!!found.bloqueado);
          }
        }
      });
    };

    const userStr = localStorage.getItem('user');
    if (userStr) {
      try {
        const u = JSON.parse(userStr);
        if (u && (u.nombre || u.email || u.rol)) {
          hydrateFromUser(u);
          return;
        }
      } catch (e) {}
    }

    // Si localStorage está vacío o desincronizado, recuperar sesión real desde la cookie JWT
    getCurrentUserFromSession().then((sessionUser) => {
      if (sessionUser) {
        localStorage.setItem('user', JSON.stringify(sessionUser));
        if (sessionUser.establecimientoId && !localStorage.getItem('selectedEstablecimientoId')) {
          localStorage.setItem('selectedEstablecimientoId', sessionUser.establecimientoId.toString());
        }
        hydrateFromUser(sessionUser);
      }
    });
  }, [pathname]);

  const handleSelectEstablecimiento = (id: string) => {
    setSelectedRbd(id);
    localStorage.setItem('selectedEstablecimientoId', id);
    window.location.reload();
  };

  const isActive = (path: string) => pathname === path || pathname.startsWith(`${path}/`);
  if (pathname === '/login') {
    return <>{children}</>;
  }
  const isAdmin = userData.rol === 'ADMIN';
  const isSlep = userData.rol === 'SLEP';
  const canSwitchEst = isAdmin || isSlep;

  // Mostrar menú de establecimiento/carga si es colegio, o si es admin/SLEP y ya seleccionó uno
  const showColegioMenus = !canSwitchEst || (canSwitchEst && selectedRbd && selectedRbd !== '');

  let nombreColegioVisible = isSlep ? "Global (SLEP — Solo Lectura)" : "Global (Administración)";
  if (canSwitchEst) {
    if (selectedRbd) {
      const found = establecimientos.find(e => e.esedSec.toString() === selectedRbd);
      if (found) nombreColegioVisible = found.esedDescripcion;
    }
  } else {
    nombreColegioVisible = userData.establecimientoNombre || "Establecimiento no asignado";
  }

  return (
    <div className="flex h-screen bg-[#f8fafc] font-sans overflow-hidden">
      {/* Botón menú móvil */}
      <button
        className="md:hidden fixed top-4 right-4 z-50 p-2 bg-white rounded-md shadow-md text-[#016098] print:hidden"
        onClick={() => setIsMobileOpen(!isMobileOpen)}
      >
        {isMobileOpen ? <span>Cerrar</span> : <span>Menú</span>}
      </button>

      {/* Overlay Móvil */}
      {isMobileOpen && (
        <div
          className="md:hidden fixed inset-0 bg-black/50 z-40"
          onClick={() => setIsMobileOpen(false)}
        />
      )}

      {/* Sidebar Principal */}
      <aside
        className={`
          fixed md:static inset-y-0 left-0 z-40 print:hidden
          w-72 bg-white border-r border-[#e2e8f0] shadow-sm
          transform transition-transform duration-300 ease-in-out flex flex-col
          ${isMobileOpen ? 'translate-x-0' : '-translate-x-full md:translate-x-0'}
        `}
      >
        <div className="flex flex-col items-center py-6 border-b border-[#e2e8f0] bg-[#016098] text-white">
          <div className="w-16 h-16 bg-white rounded-xl shadow-inner flex items-center justify-center p-2 mb-3">
            <img src="/logo-oficial.png" alt="CMDS Logo" className="object-contain" />
          </div>
          <h1 className="text-xl font-bold tracking-widest text-yellow-400">CMDS</h1>
          <p className="text-[10px] uppercase tracking-wider text-blue-200 mt-1 font-semibold">Carga Docente</p>
          <span
            className="mt-1.5 px-2.5 py-0.5 rounded-full bg-blue-900/50 border border-blue-300/30 text-[10px] font-mono text-blue-100 tracking-wide"
            title={GIT_COMMIT ? `Versión v${APP_VERSION} (${GIT_COMMIT})` : `Versión v${APP_VERSION}`}
          >
            v{APP_VERSION}
          </span>
        </div>

        <div className="px-4 py-4 bg-blue-50 border-b border-[#e2e8f0]">
          <div className="flex items-center justify-between mb-1">
            <p className="text-xs text-gray-500 uppercase font-semibold">Establecimiento</p>
            {estBloqueado && (
              <span className="px-1.5 py-0.5 bg-red-100 text-red-700 border border-red-300 rounded text-[10px] font-bold">
                🔒 Bloqueado
              </span>
            )}
          </div>
          <p className="text-sm font-bold text-[#016098] truncate mb-3" title={nombreColegioVisible}>
            {nombreColegioVisible}
          </p>

          <p className="text-xs text-gray-500 uppercase font-semibold mb-1">Usuario Activo</p>
          <p className="text-sm font-bold text-[#016098] truncate">{userData.nombre || 'Cargando...'}</p>
          <span className="inline-block mt-1 px-2 py-0.5 bg-[#39BABD] text-white text-[10px] font-bold rounded">
            {userData.rol}
          </span>

          {canSwitchEst && (
            <div className="mt-4 pt-3 border-t border-blue-200">
              <label className="block text-xs font-semibold text-gray-600 mb-1">Seleccionar Establecimiento:</label>
              <select
                className="w-full text-xs p-2 border border-blue-300 rounded text-gray-700 focus:outline-none focus:border-[#016098]"
                value={selectedRbd}
                onChange={(e) => handleSelectEstablecimiento(e.target.value)}
              >
                <option value="">-- Global (Seleccione) --</option>
                {establecimientos.map(e => (
                  <option key={e.esedSec} value={e.esedSec}>
                    {e.bloqueado ? '🔒 ' : ''}{e.esedCod} - {e.esedDescripcion}
                  </option>
                ))}
              </select>

              {isAdmin && (
              <div className="mt-3 pt-2.5 border-t border-blue-200">
                <label className="block text-[10px] font-bold uppercase text-gray-500 mb-1.5">
                  Escenario de Visualización (Solo Admin)
                </label>
                <div className="flex flex-col gap-1 bg-white p-1 rounded-lg border border-blue-200">
                  <button
                    type="button"
                    onClick={() => {
                      if (escenario === 'ESTANDAR') return;
                      setEscenarioVisualizacion('ESTANDAR');
                      window.location.reload();
                    }}
                    className={`px-2 py-1.5 rounded text-[10px] font-bold text-left transition-colors ${
                      escenario === 'ESTANDAR'
                        ? 'bg-[#016098] text-white shadow-sm'
                        : 'text-gray-600 hover:bg-gray-100'
                    }`}
                  >
                    🔵 Estándar (Colegios)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (escenario === 'PIE_NO_6535') return;
                      setEscenarioVisualizacion('PIE_NO_6535');
                      window.location.reload();
                    }}
                    className={`px-2 py-1.5 rounded text-[10px] font-bold text-left transition-colors ${
                      escenario === 'PIE_NO_6535'
                        ? 'bg-sky-600 text-white shadow-sm'
                        : 'text-gray-600 hover:bg-sky-50'
                    }`}
                  >
                    🟦 PIE No 65/35 (Solo Lectivas)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (escenario === 'PIE_6535') return;
                      setEscenarioVisualizacion('PIE_6535');
                      window.location.reload();
                    }}
                    className={`px-2 py-1.5 rounded text-[10px] font-bold text-left transition-colors ${
                      escenario === 'PIE_6535'
                        ? 'bg-purple-700 text-white shadow-sm'
                        : 'text-gray-600 hover:bg-purple-50'
                    }`}
                  >
                    🟣 PIE 65/35 (Con Proporción)
                  </button>
                </div>
                {escenario === 'PIE_NO_6535' && (
                  <p className="text-[10px] text-sky-700 font-semibold mt-1 leading-tight">
                    Horas PIE visibles en Lectivas (sin alterar 65/35 ni recreos).
                  </p>
                )}
                {escenario === 'PIE_6535' && (
                  <p className="text-[10px] text-purple-700 font-semibold mt-1 leading-tight">
                    Viendo escenario PIE imputado al 65/35 (colegios siguen en Estándar).
                  </p>
                )}
              </div>
              )}
            </div>
          )}
        </div>

        <div className="flex-1 overflow-y-auto custom-scrollbar py-4 px-3 space-y-1">
          <ul className="space-y-1">
            <li>
              <Link
                href="/"
                className={`flex items-center px-4 py-3 text-sm font-medium rounded-lg transition-colors duration-200 ${
                  isActive('/') && pathname === '/'
                    ? 'bg-[#016098] text-white shadow-md shadow-blue-900/20'
                    : 'text-[#64748b] hover:bg-[#f1f5f9] hover:text-[#016098]'
                }`}
              >
                Dashboard
              </Link>
            </li>

            {showColegioMenus && (
              <>
                <li className="pt-2">
                  <button
                    onClick={() => setMenuCargaOpen(!menuCargaOpen)}
                    className={`flex justify-between items-center w-full px-4 py-3 text-sm font-medium rounded-lg transition-colors duration-200 ${
                      menuCargaOpen ? 'text-[#016098]' : 'text-[#64748b] hover:bg-[#f1f5f9] hover:text-[#016098]'
                    }`}
                  >
                    <span>Gestión de Carga</span>
                    <span className="text-xs">{menuCargaOpen ? '▼' : '▶'}</span>
                  </button>
                  {menuCargaOpen && (
                    <ul className="mt-1 space-y-1 pl-4">
                      <li>
                        <Link
                          href="/carga/asignacion"
                          className={`block px-4 py-2.5 text-sm font-medium rounded-lg transition-colors duration-200 ${
                            isActive('/carga/asignacion')
                              ? 'bg-[#016098] text-white'
                              : 'text-[#64748b] hover:bg-[#f1f5f9] hover:text-[#016098]'
                          }`}
                        >
                          Asignación de Horas
                        </Link>
                      </li>

                      <li>
                        <Link
                          href="/carga/matriz-clasica"
                          className={`block px-4 py-2.5 text-sm font-medium rounded-lg transition-colors duration-200 ${
                            isActive('/carga/matriz-clasica')
                              ? 'bg-[#016098] text-white'
                              : 'text-[#64748b] hover:bg-[#f1f5f9] hover:text-[#016098]'
                          }`}
                        >
                          Sábana Clásica (Por Asig.)
                        </Link>
                      </li>
                      <li>
                        <Link
                          href="/carga/docentes"
                          className={`block px-4 py-2.5 text-sm font-medium rounded-lg transition-colors duration-200 ${
                            isActive('/carga/docentes')
                              ? 'bg-[#016098] text-white'
                              : 'text-[#64748b] hover:bg-[#f1f5f9] hover:text-[#016098]'
                          }`}
                        >
                          Registro de Docentes
                        </Link>
                      </li>
                      <li>
                        <Link
                          href="/carga/docentes-sin-carga"
                          className={`block px-4 py-2.5 text-sm font-medium rounded-lg transition-colors duration-200 ${
                            isActive('/carga/docentes-sin-carga')
                              ? 'bg-[#016098] text-white'
                              : 'text-[#64748b] hover:bg-[#f1f5f9] hover:text-[#016098]'
                          }`}
                        >
                          Docentes Sin Carga
                        </Link>
                      </li>
                    </ul>
                  )}
                </li>

                <li className="pt-2">
                  <button
                    onClick={() => setMenuEstablecimientoOpen(!menuEstablecimientoOpen)}
                    className={`flex justify-between items-center w-full px-4 py-3 text-sm font-medium rounded-lg transition-colors duration-200 ${
                      menuEstablecimientoOpen ? 'text-[#016098]' : 'text-[#64748b] hover:bg-[#f1f5f9] hover:text-[#016098]'
                    }`}
                  >
                    <span>{isAdmin ? 'Config. Colegio' : 'Mi Establecimiento'}</span>
                    <span className="text-xs">{menuEstablecimientoOpen ? '▼' : '▶'}</span>
                  </button>
                  {menuEstablecimientoOpen && (
                    <ul className="mt-1 space-y-1 pl-4">
                      <li>
                        <Link
                          href="/establecimiento/config"
                          className={`block px-4 py-2.5 text-sm font-medium rounded-lg transition-colors duration-200 ${
                            isActive('/establecimiento/config')
                              ? 'bg-[#016098] text-white'
                              : 'text-[#64748b] hover:bg-[#f1f5f9] hover:text-[#016098]'
                          }`}
                        >
                          Configuración JEC y Cursos
                        </Link>
                      </li>
                      <li>
                        <Link
                          href="/establecimiento/planes"
                          className={`block px-4 py-2.5 text-sm font-medium rounded-lg transition-colors duration-200 ${
                            isActive('/establecimiento/planes')
                              ? 'bg-[#016098] text-white'
                              : 'text-[#64748b] hover:bg-[#f1f5f9] hover:text-[#016098]'
                          }`}
                        >
                          Planes de Estudio
                        </Link>
                      </li>
                    </ul>
                  )}
                </li>
              </>
            )}

            {isAdmin && (
              <li className="pt-2">
                <button
                  onClick={() => setMenuConfigOpen(!menuConfigOpen)}
                  className={`flex justify-between items-center w-full px-4 py-3 text-sm font-medium rounded-lg transition-colors duration-200 ${
                    menuConfigOpen ? 'text-[#016098]' : 'text-[#64748b] hover:bg-[#f1f5f9] hover:text-[#016098]'
                  }`}
                >
                  <span>Administración Global</span>
                  <span className="text-xs">{menuConfigOpen ? '▼' : '▶'}</span>
                </button>
                {menuConfigOpen && (
                  <ul className="mt-1 space-y-1 pl-4">
                    <li>
                      <Link
                        href="/admin/reporte-planificacion"
                        className={`block px-4 py-2.5 text-sm font-medium rounded-lg transition-colors duration-200 ${
                          isActive('/admin/reporte-planificacion')
                            ? 'bg-[#016098] text-white'
                            : 'text-[#64748b] hover:bg-[#f1f5f9] hover:text-[#016098]'
                        }`}
                      >
                        Reporte Planificación
                      </Link>
                    </li>
                    <li>
                      <Link
                        href="/admin/reporte-pie-6535"
                        className={`block px-4 py-2.5 text-sm font-medium rounded-lg transition-colors duration-200 ${
                          isActive('/admin/reporte-pie-6535')
                            ? 'bg-purple-700 text-white'
                            : 'text-[#64748b] hover:bg-purple-50 hover:text-purple-700'
                        }`}
                      >
                        🟣 Reporte PIE 65/35
                      </Link>
                    </li>
                    <li>
                      <Link
                        href="/admin/usuarios"
                        className={`block px-4 py-2.5 text-sm font-medium rounded-lg transition-colors duration-200 ${
                          isActive('/admin/usuarios')
                            ? 'bg-[#016098] text-white'
                            : 'text-[#64748b] hover:bg-[#f1f5f9] hover:text-[#016098]'
                        }`}
                      >
                        Mantenedor Usuarios
                      </Link>
                    </li>
                    <li>
                      <Link
                        href="/config/global"
                        className={`block px-4 py-2.5 text-sm font-medium rounded-lg transition-colors duration-200 ${
                          isActive('/config/global')
                            ? 'bg-[#016098] text-white'
                            : 'text-[#64748b] hover:bg-[#f1f5f9] hover:text-[#016098]'
                        }`}
                      >
                        Configuración Global
                      </Link>
                    </li>
                    <li>
                      <Link
                        href="/config/establecimientos"
                        className={`block px-4 py-2.5 text-sm font-medium rounded-lg transition-colors duration-200 ${
                          isActive('/config/establecimientos')
                            ? 'bg-[#016098] text-white'
                            : 'text-[#64748b] hover:bg-[#f1f5f9] hover:text-[#016098]'
                        }`}
                      >
                        Mantenedor Establecimientos
                      </Link>
                    </li>
                    <li>
                      <Link
                        href="/config/asignaturas"
                        className={`block px-4 py-2.5 text-sm font-medium rounded-lg transition-colors duration-200 ${
                          isActive('/config/asignaturas')
                            ? 'bg-[#016098] text-white'
                            : 'text-[#64748b] hover:bg-[#f1f5f9] hover:text-[#016098]'
                        }`}
                      >
                        Mantenedor Asignaturas
                      </Link>
                    </li>
                    <li>
                      <Link
                        href="/config/actividades-no-lectivas"
                        className={`block px-4 py-2.5 text-sm font-medium rounded-lg transition-colors duration-200 ${
                          isActive('/config/actividades-no-lectivas')
                            ? 'bg-[#016098] text-white'
                            : 'text-[#64748b] hover:bg-[#f1f5f9] hover:text-[#016098]'
                        }`}
                      >
                        Actividades No Lectivas
                      </Link>
                    </li>
                    <li>
                      <Link
                        href="/config/extracurriculares"
                        className={`block px-4 py-2.5 text-sm font-medium rounded-lg transition-colors duration-200 ${
                          pathname === '/config/extracurriculares'
                            ? 'bg-[#016098] text-white'
                            : 'text-[#64748b] hover:bg-[#f1f5f9] hover:text-[#016098]'
                        }`}
                      >
                        Act. Extracurriculares
                      </Link>
                    </li>
                    <li>
                      <Link
                        href="/config/planes"
                        className={`block px-4 py-2.5 text-sm font-medium rounded-lg transition-colors duration-200 ${
                          isActive('/config/planes')
                            ? 'bg-[#016098] text-white'
                            : 'text-[#64748b] hover:bg-[#f1f5f9] hover:text-[#016098]'
                        }`}
                      >
                        Decretos / Planes Base
                      </Link>
                    </li>
                  </ul>
                )}
              </li>
            )}
          </ul>
        </div>

        <div className="p-4 border-t border-[#e2e8f0] space-y-2">
          <button
            className="w-full px-4 py-2 text-sm text-[#016098] bg-blue-50 hover:bg-blue-100 font-medium rounded-lg transition-colors flex items-center justify-center gap-2"
            onClick={() => {
              setCpCurrent('');
              setCpNew('');
              setCpConfirm('');
              setCpError('');
              setShowChangePassModal(true);
            }}
          >
            🔑 Cambiar Contraseña
          </button>
          <button
            className="w-full px-4 py-2 text-sm text-red-600 bg-red-50 hover:bg-red-100 font-medium rounded-lg transition-colors flex items-center justify-center gap-2"
            onClick={() => {
              localStorage.removeItem('user');
              localStorage.removeItem('token');
              localStorage.removeItem('selectedEstablecimientoId');
              logoutUsuario().then(() => {
                window.location.href = '/login';
              });
            }}
          >
            Cerrar Sesión
          </button>
        </div>
      </aside>

      {/* Contenido Principal */}
      <main className="flex-1 overflow-auto h-screen bg-[#f8fafc] p-6 md:p-8 print:p-0 print:h-auto print:overflow-visible">
        {isSlep && (
          <div className="mb-6 bg-teal-50 border border-teal-300 text-teal-900 px-4 py-3 rounded-xl shadow-sm flex items-center gap-3 print:hidden">
            <span className="text-xl">👁️</span>
            <div>
              <p className="text-sm font-bold">
                Perfil SLEP — Modo Solo Lectura
              </p>
              <p className="text-xs text-teal-800">
                Puedes visualizar todos los establecimientos, consultar el Dashboard, Sábana Clásica, Planes de Estudio y descargar certificados PDF o reportes Excel, pero no realizar modificaciones.
              </p>
            </div>
          </div>
        )}
        {!isAdmin && !isSlep && estBloqueado && (
          <div className="mb-6 bg-amber-50 border border-amber-300 text-amber-900 px-4 py-3 rounded-xl shadow-sm flex items-center gap-3 print:hidden">
            <span className="text-xl">🔒</span>
            <div>
              <p className="text-sm font-bold">
                Proceso de Carga Horaria Cerrado — Modo Solo Lectura
              </p>
              <p className="text-xs text-amber-800">
                La Administración Central ha dado por finalizado el proceso de carga de tu establecimiento. Puedes consultar el Dashboard, revisar la Sábana Clásica y descargar certificados PDF o reportes Excel, pero no realizar modificaciones.
              </p>
            </div>
          </div>
        )}
        {children}
      </main>

      {showChangePassModal && (() => {
        const evalRes = evaluatePasswordStrength(cpNew);
        const handleSubmitOwnPass = async (e: React.FormEvent) => {
          e.preventDefault();
          setCpError('');
          if (!cpCurrent) {
            setCpError('Ingresa tu contraseña actual.');
            return;
          }
          if (!evalRes.valid) {
            setCpError(evalRes.firstError || 'La contraseña no cumple los requisitos de seguridad.');
            return;
          }
          if (cpNew !== cpConfirm) {
            setCpError('Las contraseñas nuevas no coinciden.');
            return;
          }
          setCpSaving(true);
          try {
            await changeOwnPassword(cpCurrent, cpNew);
            alert('Contraseña actualizada correctamente.');
            setShowChangePassModal(false);
          } catch (err: any) {
            setCpError(err?.message || 'Error al cambiar contraseña.');
          }
          setCpSaving(false);
        };
        return (
          <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4 print:hidden">
            <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md overflow-hidden">
              <div className="bg-[#016098] text-white px-6 py-4 flex justify-between items-center">
                <h3 className="font-bold text-base">🔑 Cambiar Contraseña</h3>
                <button
                  type="button"
                  onClick={() => setShowChangePassModal(false)}
                  className="text-blue-200 hover:text-white font-bold text-lg"
                >
                  ✕
                </button>
              </div>
              <form onSubmit={handleSubmitOwnPass} className="p-6 space-y-4">
                {cpError && (
                  <div className="bg-red-50 border-l-4 border-red-500 text-red-700 p-3 rounded text-xs font-semibold">
                    {cpError}
                  </div>
                )}
                <div>
                  <label className="block text-xs font-bold text-gray-700 uppercase mb-1">Contraseña Actual</label>
                  <input
                    type="password"
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#016098]"
                    value={cpCurrent}
                    onChange={(e) => setCpCurrent(e.target.value)}
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-gray-700 uppercase mb-1">Nueva Contraseña</label>
                  <input
                    type="password"
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#016098]"
                    placeholder="Mínimo 8 caracteres, mayúscula, número y símbolo"
                    value={cpNew}
                    onChange={(e) => setCpNew(e.target.value)}
                    required
                  />
                  <div className="mt-2 p-2.5 bg-gray-50 border border-gray-200 rounded-lg space-y-1">
                    {evalRes.rules.map((r) => (
                      <div
                        key={r.id}
                        className={`text-[11px] flex items-center gap-1.5 ${
                          r.passed ? 'text-emerald-700 font-semibold' : 'text-gray-500'
                        }`}
                      >
                        <span>{r.passed ? '✓' : '○'}</span>
                        <span>{r.label}</span>
                      </div>
                    ))}
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-bold text-gray-700 uppercase mb-1">Confirmar Nueva Contraseña</label>
                  <input
                    type="password"
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#016098]"
                    value={cpConfirm}
                    onChange={(e) => setCpConfirm(e.target.value)}
                    required
                  />
                </div>
                <div className="flex gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setShowChangePassModal(false)}
                    className="flex-1 px-4 py-2 text-sm bg-gray-100 hover:bg-gray-200 text-gray-700 font-semibold rounded-lg"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={cpSaving}
                    className="flex-1 px-4 py-2 text-sm bg-[#016098] hover:bg-[#014d7a] text-white font-semibold rounded-lg disabled:opacity-50"
                  >
                    {cpSaving ? 'Guardando...' : 'Actualizar Clave'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        );
      })()}
    </div>
  );
}
