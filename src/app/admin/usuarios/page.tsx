'use client';
import { useState, useEffect } from 'react';
import { getUsuarios, createUsuario, updateUsuario, deleteUsuario, getEstablecimientosConTipos, resetPassword } from '../../actions';
import { generateRandomInitialPassword } from '@/lib/passwordPolicy';

export default function UsuariosPage() {
  const [usuarios, setUsuarios] = useState<any[]>([]);
  const [establecimientos, setEstablecimientos] = useState<any[]>([]);
  const [editUser, setEditUser] = useState<any>(null);
  
  const [form, setForm] = useState({
    nombre: '',
    email: '',
    password: '',
    rol: 'DIRECTOR',
    establecimientoId: ''
  });
  const [copiado, setCopiado] = useState(false);

  useEffect(() => {
    setForm((prev) => ({ ...prev, password: prev.password || generateRandomInitialPassword() }));
    loadData();
  }, []);

  const loadData = async () => {
    const users = await getUsuarios();
    setUsuarios(users);
    const ests = await getEstablecimientosConTipos();
    setEstablecimientos(ests);
  };

  const handleSave = async () => {
    if (!form.nombre || !form.email || (!editUser && !form.password)) {
      alert("Por favor complete nombre y email (y contraseña inicial para usuarios nuevos).");
      return;
    }
    
    const data = {
      ...form,
      establecimientoId: form.establecimientoId ? Number(form.establecimientoId) : null
    };

    if (editUser) {
      await updateUsuario(editUser.id, data);
    } else {
      const created: any = await createUsuario(data);
      const claveInicial = created?.tempPassword || form.password;
      try {
        await navigator.clipboard.writeText(claveInicial);
        alert(`Usuario creado correctamente.\n\nContraseña inicial aleatoria (ya copiada al portapapeles):\n${claveInicial}\n\nAl ingresar por primera vez deberá cambiarla.`);
      } catch {
        alert(`Usuario creado correctamente.\n\nContraseña inicial aleatoria:\n${claveInicial}\n\nAl ingresar por primera vez deberá cambiarla.`);
      }
    }
    
    setEditUser(null);
    setForm({ nombre: '', email: '', password: generateRandomInitialPassword(), rol: 'DIRECTOR', establecimientoId: '' });
    loadData();
  };

  const handleEdit = (u: any) => {
    setEditUser(u);
    setForm({
      nombre: u.nombre,
      email: u.email,
      password: '',
      rol: u.rol,
      establecimientoId: u.establecimientoId?.toString() || ''
    });
  };

  const handleDelete = async (id: number) => {
    if(confirm('¿Está seguro de eliminar este usuario?')) {
      await deleteUsuario(id);
      loadData();
    }
  };

  const handleResetPassword = async (id: number) => {
    if(confirm('¿Está seguro de generar una nueva contraseña aleatoria temporal? El usuario deberá cambiarla al ingresar.')) {
      const res: any = await resetPassword(id);
      const clave = res?.tempPassword || '';
      try {
        if (clave) await navigator.clipboard.writeText(clave);
        alert(`Contraseña reseteada correctamente.\n\nNueva clave temporal (ya copiada al portapapeles):\n${clave}\n\nEl usuario deberá cambiarla al próximo ingreso.`);
      } catch {
        alert(`Contraseña reseteada correctamente.\n\nNueva clave temporal:\n${clave}\n\nEl usuario deberá cambiarla al próximo ingreso.`);
      }
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col">
      <div className="flex-1 p-8 w-full mx-auto">
        <h1 className="text-3xl font-bold text-[#1e293b] mb-8">Mantenedor de Usuarios</h1>
        
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="md:col-span-1 bg-white p-6 rounded-xl shadow-sm border border-gray-200 h-fit">
            <h2 className="text-lg font-semibold mb-4 text-[#016098]">
              {editUser ? 'Editar Usuario' : 'Nuevo Usuario'}
            </h2>
            
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Nombre</label>
                <input 
                  type="text" 
                  className="w-full border border-gray-300 rounded p-2 text-sm focus:border-[#016098] focus:ring-1 focus:ring-[#016098]"
                  value={form.nombre}
                  onChange={e => setForm({...form, nombre: e.target.value})}
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Email</label>
                <input 
                  type="email" 
                  className="w-full border border-gray-300 rounded p-2 text-sm focus:border-[#016098] focus:ring-1 focus:ring-[#016098]"
                  value={form.email}
                  onChange={e => setForm({...form, email: e.target.value})}
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  {editUser ? 'Nueva Contraseña (opcional)' : 'Contraseña Inicial Aleatoria'}
                </label>
                <div className="flex gap-1.5">
                  <input 
                    type="text" 
                    className="flex-1 border border-gray-300 rounded p-2 text-sm font-mono focus:border-[#016098] focus:ring-1 focus:ring-[#016098]"
                    placeholder={editUser ? 'Dejar vacío para mantener la clave actual' : 'Clave aleatoria'}
                    value={form.password}
                    onChange={e => setForm({...form, password: e.target.value})}
                  />
                  <button
                    type="button"
                    onClick={() => {
                      setForm({ ...form, password: generateRandomInitialPassword() });
                      setCopiado(false);
                    }}
                    className="px-2.5 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded text-xs font-semibold border border-gray-300"
                    title="Generar nueva contraseña aleatoria"
                  >
                    🎲
                  </button>
                  {form.password && (
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText(form.password);
                        setCopiado(true);
                        setTimeout(() => setCopiado(false), 1800);
                      }}
                      className="px-2.5 py-2 bg-blue-50 hover:bg-blue-100 text-[#016098] rounded text-xs font-semibold border border-blue-200"
                      title="Copiar contraseña"
                    >
                      {copiado ? '✓' : '📋'}
                    </button>
                  )}
                </div>
                <p className="text-[11px] text-gray-500 mt-1">
                  {editUser
                    ? 'Si ingresas o generas una nueva clave, el usuario deberá cambiarla al próximo ingreso.'
                    : 'Se genera automáticamente una clave aleatoria. Al ingresar por primera vez, el sistema exigirá cambiarla por una contraseña segura.'}
                </p>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Rol</label>
                <select 
                  className="w-full border border-gray-300 rounded p-2 text-sm focus:border-[#016098] focus:ring-1 focus:ring-[#016098]"
                  value={form.rol}
                  onChange={e => setForm({...form, rol: e.target.value, establecimientoId: e.target.value === 'DIRECTOR' ? form.establecimientoId : ''})}
                >
                  <option value="ADMIN">Administrador (Corporativo)</option>
                  <option value="DIRECTOR">Director (Establecimiento)</option>
                  <option value="SLEP">SLEP (Solo Lectura Global)</option>
                </select>
              </div>
              
              {form.rol === 'DIRECTOR' && (
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Establecimiento</label>
                  <select 
                    className="w-full border border-gray-300 rounded p-2 text-sm focus:border-[#016098] focus:ring-1 focus:ring-[#016098]"
                    value={form.establecimientoId}
                    onChange={e => setForm({...form, establecimientoId: e.target.value})}
                  >
                    <option value="">-- Seleccionar Establecimiento --</option>
                    {establecimientos.map(est => (
                      <option key={est.esedSec} value={est.esedSec}>{est.esedDescripcion}</option>
                    ))}
                  </select>
                </div>
              )}

              <div className="flex gap-2 pt-2">
                <button 
                  onClick={handleSave}
                  className="flex-1 bg-[#016098] text-white py-2 rounded text-sm font-semibold hover:bg-[#014d7a] transition-colors"
                >
                  Guardar
                </button>
                {editUser && (
                  <button 
                    onClick={() => { setEditUser(null); setForm({ nombre: '', email: '', password: generateRandomInitialPassword(), rol: 'DIRECTOR', establecimientoId: '' }); }}
                    className="flex-1 bg-gray-200 text-gray-800 py-2 rounded text-sm font-semibold hover:bg-gray-300 transition-colors"
                  >
                    Cancelar
                  </button>
                )}
              </div>
            </div>
          </div>

          <div className="md:col-span-2 bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-gray-50 border-b border-gray-200">
                    <th className="p-3 text-sm font-semibold text-gray-600">Nombre</th>
                    <th className="p-3 text-sm font-semibold text-gray-600">Email</th>
                    <th className="p-3 text-sm font-semibold text-gray-600">Rol</th>
                    <th className="p-3 text-sm font-semibold text-gray-600">Establecimiento</th>
                    <th className="p-3 text-sm font-semibold text-gray-600 text-center">Acciones</th>
                  </tr>
                </thead>
                <tbody>
                  {usuarios.map(u => (
                    <tr key={u.id} className="border-b border-gray-100 hover:bg-gray-50">
                      <td className="p-3 text-sm text-gray-800">{u.nombre}</td>
                      <td className="p-3 text-sm text-gray-600">{u.email}</td>
                      <td className="p-3 text-sm text-gray-600">
                        <span className={`px-2 py-1 rounded-full text-xs font-bold ${u.rol === 'ADMIN' ? 'bg-purple-100 text-purple-700' : u.rol === 'SLEP' ? 'bg-teal-100 text-teal-800' : 'bg-blue-100 text-[#016098]'}`}>
                          {u.rol}
                        </span>
                      </td>
                      <td className="p-3 text-sm text-gray-600">
                        {u.establecimiento ? u.establecimiento.esedDescripcion : (u.rol === 'SLEP' ? 'Todos (Solo Lectura)' : '-')}
                      </td>
                      <td className="px-4 py-3 flex gap-2 justify-end">
                        <button 
                          onClick={() => handleResetPassword(u.id)}
                          className="text-amber-600 hover:bg-amber-50 px-2 py-1 rounded text-xs font-bold transition-colors"
                        >
                          Reset Pass
                        </button>
                        <button 
                          onClick={() => handleEdit(u)}
                          className="text-[#016098] hover:bg-blue-50 px-2 py-1 rounded text-xs font-bold transition-colors"
                        >
                          Editar
                        </button>
                        <button 
                          onClick={() => handleDelete(u.id)}
                          className="text-red-500 hover:bg-red-50 px-2 py-1 rounded text-xs font-bold transition-colors"
                        >
                          Eliminar
                        </button>
                      </td>
                    </tr>
                  ))}
                  {usuarios.length === 0 && (
                    <tr>
                      <td colSpan={5} className="p-6 text-center text-gray-500 text-sm">
                        No hay usuarios registrados.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
