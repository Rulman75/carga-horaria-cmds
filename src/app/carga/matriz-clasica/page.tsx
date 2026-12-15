'use client';
import React, { useState, useEffect } from 'react';
import { getDatosSabanaClasica } from '../../actions';
import { lookupTablaConversionExacta } from '@/lib/conversion6535';
import { EscenarioVisualizacion, getEscenarioVisualizacion } from '@/lib/modoPie6535';

export default function SabanaClasicaPage() {
  const parseCronoToDecimal = (crono: string) => {
    if (!crono) return 0;
    const p = crono.split(':');
    if (p.length !== 2) return 0;
    return parseInt(p[0]) + parseInt(p[1]) / 60;
  };
  const [ESTABLECIMIENTO_ID, setEstablecimientoId] = useState<number | null>(null);
  const [docentes, setDocentes] = useState<any[]>([]);
  const [cargas, setCargas] = useState<any[]>([]);
  const [grados, setGrados] = useState<any[]>([]);
  const [tablaConversion, setTablaConversion] = useState<any[]>([]);
  const [catAnl, setCatAnl] = useState<any[]>([]);
  const [catExt, setCatExt] = useState<any[]>([]);
  const [config, setConfig] = useState<any>(null);
  const [escenario, setEscenarioState] = useState<EscenarioVisualizacion>('ESTANDAR');
  const [mostrarCursos, setMostrarCursos] = useState<boolean>(false);
  const mostrarPieEnLectivas = escenario === 'PIE_NO_6535' || escenario === 'PIE_6535';
  const imputarPie6535 = escenario === 'PIE_6535';

  const formatCursoCorto = (gradoDesc?: string, letra?: string | null) => {
    const raw = (gradoDesc || '').trim();
    const upper = raw.toUpperCase();
    let base = raw;
    if (upper.includes('PRE-K') || upper.includes('PREK') || upper.includes('NT1')) {
      base = 'PK';
    } else if (upper.includes('KINDER') || upper.includes('KÍNDER') || upper.includes('NT2')) {
      base = 'K';
    } else {
      const m = raw.match(/(\d+)/);
      if (m) {
        const num = m[1];
        if (upper.includes('MEDIA') || upper.includes('MEDIO')) base = `${num}°M`;
        else if (upper.includes('BAS') || upper.includes('BÁS')) base = `${num}°B`;
        else base = `${num}°`;
      }
    }
    const l = (letra || '').trim().toUpperCase();
    return l ? `${base} ${l}` : base;
  };

  const formatHorasCorto = (h: number) => {
    const rounded = Math.round(h * 100) / 100;
    return `${rounded}h`;
  };

  useEffect(() => {
    const estId = Number(localStorage.getItem('selectedEstablecimientoId')) || 2;
    const esc = getEscenarioVisualizacion();
    setEstablecimientoId(estId);
    setEscenarioState(esc);
    getDatosSabanaClasica(estId, esc).then((data) => {
      setDocentes(data.docentes);
      setCargas(data.cargas);
      setGrados(data.grados);
      setTablaConversion(data.tablaConversion);
      setCatAnl(data.catAnl);
      setCatExt(data.catExt);
      setConfig(data.config);
    });
  }, []);

  const docentesMap: Record<number, any> = {};

  // Inicializar docentes
  docentes.forEach(d => {
    const contratoHoras = d.totalDefinitivo || d.totalJornada || d.horasTitular || 0;
    const colacion = contratoHoras >= 30 ? (config?.horasColacion || 2) : 1;
    docentesMap[d.id] = {
      ...d,
      contratoHoras,
      colacion,
      asignaturasBase: {},
      asignaturasJec: {},
      _combinadosBase: {},
      _combinadosJec: {},
      _detalleBase: {},
      _detalleJec: {},
      tooltipBase: {},
      tooltipJec: {},
      resumenCursos: [],
      anls: {},
      extras: {},
      totalAnlCrono: 0,
      totalExtraCrono: 0,
      horasPieCrono: 0
    };
  });

  const asignaturasBaseSet = new Set<string>();
  const asignaturasJecSet = new Set<string>();
  const anlSet = new Set<string>();
  const extSet = new Set<string>();

  cargas.forEach(c => {
    const d = docentesMap[c.docenteId];
    if (!d) return;

    if (c.tipoCarga === 'LECTIVA') {
      const isJec = c.asignatura?.esTallerJec || false;
      const asigDesc = (c.asignatura?.asigDescripcion || 'Desconocida') + (c.especialidad ? ` (${c.especialidad})` : '');
      
      const asigKey = `${c.asignaturaCod}|${asigDesc}`;
      if (isJec) asignaturasJecSet.add(asigKey);
      else asignaturasBaseSet.add(asigKey);

      const cursoEtiqueta = formatCursoCorto(c.grado?.grteDescrip, c.letraCurso);
      const targetDetalle = isJec ? d._detalleJec : d._detalleBase;
      if (!targetDetalle[asigKey]) targetDetalle[asigKey] = { normales: [], combinados: {} };

      if (c.esCombinado && c.grupoCombinado) {
        const g = c.grupoCombinado.toUpperCase().trim();
        const combKey = `${asigKey}|${g}`;
        
        if (isJec) {
          if (!d._combinadosJec[combKey]) d._combinadosJec[combKey] = [];
          d._combinadosJec[combKey].push(c.horasAllocadas);
        } else {
          if (!d._combinadosBase[combKey]) d._combinadosBase[combKey] = [];
          d._combinadosBase[combKey].push(c.horasAllocadas);
        }
        if (!targetDetalle[asigKey].combinados[g]) {
          targetDetalle[asigKey].combinados[g] = { cursos: [], maxHoras: 0 };
        }
        if (cursoEtiqueta && !targetDetalle[asigKey].combinados[g].cursos.includes(cursoEtiqueta)) {
          targetDetalle[asigKey].combinados[g].cursos.push(cursoEtiqueta);
        }
        targetDetalle[asigKey].combinados[g].maxHoras = Math.max(
          targetDetalle[asigKey].combinados[g].maxHoras,
          c.horasAllocadas
        );
      } else {
        if (isJec) d.asignaturasJec[asigKey] = (d.asignaturasJec[asigKey] || 0) + c.horasAllocadas;
        else d.asignaturasBase[asigKey] = (d.asignaturasBase[asigKey] || 0) + c.horasAllocadas;
        const desdobleTag = c.esDesdoble && c.grupoDesdoble ? ` [G${c.grupoDesdoble}]` : '';
        targetDetalle[asigKey].normales.push({
          curso: `${cursoEtiqueta}${desdobleTag}`.trim(),
          horas: c.horasAllocadas
        });
      }
    } else if (c.tipoCarga === 'NO_LECTIVA') {
      const anlDesc = c.actividadNoLectiva?.descripcion || 'No Lectiva';
      const finan = c.financiamiento || 'Normal';
      const key = `${c.actividadNoLectivaId}|${anlDesc}|${finan}`;
      anlSet.add(key);
      d.anls[key] = (d.anls[key] || 0) + c.horasAllocadas;
      d.totalAnlCrono += c.horasAllocadas;
    } else if (c.tipoCarga === 'EXTRACURRICULAR') {
      const extDesc = c.actividadExtracurricular?.descripcion || 'Extracurricular';
      if (mostrarPieEnLectivas && (c.actividadExtracurricularId === 9 || extDesc.trim().toUpperCase() === 'HORAS PIE')) {
        d.horasPieCrono += c.horasAllocadas;
      } else {
        const finan = c.financiamiento || 'Normal';
        const key = `${c.actividadExtracurricularId}|${extDesc}|${finan}`;
        extSet.add(key);
        d.extras[key] = (d.extras[key] || 0) + c.horasAllocadas;
        d.totalExtraCrono += c.horasAllocadas;
      }
    }
  });

  // Apply Math.max for combined classes and build course summaries + tooltips
  const buildDetalleString = (entry: { normales: { curso: string; horas: number }[]; combinados: Record<string, { cursos: string[]; maxHoras: number }> }) => {
    const partes: string[] = [];
    // Agrupar normales con el mismo curso por si hay filas duplicadas
    const byCurso = new Map<string, number>();
    for (const item of entry.normales) {
      const k = item.curso || 'S/C';
      byCurso.set(k, (byCurso.get(k) || 0) + item.horas);
    }
    Array.from(byCurso.entries())
      .sort((a, b) => a[0].localeCompare(b[0], 'es', { numeric: true }))
      .forEach(([curso, hrs]) => {
        partes.push(`${curso} (${formatHorasCorto(hrs)})`);
      });

    Object.entries(entry.combinados)
      .sort((a, b) => a[0].localeCompare(b[0], 'es', { numeric: true }))
      .forEach(([, grp]) => {
        const cursosStr = [...grp.cursos].sort((a, b) => a.localeCompare(b, 'es', { numeric: true })).join(', ');
        partes.push(`${cursosStr} [Comb] (${formatHorasCorto(grp.maxHoras)})`);
      });

    return partes.join(', ');
  };

  Object.values(docentesMap).forEach((d: any) => {
    for (const combKey in d._combinadosBase) {
      const asigKey = combKey.substring(0, combKey.lastIndexOf('|'));
      d.asignaturasBase[asigKey] = (d.asignaturasBase[asigKey] || 0) + Math.max(...d._combinadosBase[combKey]);
    }
    for (const combKey in d._combinadosJec) {
      const asigKey = combKey.substring(0, combKey.lastIndexOf('|'));
      d.asignaturasJec[asigKey] = (d.asignaturasJec[asigKey] || 0) + Math.max(...d._combinadosJec[combKey]);
    }

    const resumen: { asignatura: string; detalle: string; esJec: boolean }[] = [];
    Object.keys(d._detalleBase)
      .sort((a, b) => (a.split('|')[1] || '').localeCompare(b.split('|')[1] || '', 'es'))
      .forEach((asigKey) => {
        const desc = asigKey.split('|')[1] || '';
        const det = buildDetalleString(d._detalleBase[asigKey]);
        if (det) {
          d.tooltipBase[asigKey] = `${desc}: ${det}`;
          resumen.push({ asignatura: desc, detalle: det, esJec: false });
        }
      });
    Object.keys(d._detalleJec)
      .sort((a, b) => (a.split('|')[1] || '').localeCompare(b.split('|')[1] || '', 'es'))
      .forEach((asigKey) => {
        const desc = asigKey.split('|')[1] || '';
        const det = buildDetalleString(d._detalleJec[asigKey]);
        if (det) {
          d.tooltipJec[asigKey] = `${desc} (JEC): ${det}`;
          resumen.push({ asignatura: desc, detalle: det, esJec: true });
        }
      });
    d.resumenCursos = resumen;
  });

  const colsBase = Array.from(asignaturasBaseSet).map(x => ({ key: x, desc: x.split('|')[1] })).sort((a,b) => String(a.desc || "").localeCompare(String(b.desc || "")));
  const colsJec = Array.from(asignaturasJecSet).map(x => ({ key: x, desc: x.split('|')[1] })).sort((a,b) => String(a.desc || "").localeCompare(String(b.desc || "")));
  const colsAnl = Array.from(anlSet).map(x => {
    const p = x.split('|');
    return { key: x, desc: p[1], finan: p[2] };
  }).sort((a,b) => String(a.desc || "").localeCompare(String(b.desc || "")));
  const colsExt = Array.from(extSet).map(x => {
    const p = x.split('|');
    return { key: x, desc: p[1], finan: p[2] };
  }).sort((a,b) => String(a.desc || "").localeCompare(String(b.desc || "")));

  const docentesArray = Object.values(docentesMap).sort((a,b) => String(a.apellidos || "").localeCompare(String(b.apellidos || "")));

  // Acumuladores de totales por columna
  let totalContratoCol = 0;
  let totalColacionCol = 0;
  const totalesBaseCol: Record<string, number> = {};
  let totalSumBaseCol = 0;
  const totalesJecCol: Record<string, number> = {};
  let totalSumJecCol = 0;
  let totalAulaPedCol = 0;
  let totalPieCronoCol = 0;
  let totalRecreoCronoCol = 0;
  let totalAnlMarcoCronoCol = 0;
  const totalesAnlCol: Record<string, number> = {};
  let totalAnlCronoCol = 0;
  let totalJornadaSemanalCol = 0;
  const totalesExtCol: Record<string, number> = {};
  let totalExtCronoCol = 0;
  let totalAsignadoCronoCol = 0;

  const filasCalculadas = docentesArray.map(doc => {
    let sumBase = 0;
    colsBase.forEach(c => {
      const val = doc.asignaturasBase[c.key] ? Math.round(doc.asignaturasBase[c.key]) : 0;
      sumBase += doc.asignaturasBase[c.key] || 0;
      totalesBaseCol[c.key] = (totalesBaseCol[c.key] || 0) + val;
    });

    let sumJec = 0;
    colsJec.forEach(c => {
      const val = doc.asignaturasJec[c.key] ? Math.round(doc.asignaturasJec[c.key]) : 0;
      sumJec += doc.asignaturasJec[c.key] || 0;
      totalesJecCol[c.key] = (totalesJecCol[c.key] || 0) + val;
    });

    const totalAulaPed = sumBase + sumJec;
    const totalAnlCrono = doc.totalAnlCrono;
    const totalExtCrono = doc.totalExtraCrono;

    colsAnl.forEach(c => {
      const val = doc.anls[c.key] ? Math.round(doc.anls[c.key]) : 0;
      totalesAnlCol[c.key] = (totalesAnlCol[c.key] || 0) + val;
    });

    colsExt.forEach(c => {
      const val = doc.extras[c.key] ? Math.round(doc.extras[c.key]) : 0;
      totalesExtCol[c.key] = (totalesExtCol[c.key] || 0) + val;
    });

    let anlMarcoCrono: number | string = '-';
    let recreoCrono: number | string = '-';
    let recreoDecimal = 0;
    if (imputarPie6535) {
      const lectPedConPieExacto = totalAulaPed + ((doc.horasPieCrono || 0) * 60) / 45;
      if (lectPedConPieExacto > 0) {
        const conv = lookupTablaConversionExacta(tablaConversion, lectPedConPieExacto);
        anlMarcoCrono = Math.round(conv.noLectivasDecimal);
        recreoCrono = Math.round(conv.recreoDecimal);
        recreoDecimal = conv.recreoDecimal;
      }
    } else if (totalAulaPed > 0) {
      const row = tablaConversion.find(r => r.lectivasPedagogicas === Math.round(totalAulaPed));
      if (row) {
        anlMarcoCrono = Math.round(parseCronoToDecimal(row.noLectivasCronologicas));
        recreoCrono = Math.round(parseCronoToDecimal(row.recreoCronologicas));
        recreoDecimal = parseCronoToDecimal(row.recreoCronologicas);
      }
    }

    const totalJornadaSemanalCrono = Math.ceil((totalAulaPed * 45 / 60) + (doc.horasPieCrono || 0) + recreoDecimal + totalAnlCrono);
    const asignadoCronoTotal = Math.ceil((totalAulaPed * 45 / 60) + (doc.horasPieCrono || 0) + recreoDecimal + totalAnlCrono + totalExtCrono + doc.colacion);
    const balance = doc.contratoHoras - asignadoCronoTotal;
    const hasData = asignadoCronoTotal > doc.colacion;

    totalContratoCol += doc.contratoHoras || 0;
    totalColacionCol += doc.colacion || 0;
    totalSumBaseCol += sumBase ? Math.round(sumBase) : 0;
    totalSumJecCol += sumJec ? Math.round(sumJec) : 0;
    totalAulaPedCol += totalAulaPed ? Math.round(totalAulaPed) : 0;
    totalPieCronoCol += doc.horasPieCrono ? Math.round(doc.horasPieCrono) : 0;
    if (typeof recreoCrono === 'number') totalRecreoCronoCol += recreoCrono;
    if (typeof anlMarcoCrono === 'number') totalAnlMarcoCronoCol += anlMarcoCrono;
    totalAnlCronoCol += totalAnlCrono ? Math.round(totalAnlCrono) : 0;
    totalJornadaSemanalCol += totalJornadaSemanalCrono ? Math.ceil(totalJornadaSemanalCrono) : 0;
    totalExtCronoCol += totalExtCrono ? Math.round(totalExtCrono) : 0;
    totalAsignadoCronoCol += Math.ceil(asignadoCronoTotal);

    return {
      doc,
      sumBase,
      sumJec,
      totalAulaPed,
      totalAnlCrono,
      totalExtCrono,
      anlMarcoCrono,
      recreoCrono,
      totalJornadaSemanalCrono,
      asignadoCronoTotal,
      balance,
      hasData
    };
  });

  const balanceTotalCol = totalContratoCol - totalAsignadoCronoCol;

  const exportarExcel = () => {
    const table = document.getElementById('sabana-table');
    if (!table) return;
    const html = `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns="http://www.w3.org/TR/REC-html40"><head><meta charset="UTF-8"></head><body>${table.outerHTML}</body></html>`;
    const blob = new Blob([html], { type: 'application/vnd.ms-excel' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'SabanaCarga.xls';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="flex flex-col gap-6 h-full">
      <style>{`
        @media print {
          @page { size: landscape; margin: 5mm; }
          body, html { height: auto !important; overflow: visible !important; background: white !important; }
          aside, nav, .no-print { display: none !important; }
          main { height: auto !important; overflow: visible !important; width: 100% !important; padding: 0 !important; margin: 0 !important; }
          /* Reset parent flex containers that clip content */
          div[class*="flex h-screen"] { display: block !important; height: auto !important; overflow: visible !important; }
          .custom-scrollbar { overflow: visible !important; }
          table { width: 100% !important; page-break-inside: auto; zoom: 0.55; transform-origin: top left; }
          tr { page-break-inside: avoid; page-break-after: auto; }
          thead { display: table-header-group; }
          tfoot { display: table-row-group; }
          /* Avoid text colors disappearing in print mode */
          * { -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
          /* Un-stick elements so they flow properly across pages */
          th.sticky, td.sticky { position: static !important; }
          thead.sticky, tfoot.sticky { position: static !important; }
        }
      `}</style>

      <div className="flex justify-between items-center no-print">
        <div>
          <h1 className="text-xl font-bold text-[#016098]">Sábana Clásica de Carga (Global)</h1>
          <p className="text-sm text-gray-500">Matriz en horas cronológicas y pedagógicas según corresponda.</p>
        </div>
        <div className="flex items-center gap-3">
          <button
            type="button"
            role="switch"
            aria-checked={mostrarCursos}
            onClick={() => setMostrarCursos(prev => !prev)}
            className="inline-flex items-center gap-2.5 bg-white border border-gray-300 px-3 py-2 rounded-lg text-xs font-semibold text-gray-700 cursor-pointer select-none shadow-sm hover:bg-gray-50 transition-colors"
            title="Activar o desactivar la columna de Cursos Asignados en la tabla y exportación Excel"
          >
            <span
              className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors duration-200 ${
                mostrarCursos ? 'bg-[#016098]' : 'bg-gray-300'
              }`}
            >
              <span
                className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow transition-transform duration-200 ${
                  mostrarCursos ? 'translate-x-4.5' : 'translate-x-1'
                }`}
              />
            </span>
            <span>{mostrarCursos ? 'Con detalle de cursos' : 'Ver detalle de cursos'}</span>
          </button>
          <button 
            onClick={exportarExcel}
            className="bg-[#107c41] hover:bg-[#0c5c30] text-white px-4 py-2 rounded-lg text-sm font-medium shadow-sm transition-colors"
          >
            Exportar Excel
          </button>
          <button 
            onClick={() => window.print()}
            className="bg-white border border-gray-300 text-gray-700 hover:bg-gray-50 px-4 py-2 rounded-lg text-sm font-medium shadow-sm"
          >
            Imprimir / PDF
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-auto custom-scrollbar bg-[#f8fafc]">
        <table id="sabana-table" className="w-full text-sm text-left border-collapse" style={{ minWidth: 'max-content' }}>
          <thead className="text-[10px] text-[#1e293b] uppercase bg-[#e2e8f0] sticky top-0 z-20 shadow-sm">
            <tr>
              <th colSpan={3} className="bg-[#e2e8f0] sticky left-0 z-40 border border-[#cbd5e1]"></th>
              
              {(colsBase.length > 0 || colsJec.length > 0) && (
                <th colSpan={(colsBase.length > 0 ? colsBase.length + 1 : 0) + (colsJec.length > 0 ? colsJec.length + 1 : 0) + (mostrarPieEnLectivas ? 3 : 2)} className="px-4 py-1 border border-[#cbd5e1] text-center bg-blue-50 text-blue-900 border-r-2 border-r-slate-300 font-bold">
                  65% HORAS LECTIVAS
                </th>
              )}

              <th colSpan={colsAnl.length + 2} className="px-4 py-1 border border-[#cbd5e1] text-center bg-amber-50 text-amber-900 border-r-2 border-r-slate-300 font-bold">
                35% HORAS NO LECTIVAS
              </th>

              <th className="bg-[#e2e8f0] border border-[#cbd5e1] border-b-0"></th>

              {colsExt.length > 0 && (
                <th colSpan={colsExt.length + 1} className="px-4 py-1 border border-[#cbd5e1] text-center bg-purple-50 text-purple-900 border-r-2 border-r-slate-300 font-bold">
                  ACTIVIDADES EXTRACURRICULARES
                </th>
              )}

              <th colSpan={mostrarCursos ? 4 : 3} className="bg-gray-300 border border-[#cbd5e1]"></th>
            </tr>
            <tr>
              <th className="px-4 py-2 border border-[#cbd5e1] bg-[#e2e8f0] sticky left-0 z-30" rowSpan={2}>Docente</th>
              <th className="px-2 py-2 border border-[#cbd5e1] text-center bg-[#e2e8f0] sticky left-[250px] z-30" rowSpan={2}>Hrs.<br/>Contrato</th>
              <th className="px-2 py-2 border border-[#cbd5e1] text-center bg-[#e2e8f0] sticky left-[320px] z-30" rowSpan={2}>Derecho<br/>Colación</th>
              
              {colsBase.length > 0 && <th colSpan={colsBase.length} className="px-4 py-1 border border-[#cbd5e1] text-center bg-white text-blue-700">PLAN DE ESTUDIO</th>}
              {colsBase.length > 0 && <th className="px-2 py-1 border border-[#cbd5e1] text-center bg-blue-100 text-blue-800" rowSpan={2}>TOTAL<br/>AULA</th>}

              {colsJec.length > 0 && <th colSpan={colsJec.length} className="px-4 py-1 border border-[#cbd5e1] text-center bg-white text-emerald-700">TALLERES JEC</th>}
              {colsJec.length > 0 && <th className="px-2 py-1 border border-[#cbd5e1] text-center bg-emerald-100 text-emerald-800" rowSpan={2}>TOTAL<br/>JEC</th>}
              {(colsBase.length > 0 || colsJec.length > 0) && <th className="px-2 py-1 border border-[#cbd5e1] text-center bg-teal-100 text-teal-800 font-bold" rowSpan={2}>TOTAL<br/>LECTIVAS</th>}
              {mostrarPieEnLectivas && (colsBase.length > 0 || colsJec.length > 0) && <th className="px-2 py-1 border border-[#cbd5e1] text-center bg-sky-100 text-sky-900 font-bold" rowSpan={2}>HORAS CRONOLÓGICAS<br/>PIE</th>}
              {(colsBase.length > 0 || colsJec.length > 0) && <th className="px-2 py-1 border border-[#cbd5e1] text-center bg-teal-50 text-teal-900 border-r-2 border-r-slate-300" rowSpan={2}>RECREOS<br/>(Crono)</th>}

              <th className="px-2 py-1 border border-[#cbd5e1] text-center bg-orange-50 text-orange-800" rowSpan={2}>HRS. NL<br/>(Marco Legal)</th>
              {colsAnl.length > 0 && <th colSpan={colsAnl.length} className="px-4 py-1 border border-[#cbd5e1] text-center bg-white text-amber-700">HRS. NO LECTIVAS</th>}
              <th className="px-2 py-1 border border-[#cbd5e1] text-center bg-amber-100 text-amber-800 border-r-2 border-r-slate-300" rowSpan={2}>TOTAL<br/>NO LECTIVAS</th>

              <th className="px-2 py-1 border border-[#cbd5e1] text-center bg-slate-200 font-bold text-slate-800 border-r-2 border-r-slate-400" rowSpan={2}>TOTAL JORNADA<br/>SEMANAL (Crono)</th>

              {colsExt.length > 0 && <th colSpan={colsExt.length} className="px-4 py-1 border border-[#cbd5e1] text-center bg-white text-purple-700">ACTIVIDADES EXTRACURRICULARES</th>}
              {colsExt.length > 0 && <th className="px-2 py-1 border border-[#cbd5e1] text-center bg-purple-100 text-purple-800 border-r-2 border-r-slate-300" rowSpan={2}>TOTAL<br/>EXTRA</th>}

              <th className="px-2 py-1 border border-[#cbd5e1] text-center bg-gray-300 font-bold" rowSpan={2}>TOTAL ASIGNADO<br/>(Crono)</th>
              <th className="px-2 py-1 border border-[#cbd5e1] text-center bg-gray-300 border-r-2 border-r-slate-400" rowSpan={2}>BALANCE<br/>(Faltan/Sobran)</th>
              {mostrarCursos && (
                <th className="px-4 py-1 border border-[#cbd5e1] text-left bg-blue-50 text-[#016098] min-w-[260px]" rowSpan={2}>CURSOS ASIGNADOS</th>
              )}
              <th className="px-4 py-1 border border-[#cbd5e1] text-left bg-gray-100" rowSpan={2}>OBSERVACIONES</th>
            </tr>
            <tr>
              {colsBase.map(c => <th key={c.key} className="px-1 py-1 border border-[#cbd5e1] bg-white text-center w-8 align-bottom" title={c.desc}><div className="[writing-mode:vertical-rl] rotate-180 max-h-32 m-auto text-[11px] font-semibold text-gray-700 py-2 truncate">{c.desc}</div></th>)}
              {colsJec.map(c => <th key={c.key} className="px-1 py-1 border border-[#cbd5e1] bg-white text-center w-8 align-bottom" title={c.desc}><div className="[writing-mode:vertical-rl] rotate-180 max-h-32 m-auto text-[11px] font-semibold text-gray-700 py-2 truncate">{c.desc}</div></th>)}
              {colsAnl.map(c => (
                <th key={c.key} className="px-1 py-1 border border-[#cbd5e1] bg-white text-center w-8 align-bottom" title={c.desc}>
                  <div className="flex flex-col items-center justify-end h-32">
                    <div className="[writing-mode:vertical-rl] rotate-180 flex-1 text-[11px] font-semibold text-gray-700 truncate">{c.desc}</div>
                    <div className="text-[8px] bg-amber-100 mt-2 px-1 rounded truncate w-full" title={c.finan}>{c.finan.substring(0, 3)}</div>
                  </div>
                </th>
              ))}
              {colsExt.map(c => (
                <th key={c.key} className="px-1 py-1 border border-[#cbd5e1] bg-white text-center w-8 align-bottom" title={c.desc}>
                  <div className="flex flex-col items-center justify-end h-32">
                    <div className="[writing-mode:vertical-rl] rotate-180 flex-1 text-[11px] font-semibold text-gray-700 truncate">{c.desc}</div>
                    <div className="text-[8px] bg-purple-100 mt-2 px-1 rounded truncate w-full" title={c.finan}>{c.finan.substring(0, 3)}</div>
                  </div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {filasCalculadas.map(({
              doc,
              sumBase,
              sumJec,
              totalAulaPed,
              totalAnlCrono,
              totalExtCrono,
              anlMarcoCrono,
              recreoCrono,
              totalJornadaSemanalCrono,
              asignadoCronoTotal,
              balance,
              hasData
            }) => (
              <tr key={doc.id} className={`bg-white hover:bg-gray-50 border-b border-[#e2e8f0] ${!hasData ? 'opacity-40' : ''}`}>
                <td className="px-4 py-2 sticky left-0 bg-white z-10 border-r border-[#e2e8f0] min-w-[250px]">
                  <div className="font-bold text-gray-800">{doc.apellidos}, {doc.nombres}</div>
                  <div className="text-[10px] text-gray-500">{doc.rut} - {doc.contrato || doc.tipoContrato || "No especificado"}</div>
                </td>
                <td className="px-2 py-2 text-center font-bold sticky left-[250px] bg-white z-10 border-r">{doc.contratoHoras}</td>
                <td className="px-2 py-2 text-center text-gray-500 sticky left-[320px] bg-white z-10 border-r bg-gray-50">{doc.colacion}</td>
                
                {colsBase.map(c => (
                  <td
                    key={c.key}
                    title={doc.tooltipBase?.[c.key] || undefined}
                    className={`px-1 py-2 text-center border-r text-[#016098] font-medium ${doc.tooltipBase?.[c.key] ? 'cursor-help hover:bg-blue-50' : ''}`}
                  >
                    {doc.asignaturasBase[c.key] ? Math.round(doc.asignaturasBase[c.key]) : '-'}
                  </td>
                ))}
                {colsBase.length > 0 && <td className="px-2 py-2 text-center font-bold bg-white text-blue-700 border-r">{sumBase ? Math.round(sumBase) : '-'}</td>}

                {colsJec.map(c => (
                  <td
                    key={c.key}
                    title={doc.tooltipJec?.[c.key] || undefined}
                    className={`px-1 py-2 text-center border-r text-[#166534] font-medium ${doc.tooltipJec?.[c.key] ? 'cursor-help hover:bg-emerald-50' : ''}`}
                  >
                    {doc.asignaturasJec[c.key] ? Math.round(doc.asignaturasJec[c.key]) : '-'}
                  </td>
                ))}
                {colsJec.length > 0 && <td className="px-2 py-2 text-center font-bold bg-emerald-100 text-emerald-800 border-r">{sumJec ? Math.round(sumJec) : '-'}</td>}
                {(colsBase.length > 0 || colsJec.length > 0) && <td className="px-2 py-2 text-center font-bold bg-teal-50 text-teal-800 border-r">{totalAulaPed ? Math.round(totalAulaPed) : '-'}</td>}
                {mostrarPieEnLectivas && (colsBase.length > 0 || colsJec.length > 0) && <td className="px-2 py-2 text-center font-bold bg-sky-50 text-sky-900 border-r">{doc.horasPieCrono ? Math.round(doc.horasPieCrono) : '-'}</td>}
                {(colsBase.length > 0 || colsJec.length > 0) && <td className="px-2 py-2 text-center font-bold bg-teal-50 text-teal-900 border-r-2 border-r-slate-300 border-r">{recreoCrono}</td>}

                <td className="px-2 py-2 text-center font-bold text-orange-700 border-r bg-orange-50">{anlMarcoCrono}</td>
                {colsAnl.map(c => <td key={c.key} className="px-1 py-2 text-center border-r text-[#d97706] font-medium">{doc.anls[c.key] ? Math.round(doc.anls[c.key]) : '-'}</td>)}
                <td className="px-2 py-2 text-center font-bold bg-white text-amber-700 border-r">{totalAnlCrono ? Math.round(totalAnlCrono) : '-'}</td>

                <td className="px-2 py-2 text-center font-bold bg-slate-100 text-slate-800 border-r border-r-slate-400">{totalJornadaSemanalCrono ? Math.ceil(totalJornadaSemanalCrono) : '-'}</td>

                {colsExt.map(c => <td key={c.key} className="px-1 py-2 text-center border-r text-[#7e22ce] font-medium">{doc.extras[c.key] ? Math.round(doc.extras[c.key]) : '-'}</td>)}
                {colsExt.length > 0 && <td className="px-2 py-2 text-center font-bold bg-white text-purple-700 border-r">{totalExtCrono ? Math.round(totalExtCrono) : '-'}</td>}

                <td className="px-2 py-2 text-center font-bold text-gray-800 bg-gray-100 border-r">{Math.ceil(asignadoCronoTotal)}</td>
                <td className={`px-2 py-2 text-center font-bold border-r-2 border-[#cbd5e1] ${balance === 0 ? 'text-green-600' : balance > 0 ? 'text-orange-500' : 'text-red-600'}`}>
                  {balance === 0 ? 'OK' : balance > 0 ? `Faltan ${Math.round(balance)}` : `Sobran ${Math.abs(balance)}`}
                </td>
                {mostrarCursos && (
                  <td className="px-3 py-2 text-left text-[11px] text-gray-700 min-w-[260px] max-w-[420px] break-words whitespace-normal border-r border-[#cbd5e1] align-top">
                    {doc.resumenCursos && doc.resumenCursos.length > 0 ? (
                      <div className="space-y-0.5 leading-snug">
                        {doc.resumenCursos.map((rc: any, idx: number) => (
                          <div key={idx}>
                            <span className={`font-semibold ${rc.esJec ? 'text-emerald-800' : 'text-[#016098]'}`}>
                              {rc.asignatura}:
                            </span>{' '}
                            <span>{rc.detalle}</span>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <span className="text-gray-400">-</span>
                    )}
                  </td>
                )}
                <td className="px-4 py-2 text-left text-[11px] text-gray-700 max-w-[200px] break-words whitespace-normal border-r border-[#cbd5e1]">
                  {doc.establecimientos?.[0]?.observacionCarga || ''}
                </td>
              </tr>
            ))}
          </tbody>
          {filasCalculadas.length > 0 && (
            <tfoot className="sticky bottom-0 z-20 bg-[#e2e8f0] text-[#0f172a] font-bold border-t-2 border-slate-400 shadow-inner">
              <tr>
                <td className="px-4 py-3 sticky left-0 bg-[#e2e8f0] z-30 border-r border-[#cbd5e1] uppercase text-xs tracking-wide">
                  TOTALES ({filasCalculadas.length} Docentes)
                </td>
                <td className="px-2 py-3 text-center sticky left-[250px] bg-[#e2e8f0] z-30 border-r border-[#cbd5e1]">
                  {totalContratoCol}
                </td>
                <td className="px-2 py-3 text-center sticky left-[320px] bg-[#e2e8f0] z-30 border-r border-[#cbd5e1]">
                  {totalColacionCol}
                </td>

                {colsBase.map(c => (
                  <td key={c.key} className="px-1 py-3 text-center border-r border-[#cbd5e1] bg-blue-50 text-[#016098]">
                    {totalesBaseCol[c.key] || 0}
                  </td>
                ))}
                {colsBase.length > 0 && (
                  <td className="px-2 py-3 text-center border-r border-[#cbd5e1] bg-blue-100 text-blue-900">
                    {totalSumBaseCol}
                  </td>
                )}

                {colsJec.map(c => (
                  <td key={c.key} className="px-1 py-3 text-center border-r border-[#cbd5e1] bg-emerald-50 text-[#166534]">
                    {totalesJecCol[c.key] || 0}
                  </td>
                ))}
                {colsJec.length > 0 && (
                  <td className="px-2 py-3 text-center border-r border-[#cbd5e1] bg-emerald-200 text-emerald-900">
                    {totalSumJecCol}
                  </td>
                )}
                {(colsBase.length > 0 || colsJec.length > 0) && (
                  <td className="px-2 py-3 text-center border-r border-[#cbd5e1] bg-teal-100 text-teal-900">
                    {totalAulaPedCol}
                  </td>
                )}
                {mostrarPieEnLectivas && (colsBase.length > 0 || colsJec.length > 0) && (
                  <td className="px-2 py-3 text-center border-r border-[#cbd5e1] bg-sky-100 text-sky-900">
                    {totalPieCronoCol}
                  </td>
                )}
                {(colsBase.length > 0 || colsJec.length > 0) && (
                  <td className="px-2 py-3 text-center border-r-2 border-r-slate-400 bg-teal-100 text-teal-900">
                    {totalRecreoCronoCol}
                  </td>
                )}

                <td className="px-2 py-3 text-center border-r border-[#cbd5e1] bg-orange-100 text-orange-900">
                  {totalAnlMarcoCronoCol}
                </td>
                {colsAnl.map(c => (
                  <td key={c.key} className="px-1 py-3 text-center border-r border-[#cbd5e1] bg-amber-50 text-[#b45309]">
                    {totalesAnlCol[c.key] || 0}
                  </td>
                ))}
                <td className="px-2 py-3 text-center border-r-2 border-r-slate-400 bg-amber-100 text-amber-900">
                  {totalAnlCronoCol}
                </td>

                <td className="px-2 py-3 text-center border-r-2 border-r-slate-400 bg-slate-200 text-slate-900">
                  {totalJornadaSemanalCol}
                </td>

                {colsExt.map(c => (
                  <td key={c.key} className="px-1 py-3 text-center border-r border-[#cbd5e1] bg-purple-50 text-[#6b21a8]">
                    {totalesExtCol[c.key] || 0}
                  </td>
                ))}
                {colsExt.length > 0 && (
                  <td className="px-2 py-3 text-center border-r-2 border-r-slate-400 bg-purple-100 text-purple-900">
                    {totalExtCronoCol}
                  </td>
                )}

                <td className="px-2 py-3 text-center border-r border-[#cbd5e1] bg-gray-300 text-gray-900">
                  {totalAsignadoCronoCol}
                </td>
                <td className="px-2 py-3 text-center border-r-2 border-[#cbd5e1] bg-[#e2e8f0]"></td>
                {mostrarCursos && (
                  <td className="px-3 py-3 bg-[#e2e8f0] border-r border-[#cbd5e1]"></td>
                )}
                <td className="px-4 py-3 bg-[#e2e8f0] border-r border-[#cbd5e1]"></td>
              </tr>
            </tfoot>
          )}
        </table>
      </div>
    </div>
  );
}
