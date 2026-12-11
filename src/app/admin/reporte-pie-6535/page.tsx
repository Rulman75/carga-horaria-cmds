'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { getReporteExcedidosPie6535 } from '../../actions';
import * as XLSX from 'xlsx';

export default function ReportePie6535Page() {
  const [isAdmin, setIsAdmin] = useState<boolean | null>(null);
  const [filas, setFilas] = useState<any[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [filtroEst, setFiltroEst] = useState<string>('TODOS');
  const [filtroEstado, setFiltroEstado] = useState<'EXCEDIDOS_JORNADA' | 'EXCEDIDOS_TITULAR' | 'OK' | 'TODOS'>(
    'EXCEDIDOS_JORNADA'
  );
  const [busqueda, setBusqueda] = useState<string>('');

  const cargarDatos = () => {
    setLoading(true);
    getReporteExcedidosPie6535()
      .then(data => {
        setFilas(data || []);
        setLoading(false);
      })
      .catch(() => setLoading(false));
  };

  useEffect(() => {
    const userStr = localStorage.getItem('user');
    let rol = '';
    if (userStr) {
      try {
        rol = JSON.parse(userStr).rol || '';
      } catch {}
    }
    if (rol !== 'ADMIN') {
      setIsAdmin(false);
      setLoading(false);
      return;
    }
    setIsAdmin(true);
    cargarDatos();
  }, []);

  const establecimientosUnicos = useMemo(() => {
    const map = new Map<string, string>();
    for (const f of filas) {
      map.set(String(f.rbd), `${f.rbd} - ${f.establecimiento}`);
    }
    return Array.from(map.entries()).sort((a, b) => a[1].localeCompare(b[1]));
  }, [filas]);

  const filasFiltradas = useMemo(() => {
    const q = busqueda.trim().toUpperCase();
    return filas.filter(f => {
      if (filtroEst !== 'TODOS' && String(f.rbd) !== filtroEst) return false;
      if (filtroEstado === 'EXCEDIDOS_JORNADA' && !f.excedeJornada) return false;
      if (filtroEstado === 'EXCEDIDOS_TITULAR' && !f.excedeTitular) return false;
      if (filtroEstado === 'OK' && f.excedeJornada) return false;
      if (q && !f.docente.toUpperCase().includes(q) && !String(f.rut).toUpperCase().includes(q)) return false;
      return true;
    });
  }, [filas, filtroEst, filtroEstado, busqueda]);

  const stats = useMemo(() => {
    const base = filtroEst === 'TODOS' ? filas : filas.filter(f => String(f.rbd) === filtroEst);
    const total = base.length;
    const excJornada = base.filter(f => f.excedeJornada).length;
    const excTitular = base.filter(f => f.excedeTitular).length;
    const ok = total - excJornada;
    return {
      total,
      excJornada,
      pctExcJornada: total > 0 ? ((excJornada / total) * 100).toFixed(1) : '0.0',
      excTitular,
      pctExcTitular: total > 0 ? ((excTitular / total) * 100).toFixed(1) : '0.0',
      ok,
      pctOk: total > 0 ? ((ok / total) * 100).toFixed(1) : '0.0',
    };
  }, [filas, filtroEst]);

  const mapRowExcel = (r: any) => ({
    RBD: r.rbd,
    ESTABLECIMIENTO: r.establecimiento,
    RUT: r.rut,
    DOCENTE: r.docente,
    CONTRATO: r.contrato,
    'HRS TITULAR': r.horasTitular,
    'TOTAL JORNADA': r.totalJornada,
    'LECT. AULA (PED)': r.lectPedAula,
    'LECT. AULA (CRONO)': r.lectCronoAula,
    'HORAS PIE (CRONO)': r.horasPieCrono,
    'LECT. TOTAL (CRONO)': r.lectCronoTotal,
    'LECT. EQ. PED (SIN RED.)': r.lectPedConPieExacto,
    'RECREO 65/35': r.recreoNuevo,
    'NO LECT. BASE': r.noLectBase,
    'HORAS 65/35 PIE': r.horasPie6535,
    'OTRAS EXTRA': r.otrasExtraCrono,
    COLACIÓN: r.colacion,
    'TOTAL NUEVO (CRONO)': r.totalNuevoExacto,
    'EXCESO VS JORNADA': r.excesoSobreJornada,
    'EXCESO VS TITULAR': r.excesoSobreTitular,
  });

  const handleExportarExcel = () => {
    const base = filtroEst === 'TODOS' ? filas : filas.filter(f => String(f.rbd) === filtroEst);
    const wb = XLSX.utils.book_new();

    const resumenData = [
      { INDICADOR: 'Total Docentes con Horas PIE', CANTIDAD: stats.total, PORCENTAJE: '100%' },
      {
        INDICADOR: 'Excedidos respecto a Total Jornada',
        CANTIDAD: stats.excJornada,
        PORCENTAJE: `${stats.pctExcJornada}%`,
      },
      {
        INDICADOR: 'Excedidos respecto a Horas Titularidad',
        CANTIDAD: stats.excTitular,
        PORCENTAJE: `${stats.pctExcTitular}%`,
      },
      { INDICADOR: 'Dentro de Total Jornada (Cuadrados)', CANTIDAD: stats.ok, PORCENTAJE: `${stats.pctOk}%` },
    ];
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(resumenData), 'Resumen');
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet(base.filter(f => f.excedeJornada).map(mapRowExcel)),
      'Excedidos vs Jornada'
    );
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet(base.filter(f => f.excedeTitular).map(mapRowExcel)),
      'Excedidos vs Titular'
    );
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(base.map(mapRowExcel)), 'Todos con PIE');

    const fecha = new Date().toISOString().slice(0, 10);
    XLSX.writeFile(wb, `Reporte_PIE_65_35_${fecha}.xlsx`);
  };

  if (isAdmin === false) {
    return (
      <div className="p-8 bg-white rounded-xl shadow-sm border border-red-200 text-center">
        <h2 className="text-xl font-bold text-red-600 mb-2">Acceso Restringido</h2>
        <p className="text-sm text-gray-600">Este reporte es exclusivo para Administradores del sistema.</p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6 h-full">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-3">
        <div>
          <h1 className="text-2xl font-bold text-[#016098]">Reporte en Vivo: Impacto PIE en 65/35</h1>
          <p className="text-xs text-gray-500 mt-0.5">
            Seguimiento en tiempo real de docentes con Horas PIE y sus horas <strong>Horas 65/35 PIE</strong> (se
            actualiza automáticamente al guardar ajustes).
          </p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={cargarDatos}
            disabled={loading}
            className="bg-white border border-gray-300 hover:bg-gray-50 text-gray-700 px-3 py-2 rounded-lg text-sm font-medium transition-colors"
          >
            🔄 Actualizar
          </button>
          <button
            onClick={handleExportarExcel}
            disabled={loading || filas.length === 0}
            className="bg-green-600 hover:bg-green-700 text-white px-4 py-2 rounded-lg text-sm font-bold transition-colors disabled:opacity-50"
          >
            📊 Exportar Excel (.xlsx)
          </button>
        </div>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-4 rounded-xl shadow-sm border border-gray-200">
          <span className="text-xs font-bold uppercase text-gray-400">Total Docentes con PIE</span>
          <div className="text-3xl font-extrabold text-[#016098] mt-1">{stats.total}</div>
          <span className="text-xs text-gray-500">En la selección actual</span>
        </div>
        <div className="bg-red-50 p-4 rounded-xl shadow-sm border border-red-200">
          <span className="text-xs font-bold uppercase text-red-700">🔴 Excedidos vs Total Jornada</span>
          <div className="flex items-baseline justify-between mt-1">
            <span className="text-3xl font-extrabold text-red-700">{stats.excJornada}</span>
            <span className="text-sm font-bold bg-red-100 text-red-800 px-2 py-0.5 rounded">{stats.pctExcJornada}%</span>
          </div>
          <span className="text-xs text-red-600">Requieren ajuste de carga</span>
        </div>
        <div className="bg-amber-50 p-4 rounded-xl shadow-sm border border-amber-200">
          <span className="text-xs font-bold uppercase text-amber-800">🟠 Excedidos vs Hrs Titular</span>
          <div className="flex items-baseline justify-between mt-1">
            <span className="text-3xl font-extrabold text-amber-700">{stats.excTitular}</span>
            <span className="text-sm font-bold bg-amber-100 text-amber-800 px-2 py-0.5 rounded">
              {stats.pctExcTitular}%
            </span>
          </div>
          <span className="text-xs text-amber-700">Docentes con titularidad &gt; 0</span>
        </div>
        <div className="bg-emerald-50 p-4 rounded-xl shadow-sm border border-emerald-200">
          <span className="text-xs font-bold uppercase text-emerald-800">🟢 Dentro de Total Jornada</span>
          <div className="flex items-baseline justify-between mt-1">
            <span className="text-3xl font-extrabold text-emerald-700">{stats.ok}</span>
            <span className="text-sm font-bold bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded">{stats.pctOk}%</span>
          </div>
          <span className="text-xs text-emerald-700">Sin exceso de contrato</span>
        </div>
      </div>

      {/* Filtros */}
      <div className="bg-white p-4 rounded-xl shadow-sm border border-gray-200 flex flex-wrap gap-3 items-center justify-between">
        <div className="flex flex-wrap gap-3 items-center">
          <select
            value={filtroEst}
            onChange={e => setFiltroEst(e.target.value)}
            className="border border-gray-300 rounded-lg px-3 py-2 text-xs font-semibold text-gray-800 bg-white max-w-xs"
          >
            <option value="TODOS">🏫 Todos los Establecimientos ({establecimientosUnicos.length})</option>
            {establecimientosUnicos.map(([rbd, label]) => (
              <option key={rbd} value={rbd}>
                {label}
              </option>
            ))}
          </select>

          <select
            value={filtroEstado}
            onChange={e => setFiltroEstado(e.target.value as any)}
            className="border border-gray-300 rounded-lg px-3 py-2 text-xs font-semibold text-gray-800 bg-white"
          >
            <option value="EXCEDIDOS_JORNADA">🔴 Excedidos vs Total Jornada ({stats.excJornada})</option>
            <option value="EXCEDIDOS_TITULAR">🟠 Excedidos vs Hrs Titularidad ({stats.excTitular})</option>
            <option value="OK">🟢 Dentro de Jornada ({stats.ok})</option>
            <option value="TODOS">📋 Todos con Horas PIE ({stats.total})</option>
          </select>
        </div>

        <input
          type="text"
          value={busqueda}
          onChange={e => setBusqueda(e.target.value)}
          placeholder="Buscar por nombre o RUT..."
          className="border border-gray-300 rounded-lg px-3 py-2 text-xs w-64 focus:outline-none focus:border-[#016098]"
        />
      </div>

      {/* Tabla */}
      <div className="flex-1 bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden flex flex-col">
        {loading ? (
          <div className="p-10 text-center text-gray-500">Calculando reporte PIE 65/35 en tiempo real...</div>
        ) : (
          <div className="flex-1 overflow-auto custom-scrollbar">
            <table className="w-full text-xs text-left border-collapse">
              <thead className="bg-slate-100 text-slate-600 uppercase sticky top-0 z-10 whitespace-nowrap">
                <tr>
                  <th className="px-3 py-3 border-b">RBD / Establecimiento</th>
                  <th className="px-3 py-3 border-b">Docente / RUT</th>
                  <th className="px-2 py-3 border-b text-center">Titular</th>
                  <th className="px-2 py-3 border-b text-center">Jornada</th>
                  <th className="px-2 py-3 border-b text-center">Aula Ped</th>
                  <th className="px-2 py-3 border-b text-center">PIE Crono</th>
                  <th className="px-2 py-3 border-b text-center">Eq. Ped</th>
                  <th className="px-2 py-3 border-b text-center">Recreo</th>
                  <th className="px-2 py-3 border-b text-center">NL Base</th>
                  <th className="px-2 py-3 border-b text-center text-purple-700">65/35 PIE</th>
                  <th className="px-2 py-3 border-b text-center font-bold">Total Nuevo</th>
                  <th className="px-2 py-3 border-b text-center text-red-700">Exceso Jornada</th>
                  <th className="px-2 py-3 border-b text-center text-amber-700">Exceso Titular</th>
                </tr>
              </thead>
              <tbody>
                {filasFiltradas.map((r, idx) => (
                  <tr
                    key={`${r.rut}_${r.estId}_${idx}`}
                    className={`border-b hover:bg-slate-50 whitespace-nowrap ${
                      r.excedeJornada ? 'bg-red-50/30' : ''
                    }`}
                  >
                    <td className="px-3 py-2">
                      <div className="font-semibold text-gray-800 truncate max-w-[220px]" title={r.establecimiento}>
                        {r.establecimiento}
                      </div>
                      <div className="text-[10px] text-gray-400">RBD {r.rbd}</div>
                    </td>
                    <td className="px-3 py-2">
                      <div className="font-bold text-gray-800">{r.docente}</div>
                      <div className="text-[10px] text-gray-500">
                        {r.rut} • {r.contrato}
                      </div>
                    </td>
                    <td className="px-2 py-2 text-center font-medium">{r.horasTitular}</td>
                    <td className="px-2 py-2 text-center font-bold text-[#016098]">{r.totalJornada}</td>
                    <td className="px-2 py-2 text-center">{r.lectPedAula}</td>
                    <td className="px-2 py-2 text-center font-semibold text-sky-700">{r.horasPieCrono}</td>
                    <td className="px-2 py-2 text-center font-semibold">{r.lectPedConPieExacto}</td>
                    <td className="px-2 py-2 text-center">{r.recreoNuevo}</td>
                    <td className="px-2 py-2 text-center">{r.noLectBase}</td>
                    <td className="px-2 py-2 text-center font-bold text-purple-700">{r.horasPie6535}</td>
                    <td className="px-2 py-2 text-center font-extrabold text-gray-900">{r.totalNuevoExacto}</td>
                    <td className="px-2 py-2 text-center">
                      {r.excesoSobreJornada > 0 ? (
                        <span className="px-2 py-0.5 rounded bg-red-100 text-red-700 font-bold">
                          +{r.excesoSobreJornada} h
                        </span>
                      ) : (
                        <span className="text-emerald-600 font-bold">OK</span>
                      )}
                    </td>
                    <td className="px-2 py-2 text-center">
                      {r.excesoSobreTitular > 0 ? (
                        <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-800 font-bold">
                          +{r.excesoSobreTitular} h
                        </span>
                      ) : (
                        <span className="text-gray-400">-</span>
                      )}
                    </td>
                  </tr>
                ))}
                {filasFiltradas.length === 0 && (
                  <tr>
                    <td colSpan={13} className="px-6 py-10 text-center text-gray-400">
                      No hay docentes que coincidan con el filtro seleccionado.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
