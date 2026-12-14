'use client';

import React, { useState, useEffect } from 'react';
import { getDatosDocentesPage } from '../../actions';
import { abrirVentanaImpresionCertificados } from '@/lib/pdfCertificado';
import { getEscenarioVisualizacion } from '@/lib/modoPie6535';
import * as XLSX from 'xlsx';

export default function DocentesSinCargaPage() {
  const [docentes, setDocentes] = useState<any[]>([]);
  const [todasCargas, setTodasCargas] = useState<any[]>([]);
  const [estConfig, setEstConfig] = useState<any>(null);
  const [grados, setGrados] = useState<any[]>([]);
  const [todasAsignaturas, setTodasAsignaturas] = useState<any[]>([]);
  const [actividadesNL, setActividadesNL] = useState<any[]>([]);
  const [actividadesExt, setActividadesExt] = useState<any[]>([]);
  const [tablaConversion, setTablaConversion] = useState<any[]>([]);
  const [establecimientoId, setEstablecimientoId] = useState<number>(2);
  const [loading, setLoading] = useState<boolean>(true);

  useEffect(() => {
    const estId = Number(localStorage.getItem('selectedEstablecimientoId')) || 2;
    setEstablecimientoId(estId);
    getDatosDocentesPage(estId, getEscenarioVisualizacion()).then((data: any) => {
      setDocentes(data.docentes || []);
      setTodasCargas(data.todasCargas || []);
      setEstConfig(data.estConfig || null);
      setGrados(data.grados || []);
      setTodasAsignaturas(data.todasAsignaturas || []);
      setActividadesNL(data.actividadesNL || []);
      setActividadesExt(data.actividadesExt || []);
      setTablaConversion(data.tablaConversion || []);
      setLoading(false);
    });
  }, []);

  const docentesSinCarga = docentes.filter(d => !todasCargas.some(c => c.docenteId === d.id));

  const handleImprimirIndividual = (doc: any) => {
    const rel =
      doc.establecimientos?.find((r: any) => r.establecimientoId === establecimientoId) ||
      doc.establecimientos?.[0];
    abrirVentanaImpresionCertificados(
      [
        {
          docente: doc,
          cargasDocente: [],
          observacionCarga: rel?.observacionCarga || '',
          estadoSituacionCarga: 'SIN_CARGA',
        },
      ],
      {
        estName: estConfig?.esedDescripcion || 'Establecimiento Educativo',
        directorName: estConfig?.nombreDirector || 'Director(a)',
        grados,
        todasAsignaturas,
        actividadesNL,
        actividadesExt,
        tablaConversion,
      },
      `Certificado Sin Carga - ${doc.apellidos}`
    );
  };

  const handleImprimirTodosSinCarga = () => {
    abrirVentanaImpresionCertificados(
      docentesSinCarga.map(doc => {
        const rel =
          doc.establecimientos?.find((r: any) => r.establecimientoId === establecimientoId) ||
          doc.establecimientos?.[0];
        return {
          docente: doc,
          cargasDocente: [],
          observacionCarga: rel?.observacionCarga || '',
          estadoSituacionCarga: 'SIN_CARGA',
        };
      }),
      {
        estName: estConfig?.esedDescripcion || 'Establecimiento Educativo',
        directorName: estConfig?.nombreDirector || 'Director(a)',
        grados,
        todasAsignaturas,
        actividadesNL,
        actividadesExt,
        tablaConversion,
      },
      `Docentes Sin Carga - ${estConfig?.esedDescripcion || 'Establecimiento'}`
    );
  };

  const exportToExcel = () => {
    const dataToExport = docentesSinCarga.map(d => ({
      RUT: d.rut,
      NOMBRES: d.nombres,
      'APELLIDO PATERNO': d.apellidoPaterno,
      'APELLIDO MATERNO': d.apellidoMaterno,
      CONTRATO: d.contrato,
      'HRS TITULAR': d.horasTitular,
      'HRS CONTRATO': d.horasContrato,
      'TOTAL JORNADA': d.totalJornada,
      ESTADO: '2 - SIN CARGA HORARIA',
      GLOSA: 'NO RENOVACIÓN DE CONTRATO AÑO 2027',
    }));
    const worksheet = XLSX.utils.json_to_sheet(dataToExport);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Docentes_Sin_Carga');
    XLSX.writeFile(workbook, 'Docentes_Sin_Carga_2027.xlsx');
  };

  if (loading) {
    return <div className="p-8 text-center text-gray-500">Cargando listado de docentes sin carga...</div>;
  }

  return (
    <div className="flex flex-col gap-6 h-full">
      <div className="flex justify-between items-center flex-wrap gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-[#016098]">Docentes Sin Carga Horaria (Estado 2)</h1>
          <p className="text-xs text-gray-500 mt-0.5">
            Establecimiento: <strong>{estConfig?.esedDescripcion || 'Seleccionado'}</strong> | Glosa de impresión:{' '}
            <strong className="text-rose-700">&ldquo;NO RENOVACIÓN DE CONTRATO AÑO 2027&rdquo;</strong>
          </p>
        </div>

        <div className="flex gap-2 flex-wrap">
          <button
            onClick={handleImprimirTodosSinCarga}
            disabled={docentesSinCarga.length === 0}
            className="bg-[#016098] hover:bg-blue-800 text-white px-4 py-2 rounded-lg text-sm font-medium transition-colors flex items-center gap-2 disabled:opacity-50"
          >
            📚 Imprimir Todos los PDF Sin Carga ({docentesSinCarga.length})
          </button>
          <button
            onClick={exportToExcel}
            disabled={docentesSinCarga.length === 0}
            className="bg-green-600 hover:bg-green-700 text-white px-4 py-2 rounded-lg text-sm font-medium transition-colors flex items-center gap-2 disabled:opacity-50"
          >
            📊 Exportar Excel
          </button>
        </div>
      </div>

      <div className="flex-1 bg-white rounded-xl shadow-sm border border-[#e2e8f0] overflow-hidden flex flex-col">
        <div className="p-4 border-b border-[#e2e8f0] bg-rose-50/40 flex justify-between items-center">
          <span className="text-sm text-rose-900 font-medium">
            Total de docentes en estado <strong>2 - SIN CARGA HORARIA</strong> en este establecimiento:{' '}
            <strong>{docentesSinCarga.length}</strong>
          </span>
        </div>

        <div className="flex-1 overflow-auto custom-scrollbar">
          <table className="w-full text-sm text-left">
            <thead className="text-[11px] text-[#64748b] uppercase bg-[#f1f5f9] sticky top-0 shadow-sm z-10 whitespace-nowrap">
              <tr>
                <th className="px-4 py-3">RUT</th>
                <th className="px-4 py-3">Nombres</th>
                <th className="px-4 py-3">Ape. Paterno</th>
                <th className="px-4 py-3">Ape. Materno</th>
                <th className="px-4 py-3 text-center">Contrato</th>
                <th className="px-4 py-3 text-center">Total Jornada</th>
                <th className="px-4 py-3 text-center">Estado</th>
                <th className="px-4 py-3 text-center">Glosa PDF</th>
                <th className="px-4 py-3 text-center">Acción</th>
              </tr>
            </thead>
            <tbody>
              {docentesSinCarga.map(docente => (
                <tr key={docente.id} className="border-b border-[#e2e8f0] hover:bg-rose-50/30 whitespace-nowrap">
                  <td className="px-4 py-3 font-mono text-xs text-[#64748b]">{docente.rut}</td>
                  <td className="px-4 py-3 font-medium text-[#1e293b]">{docente.nombres}</td>
                  <td className="px-4 py-3 font-semibold text-[#1e293b]">{docente.apellidoPaterno}</td>
                  <td className="px-4 py-3 text-[#1e293b]">{docente.apellidoMaterno}</td>
                  <td className="px-4 py-3 text-center text-xs">
                    <span className="px-2 py-1 rounded border bg-gray-100 text-gray-700 border-gray-200">
                      {docente.contrato || 'N/A'}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-center font-bold text-[#016098]">
                    {docente.totalJornada || docente.horasTitular || '-'}
                  </td>
                  <td className="px-4 py-3 text-center">
                    <span className="px-2.5 py-1 rounded text-xs font-bold border bg-rose-100 text-rose-800 border-rose-300">
                      2 - SIN CARGA HORARIA
                    </span>
                  </td>
                  <td className="px-4 py-3 text-center text-xs font-semibold text-gray-700">
                    NO RENOVACIÓN DE CONTRATO AÑO 2027
                  </td>
                  <td className="px-4 py-3 text-center">
                    <button
                      onClick={() => handleImprimirIndividual(docente)}
                      className="px-3 py-1.5 rounded text-xs font-bold bg-[#016098] hover:bg-blue-800 text-white shadow-sm transition-colors"
                    >
                      🖨️ Imprimir PDF
                    </button>
                  </td>
                </tr>
              ))}
              {docentesSinCarga.length === 0 && (
                <tr>
                  <td colSpan={9} className="px-6 py-10 text-center text-gray-400">
                    No hay docentes sin carga horaria en este establecimiento.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
