'use client';
import { useState } from 'react';
import { loginUsuario, changePassword } from '../actions';
import { APP_VERSION, GIT_COMMIT } from '@/lib/version';
import { LEGACY_DEFAULT_PASSWORD, evaluatePasswordStrength } from '@/lib/passwordPolicy';

export default function Login() {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  // Password change state
  const [showChangePass, setShowChangePass] = useState(false);
  const [loggedUser, setLoggedUser] = useState<any>(null);
  const [newPass, setNewPass] = useState('');
  const [newPassConfirm, setNewPassConfirm] = useState('');
  const [showNewPass, setShowNewPass] = useState(false);
  const [showConfirmPass, setShowConfirmPass] = useState(false);

  const proceedLogin = (user: any) => {
    localStorage.setItem('token', 'mock_jwt_token_12345');
    localStorage.setItem('user', JSON.stringify(user));
    if (user.establecimientoId) {
      localStorage.setItem('selectedEstablecimientoId', user.establecimientoId.toString());
    } else {
      localStorage.setItem('selectedEstablecimientoId', ''); // Global view
    }
    window.location.href = '/';
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const user = await loginUsuario(username, password);
      if (user) {
        if (user.debeCambiarPassword || password === LEGACY_DEFAULT_PASSWORD) {
          setLoggedUser(user);
          setShowChangePass(true);
        } else {
          proceedLogin(user);
        }
      } else {
        setError('Credenciales incorrectas. Verifica tu correo y contraseña.');
      }
    } catch (err: any) {
      setError('Error al iniciar sesión: ' + (err.message || ''));
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const passEval = evaluatePasswordStrength(newPass);

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!passEval.valid) {
      setError(passEval.firstError || 'La contraseña no cumple los requisitos de seguridad.');
      return;
    }
    if (newPass !== newPassConfirm) {
      setError('Las contraseñas no coinciden.');
      return;
    }
    setLoading(true);
    try {
      await changePassword(loggedUser.id, newPass);
      const updatedUser = { ...loggedUser, debeCambiarPassword: false };
      proceedLogin(updatedUser);
    } catch (err: any) {
      setError(err.message || 'Error al actualizar contraseña.');
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen w-full bg-[#f4f7f6] flex flex-col justify-center items-center p-4 fixed inset-0 z-50 overflow-y-auto">
      <div className="w-full max-w-4xl bg-white rounded-2xl shadow-xl border border-gray-100 overflow-hidden flex flex-col md:flex-row">
        {/* Panel Izquierdo Corporativo */}
        <div className="md:w-1/2 bg-[#016098] text-white p-8 md:p-10 flex flex-col justify-between relative overflow-hidden">
          {/* Círculos decorativos */}
          <div className="pointer-events-none absolute -top-20 -left-20 w-64 h-64 rounded-full bg-white opacity-5" />
          <div className="pointer-events-none absolute -bottom-20 -right-20 w-80 h-80 rounded-full bg-[#39BABD] opacity-20" />

          <div className="relative z-10 flex flex-col items-center text-center">
            <div className="bg-white p-3 rounded-xl shadow-md w-36 h-32 flex items-center justify-center mb-5">
              <img
                src="/logo-oficial.png"
                alt="Logo CMDS"
                className="max-w-full max-h-full object-contain"
              />
            </div>

            <h1 className="text-3xl font-extrabold tracking-wide text-white">CMDS</h1>
            <h2 className="text-base font-medium text-blue-100 mt-1">
              Corporación Municipal de Desarrollo Social
            </h2>

            <div className="mt-7 flex flex-col items-center">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-[#39BABD]/25 border border-[#39BABD]/40 text-blue-50">
                <svg className="w-3.5 h-3.5 text-[#39BABD]" fill="none" stroke="currentColor" strokeWidth="2.2" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
                  <path strokeLinecap="round" strokeLinejoin="round" d="m9 12 2 2 4-4" />
                </svg>
                Gestión Docente 2027
              </span>

              <h3 className="text-xl font-extrabold leading-snug text-white mt-3 max-w-xs">
                Sistema de Gestión de Carga Horaria Docente
              </h3>

              <span
                className="mt-4 inline-block px-3 py-1 rounded-full bg-white/15 border border-white/20 text-xs font-mono text-blue-50 tracking-wide"
                title={
                  GIT_COMMIT
                    ? `Versión v${APP_VERSION} (${GIT_COMMIT}) · Sistema de Carga Horaria Docente CMDS`
                    : `Versión v${APP_VERSION} · Sistema de Carga Horaria Docente CMDS`
                }
              >
                Versión v{APP_VERSION}
              </span>
            </div>
          </div>

          <p className="relative z-10 text-[11px] text-blue-200 text-center mt-8">
            &copy; 2026 CMDS Antofagasta — Unidad de Tecnologías de la Información (TI).
          </p>
        </div>

        {/* Panel Derecho (Formulario) */}
        <div className="md:w-1/2 bg-white p-8 md:p-11 flex flex-col justify-center">
          {!showChangePass ? (
            <>
              <div className="mb-7">
                <h3 className="text-2xl font-extrabold text-[#1e293b]">Iniciar Sesión</h3>
                <p className="text-sm text-gray-500 mt-1">
                  Ingresa tus credenciales institucionales para continuar
                </p>
              </div>

              {error && (
                <div className="bg-red-50 border-l-4 border-red-500 text-red-700 p-3.5 rounded-lg mb-5 text-xs font-semibold">
                  {error}
                </div>
              )}

              <form onSubmit={handleLogin} className="space-y-5">
                <div>
                  <label
                    className="block text-xs font-bold uppercase tracking-wide text-[#1e293b] mb-1.5"
                    htmlFor="username"
                  >
                    Usuario o Correo Institucional
                  </label>
                  <div className="relative">
                    <span className="pointer-events-none absolute inset-y-0 left-0 pl-3.5 flex items-center text-gray-400">
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
                        <circle cx="12" cy="7" r="4" />
                      </svg>
                    </span>
                    <input
                      id="username"
                      type="text"
                      placeholder="Correo institucional"
                      className="w-full pl-10 pr-4 py-2.5 bg-[#f8fafc] border border-gray-300 rounded-lg text-sm text-[#1e293b] placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-[#016098] focus:border-transparent focus:bg-white transition"
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      required
                    />
                  </div>
                </div>

                <div>
                  <label
                    className="block text-xs font-bold uppercase tracking-wide text-[#1e293b] mb-1.5"
                    htmlFor="password"
                  >
                    Contraseña Segura
                  </label>
                  <div className="relative">
                    <span className="pointer-events-none absolute inset-y-0 left-0 pl-3.5 flex items-center text-gray-400">
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                        <rect width="18" height="11" x="3" y="11" rx="2" ry="2" />
                        <path strokeLinecap="round" strokeLinejoin="round" d="M7 11V7a5 5 0 0 1 10 0v4" />
                      </svg>
                    </span>
                    <input
                      id="password"
                      type={showPassword ? 'text' : 'password'}
                      placeholder="••••••••••••"
                      className="w-full pl-10 pr-10 py-2.5 bg-[#f8fafc] border border-gray-300 rounded-lg text-sm text-[#1e293b] placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-[#016098] focus:border-transparent focus:bg-white transition"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      required
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-gray-400 hover:text-[#016098] transition-colors"
                      tabIndex={-1}
                      aria-label={showPassword ? 'Ocultar contraseña' : 'Ver contraseña'}
                    >
                      {showPassword ? (
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24" />
                          <line x1="1" x2="23" y1="1" y2="23" />
                        </svg>
                      ) : (
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                          <circle cx="12" cy="12" r="3" />
                        </svg>
                      )}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full bg-[#016098] hover:bg-[#024a8d] text-white font-bold text-sm py-3 px-4 rounded-lg shadow-md hover:shadow-lg transition-all disabled:opacity-60 mt-2"
                >
                  {loading ? 'Ingresando...' : 'Iniciar Sesión'}
                </button>
              </form>
            </>
          ) : (
            <>
              <div className="mb-5">
                <h3 className="text-2xl font-extrabold text-[#1e293b]">Actualizar Contraseña</h3>
                <p className="text-xs text-amber-900 mt-2 bg-amber-50 border-l-4 border-amber-400 p-3 rounded-lg">
                  Por seguridad, debes cambiar tu contraseña temporal antes de ingresar al sistema.
                </p>
              </div>

              {error && (
                <div className="bg-red-50 border-l-4 border-red-500 text-red-700 p-3.5 rounded-lg mb-5 text-xs font-semibold">
                  {error}
                </div>
              )}

              <form onSubmit={handleChangePassword} className="space-y-4">
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wide text-[#1e293b] mb-1.5">
                    Nueva Contraseña Segura
                  </label>
                  <div className="relative">
                    <span className="pointer-events-none absolute inset-y-0 left-0 pl-3.5 flex items-center text-gray-400">
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                        <rect width="18" height="11" x="3" y="11" rx="2" ry="2" />
                        <path strokeLinecap="round" strokeLinejoin="round" d="M7 11V7a5 5 0 0 1 10 0v4" />
                      </svg>
                    </span>
                    <input
                      type={showNewPass ? 'text' : 'password'}
                      placeholder="••••••••••••"
                      className="w-full pl-10 pr-10 py-2.5 bg-[#f8fafc] border border-gray-300 rounded-lg text-sm text-[#1e293b] placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-[#016098] focus:border-transparent focus:bg-white transition"
                      value={newPass}
                      onChange={(e) => setNewPass(e.target.value)}
                      required
                    />
                    <button
                      type="button"
                      onClick={() => setShowNewPass((prev) => !prev)}
                      className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-gray-400 hover:text-[#016098]"
                      tabIndex={-1}
                    >
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                        <circle cx="12" cy="12" r="3" />
                      </svg>
                    </button>
                  </div>

                  <div className="mt-2.5 p-3 bg-[#f8fafc] border border-gray-200 rounded-lg space-y-1">
                    <p className="text-[11px] font-bold text-gray-600 uppercase mb-1">
                      Requisitos de seguridad:
                    </p>
                    {passEval.rules.map((r) => (
                      <div
                        key={r.id}
                        className={`text-xs flex items-center gap-1.5 ${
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
                  <label className="block text-xs font-bold uppercase tracking-wide text-[#1e293b] mb-1.5">
                    Confirmar Contraseña
                  </label>
                  <div className="relative">
                    <span className="pointer-events-none absolute inset-y-0 left-0 pl-3.5 flex items-center text-gray-400">
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                        <rect width="18" height="11" x="3" y="11" rx="2" ry="2" />
                        <path strokeLinecap="round" strokeLinejoin="round" d="M7 11V7a5 5 0 0 1 10 0v4" />
                      </svg>
                    </span>
                    <input
                      type={showConfirmPass ? 'text' : 'password'}
                      placeholder="••••••••••••"
                      className="w-full pl-10 pr-10 py-2.5 bg-[#f8fafc] border border-gray-300 rounded-lg text-sm text-[#1e293b] placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-[#016098] focus:border-transparent focus:bg-white transition"
                      value={newPassConfirm}
                      onChange={(e) => setNewPassConfirm(e.target.value)}
                      required
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirmPass((prev) => !prev)}
                      className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-gray-400 hover:text-[#016098]"
                      tabIndex={-1}
                    >
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                        <circle cx="12" cy="12" r="3" />
                      </svg>
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full bg-[#016098] hover:bg-[#024a8d] text-white font-bold text-sm py-3 px-4 rounded-lg shadow-md hover:shadow-lg transition-all disabled:opacity-60 mt-2"
                >
                  {loading ? 'Guardando...' : 'Guardar e Ingresar'}
                </button>
              </form>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
