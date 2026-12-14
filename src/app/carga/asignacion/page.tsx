'use client';

import React, { useState, useEffect } from 'react';
import { 
  saveCargasHorarias, 
  getDatosInicialesAsignacion,
  getDatosPostGuardado
} from '../../actions';
import { abrirVentanaImpresionCertificados } from '@/lib/pdfCertificado';
import { esCargaHorasPie, lookupTablaConversionExacta } from '@/lib/conversion6535';
import { EscenarioVisualizacion, getEscenarioVisualizacion } from '@/lib/modoPie6535';

interface CargaEnUI {
  esCombinado?: boolean;
  grupoCombinado?: string;
  id?: string;
  dbId?: number;
  planEstablecimientoId: number;
  
  // Lectiva
  tienCod?: number;
  grteCod?: number;
  codAsignatura?: string;
  letraCurso?: string;
  esDesdoble?: boolean;
  grupoDesdoble?: string;
  especialidad?: string;
  
  // No Lectiva
  actividadNoLectivaId?: number;
  
  // Extracurricular
  actividadExtracurricularId?: number;
  
  financiamiento?: string;
  nombre: string;
  horas: number;
  tipoCarga: 'LECTIVA' | 'NO_LECTIVA' | 'EXTRACURRICULAR';
  eliminada?: boolean;
}

export default function AsignacionCargaPage() {
  const [ESTABLECIMIENTO_ID, setEstablecimientoId] = useState<number | null>(null);
  const [docentes, setDocentes] = useState<any[]>([]);
  const [grados, setGrados] = useState<any[]>([]);
  const [estConfig, setEstConfig] = useState<any>(null);
  const [detallesPlan, setDetallesPlan] = useState<any[]>([]);
  const [actividadesNL, setActividadesNL] = useState<any[]>([]);
  const [actividadesExt, setActividadesExt] = useState<any[]>([]);
  const [tablaConversion, setTablaConversion] = useState<any[]>([]);
  const [configGlobal, setConfigGlobal] = useState<any>(null);
  const [todasCargas, setTodasCargas] = useState<any[]>([]);
  const [todosLosDetalles, setTodosLosDetalles] = useState<any[]>([]);
  
  const [modoAsignacion, setModoAsignacion] = useState<'GENERALISTA' | 'ESPECIALISTA'>('GENERALISTA');
  const [todasAsignaturas, setTodasAsignaturas] = useState<any[]>([]);
  const [asignaturaSeleccionada, setAsignaturaSeleccionada] = useState('');

  const [docenteSeleccionado, setDocenteSeleccionado] = useState('');
  const [observacionCarga, setObservacionCarga] = useState('');
  
  const [tipoEnsenanzaSeleccionado, setTipoEnsenanzaSeleccionado] = useState('');
  const [gradoSeleccionado, setGradoSeleccionado] = useState('');
  
  const [anlSeleccionada, setAnlSeleccionada] = useState('');
  const [extSeleccionada, setExtSeleccionada] = useState('');
  const [finanSeleccionado, setFinanSeleccionado] = useState('Normal');
  const [esDesdobleUI, setEsDesdobleUI] = useState(false);
  const [grupoDesdobleUI, setGrupoDesdobleUI] = useState('');
  const [esCombinadoUI, setEsCombinadoUI] = useState(false);
  const [grupoCombinadoUI, setGrupoCombinadoUI] = useState('');
  const [horasManual, setHorasManual] = useState(1);
  
  const [activeTab, setActiveTab] = useState<'LECTIVA' | 'NO_LECTIVA' | 'EXTRACURRICULAR'>('LECTIVA');
  const [cargas, setCargas] = useState<CargaEnUI[]>([]);
  const [saving, setSaving] = useState(false);
  const [userRol, setUserRol] = useState<string>('');
  const [escenario, setEscenarioState] = useState<EscenarioVisualizacion>('ESTANDAR');
  const mostrarPieEnLectivas = escenario === 'PIE_NO_6535' || escenario === 'PIE_6535';
  const modoPie6535 = escenario === 'PIE_6535';
  const esModoSoloLectura = userRol !== 'ADMIN' && !!estConfig?.bloqueado;

  useEffect(() => {
    const estId = Number(localStorage.getItem('selectedEstablecimientoId')) || 2;
    const userStr = localStorage.getItem('user');
    if (userStr) {
      try {
        const u = JSON.parse(userStr);
        setUserRol(u.rol || '');
      } catch (e) {}
    }
    setEstablecimientoId(estId);
    const esc = getEscenarioVisualizacion();
    setEscenarioState(esc);
    getDatosInicialesAsignacion(estId, esc === 'PIE_6535').then((data) => {
      setDocentes(data.docentes);
      setGrados(data.grados);
      setTodasCargas(data.todasCargas);
      setActividadesNL(data.actividadesNL);
      setActividadesExt(data.actividadesExt);
      setTablaConversion(data.tablaConversion);
      setConfigGlobal(data.configGlobal);
      setEstConfig(data.estConfig);
      setTodasAsignaturas(data.todasAsignaturas);
      setTodosLosDetalles(data.todosLosDetalles);
    });
  }, []);

  const loadTodasCargas = () => {
    if (ESTABLECIMIENTO_ID) {
      getDatosPostGuardado(ESTABLECIMIENTO_ID, getEscenarioVisualizacion() === 'PIE_6535').then((data) => {
        setTodasCargas(data.todasCargas);
        setDocentes(data.docentes);
      });
    }
  };

  useEffect(() => {
    if (gradoSeleccionado) {
      const [tienCod, grteCod] = gradoSeleccionado.split('-').map(Number);
      setDetallesPlan(
        todosLosDetalles.filter(d => d.tienCod === tienCod && d.grteCod === grteCod)
      );
    } else {
      setDetallesPlan([]);
    }
  }, [gradoSeleccionado, todosLosDetalles]);

  useEffect(() => {
    if (docenteSeleccionado) {
      const doc = docentes.find(d => d && d.id && d.id.toString() === docenteSeleccionado);
      setObservacionCarga(doc?.establecimientos?.[0]?.observacionCarga || '');
      const dbCargas = todasCargas.filter(c => c && c.docenteId && c.docenteId.toString() === docenteSeleccionado);
      setCargas(dbCargas.map(c => {
        let nombre = '';
        if (c.tipoCarga === 'LECTIVA') {
          nombre = (c.asignatura?.asigDescripcion || 'Lectiva') + (c.especialidad ? ` (${c.especialidad})` : '');
          if (c.letraCurso) nombre += ` (${c.letraCurso})`;
            if (c.esDesdoble) nombre += ` [${c.grupoDesdoble || 'Grupo'}]`;
            if (c.esCombinado) nombre += ` {Multigrado: ${c.grupoCombinado || 'Comb1'}}`;
            if (c.financiamiento && c.financiamiento !== 'Normal') nombre += ` [${c.financiamiento}]`;
        }
        else if (c.tipoCarga === 'NO_LECTIVA') nombre = c.actividadNoLectiva?.descripcion || 'No Lectiva';
        else if (c.tipoCarga === 'EXTRACURRICULAR') nombre = c.actividadExtracurricular?.descripcion || 'Extracurricular';
        
        return {
          dbId: c.id,
          planEstablecimientoId: c.planEstablecimientoId,
          tienCod: c.tienCod || undefined,
          grteCod: c.grteCod || undefined,
          codAsignatura: c.asignaturaCod || undefined,
          especialidad: c.especialidad || undefined,
          actividadNoLectivaId: c.actividadNoLectivaId || undefined,
          actividadExtracurricularId: c.actividadExtracurricularId || undefined,
          financiamiento: c.financiamiento || undefined,
          letraCurso: c.letraCurso || undefined,
          esDesdoble: c.esDesdoble || false,
          grupoDesdoble: c.grupoDesdoble || undefined,
            esCombinado: c.esCombinado || false,
            grupoCombinado: c.grupoCombinado || undefined,
          nombre: nombre,
          horas: c.horasAllocadas,
          tipoCarga: (c.tipoCarga as any) || 'LECTIVA'
        };
      }));
    } else {
      setCargas([]);
    }
  }, [docenteSeleccionado, todasCargas]);

  const formatCronoDecimal = (cronoDecimal: number) => {
    if (!cronoDecimal) return '0 H';
    const h = Math.floor(cronoDecimal);
    const m = Math.round((cronoDecimal - h) * 60);
    if (h > 0 && m > 0) return h + ' H ' + m + ' MIN';
    if (h > 0) return h + ' H';
    if (m > 0) return m + ' MIN';
    return '0 H';
  };

  const parseCronoToDecimal = (str: string) => {
    if (!str) return 0;
    const [h, m] = str.split(':').map(Number);
    return h + (m / 60);
  };

  const docenteSeleccionadoObj = docentes.find(d => d && d.id && d.id.toString() === docenteSeleccionado);
  const cargasVivas = cargas.filter(c => !c.eliminada);
  
  const calcularHorasLectivas = (cargasArray: any[]) => {
      const lectivas = cargasArray.filter(c => c.tipoCarga === 'LECTIVA');
      let total = 0;
      const combinados: Record<string, number[]> = {};
      lectivas.forEach(c => {
        if (c.esCombinado && c.grupoCombinado) {
          const g = c.grupoCombinado.toUpperCase().trim();
          const asig = c.codAsignatura || 'GEN';
          const key = `${asig}_${g}`;
          if (!combinados[key]) combinados[key] = [];
          combinados[key].push(c.horas);
        } else {
          total += c.horas;
        }
      });
      for (const key in combinados) {
        total += Math.max(...combinados[key]);
      }
      return total;
    };
    const horasLectivasAsignadas = calcularHorasLectivas(cargasVivas);
  const horasNoLectivasAsignadas = cargasVivas.filter(c => c.tipoCarga === 'NO_LECTIVA').reduce((sum, c) => sum + c.horas, 0);
  const horasExtraAsignadas = cargasVivas.filter(c => c.tipoCarga === 'EXTRACURRICULAR').reduce((sum, c) => sum + c.horas, 0);
  
  // Matemáticas de Límites
  const totalHorasContrato = docenteSeleccionadoObj?.totalDefinitivo || docenteSeleccionadoObj?.totalJornada || docenteSeleccionadoObj?.horasTitular || 0;
  const colacion = totalHorasContrato >= 30 ? 2 : 1;
  const baseAsignable = Math.max(0, totalHorasContrato - colacion);
  
  const conversionData = tablaConversion.find((t: any) => t.jornadaSemanal === baseAsignable);
  
  const maxLectivasPedagogicas = conversionData ? conversionData.lectivasPedagogicas : Math.floor(baseAsignable * 0.65 * 1.3333);
  const maxNoLectivasDecimal = conversionData ? parseCronoToDecimal(conversionData.noLectivasCronologicas) : (baseAsignable * 0.35);
  const maxNoLectivasStr = conversionData ? conversionData.noLectivasCronologicas : `${Math.floor(baseAsignable*0.35)}:00`;

  const horasPieVisual = mostrarPieEnLectivas ? cargasVivas.filter(esCargaHorasPie).reduce((sum, c) => sum + c.horas, 0) : 0;
  const horasPieCrono = modoPie6535 ? horasPieVisual : 0;
  const lectivasPedConPieExacto = horasLectivasAsignadas + (horasPieCrono * 60) / 45;
  const convSoloAula = lookupTablaConversionExacta(tablaConversion, horasLectivasAsignadas);
  const convConPie = lookupTablaConversionExacta(tablaConversion, lectivasPedConPieExacto);
  const deltaNoLectPie = Math.max(0, Number((convConPie.noLectivasDecimal - convSoloAula.noLectivasDecimal).toFixed(2)));
  const currentConversionData = { recreoCronologicas: '', noLectivasCronologicas: convConPie.noLectivasStr };
  const recreoDecimal = convConPie.recreoDecimal;
  const _recreoDecimalOld = 0;
  
  const maxNoLectivasPropDecimal = convConPie.noLectivasDecimal;
  const maxNoLectivasPropStr = currentConversionData ? currentConversionData.noLectivasCronologicas : '0:00';
  
  const pctLectivas = Math.min(100, (lectivasPedConPieExacto / (maxLectivasPedagogicas || 1)) * 100) || 0;
  const pctNoLectivas = Math.min(100, (horasNoLectivasAsignadas / (maxNoLectivasDecimal || 1)) * 100) || 0;

  // Planificacin rule
  const pctPlanificacion = (configGlobal?.porcentajeMinimoPlanificacion ?? 40);
  const minPlanificacionDecimal = Math.floor(Number((maxNoLectivasPropDecimal * (pctPlanificacion / 100) * 100).toFixed(6))) / 100;
  const planificacionActual = cargasVivas
    .filter(c => c.tipoCarga === 'NO_LECTIVA')
    .filter(c => {
      const anl = actividadesNL.find(a => a.id === c.actividadNoLectivaId);
      return anl?.esPlanificacion;
    })
    .reduce((sum, c) => sum + c.horas, 0);

  const getGradoNombre = (tienCod?: number | null, grteCod?: number | null) => {
    if (!tienCod || !grteCod) return 'Global';
    const g = grados.find(x => x.tienCod === tienCod && x.grteCod === grteCod);
    return g ? `${g.grteDescrip || 'Grado'} (${g.tipoEnsenanza?.tienDescripcion || ''})` : 'Global';
  };

  const ensenanzasUnicas = Array.from(new Set(grados.map(g => g.tienCod)))
    .map(tienCod => grados.find(g => g.tienCod === tienCod)?.tipoEnsenanza)
    .filter(Boolean);

  
    const calcularHorasConsumidas = (cargasFiltradas: any[]) => {
      const porUnidad: Record<string, any[]> = {};
      cargasFiltradas.forEach(c => {
        const key = (c.esCombinado && c.grupoCombinado)
          ? `COMB_${c.grupoCombinado.toUpperCase().trim()}`
          : `LETRA_${c.letraCurso || 'GENERIC'}`;
        if (!porUnidad[key]) porUnidad[key] = [];
        porUnidad[key].push(c);
      });

      let totalConsumido = 0;
      for (const unidad in porUnidad) {
        const cargasUnidad = porUnidad[unidad];
        const porDesdoble: Record<string, number> = {};
        cargasUnidad.forEach(c => {
          const g = (c.esDesdoble && c.grupoDesdoble) ? c.grupoDesdoble.toUpperCase().trim() : 'DEFAULT';
          const h = c.horasAllocadas ?? c.horas ?? 0;
          if (unidad.startsWith('COMB_')) {
            porDesdoble[g] = Math.max(porDesdoble[g] || 0, h);
          } else {
            porDesdoble[g] = (porDesdoble[g] || 0) + h;
          }
        });

        let maxEnUnidad = 0;
        for (const g in porDesdoble) {
          if (porDesdoble[g] > maxEnUnidad) maxEnUnidad = porDesdoble[g];
        }
        totalConsumido += maxEnUnidad;
      }
      return totalConsumido;
    };

    const getLetras = (gInfo: any) => {
    if (gInfo && gInfo.letrasCustom && gInfo.letrasCustom.length > 0) {
      return gInfo.letrasCustom;
    }
    return Array.from({ length: gInfo?.cantidadCursos || 1 }, (_, i) => String.fromCharCode(65 + i));
  };

  const handleAsignarLectiva = (det: any, letra?: string) => {
    if (esModoSoloLectura) return;
    setCargas([...cargas, {
      id: Math.random().toString(),
      planEstablecimientoId: det.planEstablecimientoId,
      tienCod: det.tienCod,
      grteCod: det.grteCod,
      codAsignatura: det.codAsignatura,
        especialidad: det.especialidad,
      letraCurso: letra,
        esDesdoble: esDesdobleUI,
        grupoDesdoble: esDesdobleUI ? (grupoDesdobleUI || 'Grupo') : undefined,
        esCombinado: esCombinadoUI,
        grupoCombinado: esCombinadoUI ? (grupoCombinadoUI || 'Comb1') : undefined,
      financiamiento: finanSeleccionado === 'Normal' ? undefined : finanSeleccionado,
      nombre: det.asignatura?.asigDescripcion + (letra ? ` (${letra})` : '') + (esDesdobleUI ? ` [${grupoDesdobleUI || 'Grupo'}]` : '') + (esCombinadoUI ? ` {Multigrado: ${grupoCombinadoUI || 'Comb1'}}` : '') + (finanSeleccionado !== 'Normal' ? ` [${finanSeleccionado}]` : ''),
      horas: det.horas,
      tipoCarga: 'LECTIVA'
    }]);
  };

  const handleAsignarNoLectiva = () => {
      if (esModoSoloLectura) return;
      if (!anlSeleccionada) return;
      const anlInfo = actividadesNL.find(a => a.id.toString() === anlSeleccionada);
      
      if (anlInfo?.esPlanificacion) {
        if (horasLectivasAsignadas === 0) {
          alert(`Error: No puedes asignar horas de planificación si el docente aún no tiene horas de aula (lectivas) asignadas. Por favor, asigna primero las horas de aula.`);
          return;
        }
        if (planificacionActual + horasManual + 0.0001 < minPlanificacionDecimal) {
          alert(`Por normativa, la planificación debe ser al menos el ${pctPlanificacion}% de las horas no lectivas proporcionales (${maxNoLectivasPropStr}). La cantidad mínima esperada es ${minPlanificacionDecimal} hrs (${formatCronoDecimal(minPlanificacionDecimal)}).`);
          return;
        }
      }
      
      const planId = detallesPlan[0]?.planEstablecimientoId || todasCargas[0]?.planEstablecimientoId || 1; 

    setCargas([...cargas, {
      id: Math.random().toString(),
      planEstablecimientoId: planId,
      actividadNoLectivaId: Number(anlSeleccionada),
      financiamiento: finanSeleccionado === 'Normal' ? undefined : finanSeleccionado,
      nombre: anlInfo?.descripcion + (finanSeleccionado !== 'Normal' ? ` (${finanSeleccionado})` : ''),
      horas: horasManual,
      tipoCarga: 'NO_LECTIVA'
    }]);
    setHorasManual(1);
    setAnlSeleccionada('');
  };

  const handleAsignarExtracurricular = () => {
    if (esModoSoloLectura) return;
    if (!extSeleccionada) return;
    const extId = Number(extSeleccionada);
    const extInfo = actividadesExt.find(a => a.id === extId);
    
    if (extInfo?.topeMaximo) {
      const horasOtrosDocentes = todasCargas
          .filter(c => c.actividadExtracurricularId === extId && c.docenteId && c.docenteId.toString() !== docenteSeleccionado)
          .reduce((sum, c) => sum + c.horasAllocadas, 0);
          
      const horasEsteDocente = cargasVivas
          .filter(c => c.actividadExtracurricularId === extId)
          .reduce((sum, c) => sum + c.horas, 0);
          
      const consumidas = horasOtrosDocentes + horasEsteDocente;
      
      if (consumidas + horasManual > extInfo.topeMaximo) {
          alert(`Límite excedido. La actividad "${extInfo.descripcion}" tiene un tope de ${extInfo.topeMaximo} hrs globales por colegio.\n\nYa se han asignado ${consumidas} hrs (incluyendo a otros docentes).`);
          return;
      }
    }

    const planId = detallesPlan[0]?.planEstablecimientoId || todasCargas[0]?.planEstablecimientoId || 1; 

    setCargas([...cargas, {
      id: Math.random().toString(),
      planEstablecimientoId: planId,
      actividadExtracurricularId: extId,
      financiamiento: finanSeleccionado === 'Normal' ? undefined : finanSeleccionado,
      nombre: extInfo?.descripcion + (finanSeleccionado !== 'Normal' ? ` (${finanSeleccionado})` : ''),
      horas: horasManual,
      tipoCarga: 'EXTRACURRICULAR'
    }]);
    setHorasManual(1);
    setExtSeleccionada('');
  };

  const handleRemover = (index: number) => {
    if (esModoSoloLectura) return;
    const newCargas = [...cargas];
    if (newCargas[index].dbId) {
      newCargas[index].eliminada = true;
    } else {
      newCargas.splice(index, 1);
    }
    setCargas(newCargas);
  };

  const handleCambiarHoras = (index: number, delta: number) => {
    if (esModoSoloLectura) return;
    const newCargas = [...cargas];
    const nuevaHora = Number((newCargas[index].horas + delta).toFixed(2));
    if (nuevaHora > 0) {
      newCargas[index].horas = nuevaHora;
      setCargas(newCargas);
    }
  };

  const handleGuardar = async () => {
      if (!docenteSeleccionado) return;
      
      if (!modoPie6535 && horasLectivasAsignadas > 0 && planificacionActual > 0 && planificacionActual + 0.0001 < minPlanificacionDecimal) {
        alert(`Error: Por normativa, el total de horas de planificación debe ser al menos el ${pctPlanificacion}% de las horas no lectivas proporcionales a las horas de aula asignadas.

Actualmente el docente tiene ${Number(planificacionActual.toFixed(2))} hrs (${formatCronoDecimal(planificacionActual)}) de planificación.
El mínimo requerido para las horas de aula actuales es de ${minPlanificacionDecimal} hrs (${formatCronoDecimal(minPlanificacionDecimal)}).

Por favor, completa las horas de planificación antes de guardar.`);
        return;
      }
      
      setSaving(true);
    try {
      const payloads = cargas.filter(c => !c.eliminada);
      await saveCargasHorarias(Number(docenteSeleccionado), payloads, ESTABLECIMIENTO_ID || undefined, observacionCarga, modoPie6535);
      alert('Carga guardada correctamente');
      loadTodasCargas();
    } catch (e) {
      alert((e as any)?.message || 'Error guardando carga');
    }
    setSaving(false);
  };

  
  const printCertificado = () => {
    if (!docenteSeleccionadoObj) {
      alert('Por favor selecciona un docente primero.');
      return;
    }
    
    const estName = estConfig?.esedDescripcion || 'Establecimiento Educativo';
    abrirVentanaImpresionCertificados(
      [
        {
          docente: docenteSeleccionadoObj,
          cargasDocente: cargasVivas,
          observacionCarga,
          estadoSituacionCarga: docenteSeleccionadoObj.estadoSituacionCarga,
        },
      ],
      {
        estName,
        directorName: estConfig?.nombreDirector || 'Director(a)',
        grados,
        todasAsignaturas,
        actividadesNL,
        actividadesExt,
        tablaConversion,
        modoPie6535,
        escenario,
      },
      `Certificado - ${docenteSeleccionadoObj.apellidos}`
    );
    if (true) return;
    const directorName = estConfig?.nombreDirector || 'Director(a)';
    
    const totalJornadaSema = (horasLectivasAsignadas * 45 / 60) + recreoDecimal + horasNoLectivasAsignadas;
    const asigTotal = totalJornadaSema + horasExtraAsignadas + colacion;
    
    const formatTime = (cronoDecimal: number) => {
      if (!cronoDecimal) return '0 H';
      const h = Math.floor(cronoDecimal);
      const m = Math.round((cronoDecimal - h) * 60);
      if (h > 0 && m > 0) return h + ' H ' + m + ' MIN';
      if (h > 0) return h + ' H';
      if (m > 0) return m + ' MIN';
      return '0 H';
    };

    const html = `
    <html>
      <head>
        <title>Certificado - ${docenteSeleccionadoObj.apellidos}</title>
        <style>
          body { font-family: 'Arial', sans-serif; padding: 40px; line-height: 1.5; color: #000; }
          table { width: 100%; border-collapse: collapse; margin-top: 10px; margin-bottom: 20px; }
          th, td { border: 1px solid #000; padding: 10px; font-size: 13px; text-align: left; }
          th { background-color: #f3f4f6; }
          .center { text-align: center; }
          .font-bold { font-weight: bold; }
          .title { font-size: 18px; font-weight: bold; text-align: center; text-transform: uppercase; text-decoration: underline; margin-bottom: 5px; }
          .subtitle { font-size: 16px; font-weight: bold; text-align: center; margin-bottom: 30px; }
          .section { font-weight: bold; font-size: 16px; margin-top: 30px; margin-bottom: 10px; text-decoration: underline; }
          .flex { display: flex; justify-content: space-between; margin-top: 100px; }
          .signature { width: 40%; text-align: center; border-top: 1px solid #000; padding-top: 5px; font-size: 14px; }
          @media print { @page { margin: 20mm; } }
        </style>
      </head>
      
      <body>
        <div style="display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 20px;">
          <img src="${window.location.origin}/logo-oficial.png" alt="Logo CMDS" style="height: 70px; object-fit: contain;" />
          <div style="text-align: right; font-size: 12px; color: #666; font-weight: bold;">
             Corporación Municipal de Desarrollo Social<br/>
             Antofagasta
          </div>
        </div>
        <div class="title">Formulario de Conocimiento y Aceptación de Carga Horaria Docente</div>

        <div class="subtitle">Año Escolar 2027</div>

        <div class="section">I. Antecedentes del Docente</div>
        <table>
          <tr><td width="30%"><strong>Nombre Completo:</strong></td><td>${docenteSeleccionadoObj.nombres} ${docenteSeleccionadoObj.apellidos}</td></tr>
          <tr><td><strong>RUT:</strong></td><td>${docenteSeleccionadoObj.rut}</td></tr>
          <tr><td><strong>Establecimiento Educativo:</strong></td><td>${estName}</td></tr>
          <tr><td><strong>Tipo de Contrato:</strong></td><td style="text-transform: capitalize;">${docenteSeleccionadoObj.contrato ? docenteSeleccionadoObj.contrato.toLowerCase() : 'No especificado'}</td></tr>
          <tr><td><strong>Horas Titularidad:</strong></td><td>${docenteSeleccionadoObj.horasTitular || 0} horas cronológicas</td></tr>
        </table>

        <div class="section">II. Detalle de Carga Horaria (Año Escolar 2027)</div>
        <p style="font-size: 14px;">Se detalla a continuación la distribución de las horas cronológicas asignadas para el presente periodo escolar, de acuerdo con la normativa vigente:</p>
        
        <table>
          <tr><th colspan="3" class="center">DESCRIPCIÓN HORAS LECTIVAS</th></tr>
          <tr style="background-color: #fff;">
            <td class="center font-bold" width="35%">CURSO</td>
            <td class="center font-bold">ASIGNATURA</td>
            <td class="center font-bold" width="15%">HORAS</td>
          </tr>
          ` + (() => {
              const lectivas = cargasVivas.filter(c => c.tipoCarga === 'LECTIVA');
              const normales: any[] = [];
              const combinados: Record<string, any[]> = {};
              
              lectivas.forEach(c => {
                if (c.esCombinado && c.grupoCombinado) {
                  const asig = c.codAsignatura || 'GEN';
                  const key = `${asig}_${c.grupoCombinado.toUpperCase().trim()}`;
                  if (!combinados[key]) combinados[key] = [];
                  combinados[key].push(c);
                } else {
                  normales.push(c);
                }
              });

              let rowsHtml = '';
              
              // Render normales
              normales.forEach(c => {
                rowsHtml += "<tr><td class='center'>" + getGradoNombre(c.tienCod, c.grteCod) + (c.letraCurso ? " " + c.letraCurso : "") + "</td>" +
                            "<td class='center'>" + (todasAsignaturas.find(a => a.asigCod === c.codAsignatura)?.asigDescripcion || c.nombre) + (c.especialidad ? ` (${c.especialidad})` : "") + "</td>" +
                            "<td class='center'>" + c.horas + "</td></tr>";
              });

              // Render combinados
              for (const key in combinados) {
                const arr = combinados[key];
                const asigObj = todasAsignaturas.find(a => a.asigCod === arr[0].codAsignatura);
                const asigName = asigObj ? asigObj.asigDescripcion : arr[0].nombre;
                const especialidad = arr[0].especialidad ? ` (${arr[0].especialidad})` : "";
                const cursosComb = arr.map((c: any) => getGradoNombre(c.tienCod, c.grteCod) + (c.letraCurso ? " " + c.letraCurso : "")).join(" + ");
                const maxHoras = Math.max(...arr.map((c: any) => c.horas));
                rowsHtml += "<tr><td class='center' style='font-size: 11px;'>" + cursosComb + "</td>" +
                            "<td class='center'>" + asigName + especialidad + " <span style='font-size: 10px; color: #666;'>(Multigrado)</span></td>" +
                            "<td class='center'>" + maxHoras + "</td></tr>";
              }
              
              return rowsHtml;
            })() + `
          <tr style="background-color: #f3f4f6; font-weight: bold;">
            <td colspan="2" style="text-align: right;">HORAS PEDAGÓGICAS (LECTIVAS / AULA)</td>
            <td class="center">${Math.round(horasLectivasAsignadas)}</td>
          </tr>
          <tr style="background-color: #f3f4f6; font-weight: bold;">
            <td colspan="2" style="text-align: right;">HORAS CRONOLÓGICAS LECTIVAS</td>
            <td class="center">${formatTime(horasLectivasAsignadas * 45 / 60)}</td>
          </tr>
        </table>

        <table>
          <tr><th colspan="2" class="center">DESCRIPCIÓN HORAS NO LECTIVAS</th></tr>
          ` + cargasVivas.filter(c => c.tipoCarga === 'NO_LECTIVA').map(c => 
            "<tr><td>" + c.nombre + "</td>" +
            "<td class='center' width='30%'>" + formatTime(c.horas) + "</td></tr>"
          ).join('') + `
          <tr style="background-color: #f3f4f6; font-weight: bold;">
            <td style="text-align: right;">TOTAL HORAS NO LECTIVAS</td>
            <td class="center" width="30%">${formatTime(horasNoLectivasAsignadas)}</td>
          </tr>
        </table>


          <table>
            <tr><th colspan="2" class="center">CÁLCULO HORAS CRONOLÓGICAS CONTRATO</th></tr>
          <tr>
            <td>HORAS CRONOLÓGICAS LECTIVAS</td>
            <td class="center" width="30%">${formatTime(horasLectivasAsignadas * 45 / 60)}</td>
          </tr>
          ` + cargasVivas.filter(c => c.tipoCarga === 'EXTRACURRICULAR').map(c => 
            "<tr><td>HORAS CRONOLÓGICAS " + c.nombre.toUpperCase() + "</td>" +
            "<td class='center'>" + formatTime(c.horas) + "</td></tr>"
          ).join('') + `
          <tr>
            <td>HORAS CRONOLÓGICAS RECREO</td>
            <td class="center">${formatTime(recreoDecimal)}</td>
          </tr>
          <tr>
            <td>HORAS CRONOLÓGICAS NO LECTIVAS</td>
            <td class="center">${formatTime(horasNoLectivasAsignadas)}</td>
          </tr>
          ` + (colacion > 0 ? `<tr>
            <td>DERECHO A COLACIÓN</td>
            <td class="center">${formatTime(colacion)}</td>
          </tr>` : '') + `
          <tr style="background-color: #e5e7eb; font-weight: bold;">
            <td style="text-align: right;">TOTAL HORAS CONTRATO</td>
            <td class="center">${Math.ceil(asigTotal)} H</td>
          </tr>
        </table>
        ` + (observacionCarga ? `
        <div class="section">Observaciones Adicionales</div>
        <p style="font-size: 14px; text-align: justify; white-space: pre-wrap;">${observacionCarga}</p>
        ` : ``) + `

        <div class="section">III. Declaración de Conocimiento y Resolución del Docente</div>
        <p style="font-size: 13px; text-align: justify; margin-bottom: 12px;">Mediante el presente documento, declaro haber tomado conocimiento detallado de la propuesta de mi carga horaria lectiva y no lectiva para el año escolar 2027 en el establecimiento indicado, manifestando a continuación mi decisión (marcar con una X):</p>

        <div style="display: flex; gap: 40px; margin: 14px 0 18px 0; font-size: 14px; font-weight: bold;">
          <div style="display: flex; align-items: center; gap: 10px;">
            <span style="display: inline-block; width: 22px; height: 22px; border: 2px solid #000;"></span>
            <span>ACEPTO PROPUESTA DE CARGA HORARIA</span>
          </div>
          <div style="display: flex; align-items: center; gap: 10px;">
            <span style="display: inline-block; width: 22px; height: 22px; border: 2px solid #000;"></span>
            <span>RECHAZO PROPUESTA DE CARGA HORARIA</span>
          </div>
        </div>

        <div style="border: 1px solid #000; padding: 10px 12px; margin-bottom: 20px;">
          <div style="font-size: 12px; font-weight: bold; margin-bottom: 18px;">OBSERVACIONES DEL DOCENTE (Completar de puño y letra):</div>
          <div style="border-bottom: 1px dotted #555; height: 24px; margin-bottom: 8px;"></div>
          <div style="border-bottom: 1px dotted #555; height: 24px; margin-bottom: 8px;"></div>
          <div style="border-bottom: 1px dotted #555; height: 24px; margin-bottom: 8px;"></div>
          <div style="border-bottom: 1px dotted #555; height: 24px;"></div>
        </div>

        <p style="font-size: 14px; margin-top: 25px;">En Antofagasta, a ____ de ______________ de 202__.</p>

        <div class="flex">
          <div class="signature">
            <strong>${docenteSeleccionadoObj.nombres} ${docenteSeleccionadoObj.apellidos}</strong><br/>
            Docente<br/>
            RUT: ${docenteSeleccionadoObj.rut}
          </div>
          <div class="signature">
            <strong>${directorName}</strong><br/>
            Director(a)<br/>
            Timbre Institucional
          </div>
        </div>
      </body>
    </html>
    `;
    
    const printWindow = window.open('', '', 'width=800,height=900') as any;
    if (printWindow) {
      printWindow.document.write(html);
      printWindow.document.close();
      printWindow.focus();
      setTimeout(() => {
        printWindow.print();
        printWindow.close();
      }, 250);
    }
  };

  return (
    <div className="flex flex-col gap-6 h-full">
      <div className="flex justify-between items-center">
          <h1 className="text-2xl font-semibold text-[#016098]">Asignación de Carga</h1>
          <div className="flex gap-2 flex-wrap">
            <button
              onClick={() =>
                abrirVentanaImpresionCertificados(
                  docentes.map(d => ({
                    docente: d,
                    cargasDocente:
                      String(d.id) === String(docenteSeleccionado)
                        ? cargasVivas
                        : todasCargas.filter(c => c.docenteId === d.id),
                    observacionCarga:
                      String(d.id) === String(docenteSeleccionado)
                        ? observacionCarga
                        : d.establecimientos?.[0]?.observacionCarga || '',
                    estadoSituacionCarga: d.estadoSituacionCarga,
                  })),
                  {
                    estName: estConfig?.esedDescripcion || 'Establecimiento Educativo',
                    directorName: estConfig?.nombreDirector || 'Director(a)',
                    grados,
                    todasAsignaturas,
                    actividadesNL,
                    actividadesExt,
                    tablaConversion,
                    modoPie6535,
                    escenario,
                  },
                  `Formularios Carga Horaria - ${estConfig?.esedDescripcion || 'Establecimiento'}`
                )
              }
              disabled={docentes.length === 0}
              className="bg-[#016098] hover:bg-blue-800 text-white px-4 py-2 rounded-lg font-medium transition-colors disabled:opacity-50"
            >
              📚 Imprimir Todos los PDF (RBD)
            </button>
            <button 
              onClick={printCertificado}
              disabled={!docenteSeleccionado}
              className="bg-white border border-gray-300 text-gray-700 hover:bg-gray-50 px-4 py-2 rounded-lg font-medium transition-colors disabled:opacity-50"
            >
              Generar Certificado PDF
            </button>
            <button 
          onClick={handleGuardar}
          disabled={saving || !docenteSeleccionado || esModoSoloLectura}
          className="bg-green-600 hover:bg-green-700 text-white px-6 py-2 rounded-lg font-medium transition-colors disabled:opacity-50"
        >
          {esModoSoloLectura ? '🔒 Carga Cerrada (Solo Lectura)' : saving ? 'Guardando...' : 'Guardar Carga'}
          </button>
          </div>
        </div>

      <div className="flex-1 flex flex-col gap-6">
        
        {/* Header Docente */}
        <div className="bg-white rounded-xl shadow-sm border border-[#e2e8f0] p-4 flex flex-col lg:flex-row lg:items-center gap-4 lg:gap-6">
          <div className="w-full lg:w-1/4 xl:w-[20%] shrink-0">
            <label className="block text-sm font-semibold text-gray-700 mb-1">Seleccionar Docente</label>
            <select 
              className="w-full border border-gray-300 rounded-lg p-2.5 text-sm"
              value={docenteSeleccionado}
              onChange={(e) => {
                setDocenteSeleccionado(e.target.value);
                setTipoEnsenanzaSeleccionado('');
                setGradoSeleccionado('');
              }}
            >
              <option value="">-- Buscar Docente --</option>
              {docentes.map(d => (
                <option key={d.id} value={d.id}>{d.apellidos}, {d.nombres}</option>
              ))}
            </select>
          </div>
          
          {docenteSeleccionadoObj && (
            <div className="flex-1 flex flex-col md:flex-row gap-4 md:gap-6 lg:border-l lg:pl-6 border-gray-200 w-full">
              <div className="flex flex-col justify-center min-w-[120px] shrink-0">
                <span className="text-[10px] text-gray-500 uppercase font-bold tracking-wider">Horas Contrato</span>
                <span className="text-lg font-bold text-[#016098] leading-none mb-1">{totalHorasContrato} hrs crono</span>
                <span className="text-[10px] text-gray-500 font-medium">Titularidad: {docenteSeleccionadoObj.horasTitular || 0} hrs</span>
              </div>
              
              <div className="flex-1 md:border-l md:pl-6 border-gray-200 flex flex-col justify-center gap-3">
                <div>
                  <div className="flex justify-between text-xs mb-1">
                    <span className="font-medium text-[#39BABD]">{horasPieCrono > 0 ? `Aula + JEC + PIE (Máx: ${maxLectivasPedagogicas} ped)` : `Aula + JEC (Máx: ${maxLectivasPedagogicas} ped)`}</span>
                    <span className={`font-bold ${lectivasPedConPieExacto > maxLectivasPedagogicas ? 'text-red-500' : 'text-[#64748b]'}`}>{horasPieCrono > 0 ? Number(lectivasPedConPieExacto.toFixed(2)) : Math.round(horasLectivasAsignadas)} / {Math.round(maxLectivasPedagogicas)}</span>
                  </div>
                  <div className="w-full bg-gray-100 rounded-full h-1.5 overflow-hidden">
                    <div className={`h-1.5 rounded-full transition-all duration-500 ${lectivasPedConPieExacto > maxLectivasPedagogicas ? 'bg-red-500' : 'bg-[#39BABD]'}`} style={{ width: `${Math.min(100, pctLectivas)}%` }}></div>
                  </div>
                </div>
                
                <div>
                  <div className="flex justify-between text-xs mb-1">
                    <span className="font-medium text-[#F59E0B]">No Lectivas (Max Contrato: {maxNoLectivasStr})</span>
                    <span className={`font-bold ${horasNoLectivasAsignadas > maxNoLectivasDecimal ? 'text-red-500' : 'text-[#64748b]'}`}>{formatCronoDecimal(horasNoLectivasAsignadas)} / {formatCronoDecimal(maxNoLectivasDecimal)}</span>
                  </div>
                  <div className="w-full bg-gray-100 rounded-full h-1.5 overflow-hidden">
                    <div className={`h-1.5 rounded-full transition-all duration-500 ${horasNoLectivasAsignadas > maxNoLectivasDecimal ? 'bg-red-500' : 'bg-[#F59E0B]'}`} style={{ width: `${Math.min(100, pctNoLectivas)}%` }}></div>
                  </div>
                  <div className="mt-1.5 flex justify-between text-xs">
                    <span className="text-gray-600 font-semibold">Máx. proporcional (referencia):</span>
                    <span className={`font-bold ${horasNoLectivasAsignadas > maxNoLectivasPropDecimal ? 'text-red-500' : 'text-[#64748b]'}`}>{maxNoLectivasPropStr ? maxNoLectivasPropStr.replace(':', ' H ') + ' MIN' : '0 H 00 MIN'} {horasNoLectivasAsignadas > maxNoLectivasPropDecimal && '(Excedido)'}</span>
                  </div>
                </div>
              </div>

              <div className="w-full md:w-auto xl:w-[40%] shrink-0 md:border-l md:pl-6 border-gray-200 flex flex-col justify-center">
                <div className="flex flex-col sm:flex-row xl:items-center gap-4">
                  <div className="shrink-0">
                    <span className="text-[10px] text-gray-500 uppercase font-bold tracking-wider mb-1 block">Total Asignado (Aprox)</span>
                    <div className="flex items-baseline gap-2">
                      <span className={`text-2xl font-bold ${((horasLectivasAsignadas * 45 / 60) + recreoDecimal) + horasNoLectivasAsignadas + horasExtraAsignadas + colacion > totalHorasContrato ? 'text-red-500' : 'text-green-600'}`}>
                        {Math.ceil(((horasLectivasAsignadas * 45 / 60) + recreoDecimal) + horasNoLectivasAsignadas + horasExtraAsignadas + colacion)} H
                      </span>
                      <span className="text-xs font-medium text-gray-400">/ {totalHorasContrato} hrs</span>
                    </div>
                  </div>
                  
                  <div className="bg-[#f8fafc] border border-gray-200 rounded text-[9px] text-gray-600 flex-1 w-full flex flex-col">
                    <div className="flex justify-between border-b border-gray-100 p-1.5 px-2"><span>HA{horasPieVisual > 0 ? ' (+PIE)' : ''}:</span> <span className="font-semibold text-gray-800">{formatCronoDecimal((horasLectivasAsignadas * 45 / 60) + horasPieVisual)}</span></div>
                    <div className="flex justify-between border-b border-gray-100 p-1.5 px-2"><span>Recreo:</span> <span className="font-semibold text-gray-800">{formatCronoDecimal(recreoDecimal)}</span></div>
                    {horasNoLectivasAsignadas > 0 && <div className="flex justify-between border-b border-gray-100 p-1.5 px-2"><span>HNL:</span> <span className="font-semibold text-gray-800">{formatCronoDecimal(horasNoLectivasAsignadas)}</span></div>}
                    {(horasExtraAsignadas - horasPieVisual) > 0 && <div className="flex justify-between border-b border-gray-100 p-1.5 px-2"><span>HE:</span> <span className="font-semibold text-gray-800">{formatCronoDecimal(horasExtraAsignadas - horasPieVisual)}</span></div>}
                    {colacion > 0 && <div className="flex justify-between border-b border-gray-100 p-1.5 px-2"><span>Colación:</span> <span className="font-semibold text-gray-800">{formatCronoDecimal(colacion)}</span></div>}
                    <div className="flex justify-between p-1.5 px-2 bg-gray-50 text-[#016098] font-bold rounded-b">
                      <span>TOTAL EXACTO:</span>
                      <span>{formatCronoDecimal(((horasLectivasAsignadas * 45 / 60) + recreoDecimal) + horasNoLectivasAsignadas + horasExtraAsignadas + colacion)}</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        <div className="flex-1 grid grid-cols-1 lg:grid-cols-2 gap-4 h-full min-h-[400px]">
          <div className="bg-white rounded-xl shadow-sm border border-[#e2e8f0] flex flex-col overflow-hidden">
            <div className="flex border-b border-[#e2e8f0] bg-gray-50">
              <button 
                className={`flex-1 py-3 text-xs font-semibold text-center transition-colors ${activeTab === 'LECTIVA' ? 'bg-[#f0f9ff] text-[#016098] border-b-2 border-[#016098]' : 'text-gray-500 hover:bg-gray-100'}`}
                onClick={() => setActiveTab('LECTIVA')}
              >
                1. Lectivas (Aula/JEC)
              </button>
              <button 
                className={`flex-1 py-3 text-xs font-semibold text-center transition-colors ${activeTab === 'NO_LECTIVA' ? 'bg-[#fffbeb] text-[#d97706] border-b-2 border-[#d97706]' : 'text-gray-500 hover:bg-gray-100'}`}
                onClick={() => setActiveTab('NO_LECTIVA')}
              >
                2. No Lectivas
              </button>
              <button 
                className={`flex-1 py-3 text-xs font-semibold text-center transition-colors ${activeTab === 'EXTRACURRICULAR' ? 'bg-[#f3e8ff] text-[#7e22ce] border-b-2 border-[#7e22ce]' : 'text-gray-500 hover:bg-gray-100'}`}
                onClick={() => setActiveTab('EXTRACURRICULAR')}
              >
                3. Extracurricular
              </button>
            </div>
            
            <div className="flex-1 flex flex-col overflow-hidden">
              {activeTab === 'LECTIVA' && (
                <>
                  <div className="p-4 border-b border-gray-100 bg-[#f8fafc] grid grid-cols-2 gap-3">
                     {/* Toggle Mode */}
                     <div className="col-span-2 flex justify-center mb-2">
                       <div className="bg-white border rounded-lg p-1 inline-flex shadow-sm">
                         <button 
                           onClick={() => { setModoAsignacion('GENERALISTA'); setAsignaturaSeleccionada(''); setGradoSeleccionado(''); setTipoEnsenanzaSeleccionado(''); }}
                           className={`px-4 py-1.5 text-sm font-medium rounded-md transition-colors ${modoAsignacion === 'GENERALISTA' ? 'bg-[#016098] text-white' : 'text-gray-600 hover:bg-gray-100'}`}
                         >
                           Modo Generalista
                         </button>
                         <button 
                           onClick={() => { setModoAsignacion('ESPECIALISTA'); setAsignaturaSeleccionada(''); setGradoSeleccionado(''); setTipoEnsenanzaSeleccionado(''); }}
                           className={`px-4 py-1.5 text-sm font-medium rounded-md transition-colors ${modoAsignacion === 'ESPECIALISTA' ? 'bg-[#016098] text-white' : 'text-gray-600 hover:bg-gray-100'}`}
                         >
                           Modo Especialista
                        </button>
                      </div>
                    </div>

                    {modoAsignacion === 'GENERALISTA' ? (
                       <>
                          <div>
                            <label className="block text-xs font-semibold text-gray-600 mb-1">
                              Tipo de Enseñanza {grados.length === 0 ? '(0 grados)' : `(${ensenanzasUnicas.length} tipos)`}
                            </label>
                            <select 
                              className="w-full border border-gray-300 rounded p-1.5 text-sm"
                              value={tipoEnsenanzaSeleccionado}
                              onChange={e => {
                                setTipoEnsenanzaSeleccionado(e.target.value);
                                setGradoSeleccionado('');
                              }}
                            >
                              <option value="">-- Seleccionar --</option>
                              {ensenanzasUnicas.map(e => e && e.tienCod ? (
                                <option key={e.tienCod} value={e.tienCod}>{e.tienDescripcion}</option>
                              ) : null)}
                            </select>
                          </div>
                          <div>
                            <label className="block text-xs font-semibold text-gray-600 mb-1">Grado</label>
                            <select 
                              className="w-full border border-gray-300 rounded p-1.5 text-sm"
                              value={gradoSeleccionado}
                              onChange={e => setGradoSeleccionado(e.target.value)}
                              disabled={!tipoEnsenanzaSeleccionado}
                            >
                              <option value="">-- Seleccionar --</option>
                              {grados.filter(g => g && g.tienCod && g.tienCod.toString() === tipoEnsenanzaSeleccionado).map(g => (
                                <option key={`${g.tienCod}-${g.grteCod}`} value={`${g.tienCod}-${g.grteCod}`}>
                                  {g.grteDescrip || 'Grado'}
                                </option>
                              ))}
                            </select>
                          </div>
                       </>
                     ) : (
                       <div className="col-span-2">
                         <label className="block text-xs font-semibold text-gray-600 mb-1">Asignatura</label>
                         <select
                           className="w-full border border-gray-300 rounded p-1.5 text-sm"
                           value={asignaturaSeleccionada}
                           onChange={e => setAsignaturaSeleccionada(e.target.value)}
                         >
                           <option value="">-- Seleccionar Asignatura --</option>
                           {Array.from(new Map(todosLosDetalles.map(d => [`${d.codAsignatura}-${d.especialidad || 'NONE'}`, d])).values())
                               .map(d => {
                                 const a = todasAsignaturas.find(asig => asig.asigCod === d.codAsignatura);
                                 return a ? { ...a, _especialidad: d.especialidad } : null;
                               })
                               .filter(Boolean)
                               .sort((a, b) => a.asigDescripcion.localeCompare(b.asigDescripcion) || (a._especialidad || '').localeCompare(b._especialidad || ''))
                               .map(a => (
                               <option key={`${a.asigCod}-${a._especialidad || 'NONE'}`} value={`${a.asigCod}-${a._especialidad || 'NONE'}`}>
                                 {a.asigDescripcion} {a._especialidad ? `(${a._especialidad})` : ''}
                               </option>
                             ))}
                         </select>
                         </div>
                       )}

                      <div className="col-span-2 flex items-center gap-4 bg-gray-50 p-3 rounded-lg border border-gray-200">
                        <label className="flex items-center gap-2 cursor-pointer">
                          <input type="checkbox" checked={esDesdobleUI} onChange={e => setEsDesdobleUI(e.target.checked)} className="rounded border-gray-300 text-[#016098] focus:ring-[#016098]" />
                          <span className="text-sm font-semibold text-gray-700">Es Grupo Paralelo (Desdoble/Dupla)</span>
                        </label>
                          {esDesdobleUI && (
                            <input type="text" placeholder="Ej: Damas, Varones, Violín" value={grupoDesdobleUI} onChange={e => setGrupoDesdobleUI(e.target.value)} className="border border-gray-300 rounded p-1.5 text-sm flex-1" />
                          )}
                        </div>

                        <div className="col-span-2 flex items-center gap-4 bg-gray-50 p-3 rounded-lg border border-gray-200">
                          <label className="flex items-center gap-2 cursor-pointer">
                            <input type="checkbox" checked={esCombinadoUI} onChange={e => setEsCombinadoUI(e.target.checked)} className="rounded border-gray-300 text-[#016098] focus:ring-[#016098]" />
                            <span className="text-sm font-semibold text-gray-700">Es Curso Combinado (Multigrado)</span>
                          </label>
                          {esCombinadoUI && (
                            <input type="text" placeholder="Ej: Comb 1, Multigrado A" value={grupoCombinadoUI} onChange={e => setGrupoCombinadoUI(e.target.value)} className="border border-gray-300 rounded p-1.5 text-sm flex-1" />
                          )}
                        </div>
                    </div>
  
                    <div className="flex-1 overflow-auto p-4 custom-scrollbar">
                    {modoAsignacion === 'GENERALISTA' ? (
                      detallesPlan.length === 0 ? (
                        <div className="text-center text-[#94a3b8] mt-10">Seleccione un grado para ver el plan de estudio.</div>
                      ) : (
                        <div className="space-y-3">
                          {detallesPlan.map(det => {
                            const gInfo = grados.find(g => g.tienCod === det.tienCod && g.grteCod === det.grteCod);
                            const cursos = gInfo?.cantidadCursos || 1;
                            const totalDisp = det.horas * (det.grupos ?? cursos);
                            const letras = getLetras(gInfo);
                            
                            const cargasOtros = todasCargas.filter(c => 
                              c.docenteId.toString() !== docenteSeleccionado &&
                              c.planEstablecimientoId === det.planEstablecimientoId &&
                              c.tienCod === det.tienCod &&
                              c.grteCod === det.grteCod &&
                              c.asignaturaCod === det.codAsignatura &&
                              (c.especialidad || null) === (det.especialidad || null)
                            );

                            const cargasMias = cargasVivas.filter(c => 
                              c.planEstablecimientoId === det.planEstablecimientoId &&
                              c.tienCod === det.tienCod &&
                              c.grteCod === det.grteCod &&
                              c.codAsignatura === det.codAsignatura &&
                              (c.especialidad || null) === (det.especialidad || null)
                            );

                            const tomadasReal = calcularHorasConsumidas([...cargasOtros, ...cargasMias]);
                            const restantes = totalDisp - tomadasReal;

                            return (
                              <div key={det.id} className="flex justify-between items-center p-3 border border-[#e2e8f0] rounded-lg hover:border-[#016098] transition-colors bg-white shadow-sm">
                                <div>
                                  <p className="font-medium text-[#1e293b] text-sm">{det.asignatura?.asigDescripcion} {det.especialidad && <span className="ml-2 px-1.5 py-0.5 rounded bg-blue-100 text-blue-800 text-[10px] font-bold tracking-widest uppercase">{det.especialidad}</span>}</p>
                                  <p className="text-xs text-[#64748b]">{det.horas} Pedagógicas/curso • {det.formacion}</p>
                                  <div className="mt-1 text-xs font-bold text-[#016098]">
                                    Disp: {restantes} / {totalDisp} hrs ped
                                  </div>
                                </div>
                                <div className="flex gap-1 flex-wrap justify-end max-w-[200px]">
                                  {letras.map((l: string) => {
    const assignedToMe = cargasVivas.some(c => 
      c.codAsignatura === det.codAsignatura && 
      c.tienCod === det.tienCod && 
      c.grteCod === det.grteCod && 
      c.letraCurso === l &&
      (!esDesdobleUI || c.grupoDesdoble === (grupoDesdobleUI || 'Grupo'))
    );
    
    const groupKey = esDesdobleUI ? (grupoDesdobleUI || 'Grupo').toUpperCase().trim() : 'DEFAULT';
    const myH = cargasVivas
        .filter(c => c.tienCod === det.tienCod && c.grteCod === det.grteCod && c.codAsignatura === det.codAsignatura && c.letraCurso === l && (!esDesdobleUI || ((c.esDesdoble ? (c.grupoDesdoble||'GRUPO').toUpperCase().trim() : 'DEFAULT') === groupKey)))
        .reduce((sum, c) => sum + c.horas, 0);
    const otherCargas = todasCargas
          .filter(c => c.docenteId.toString() !== docenteSeleccionado && c.tienCod === det.tienCod && c.grteCod === det.grteCod && c.asignaturaCod === det.codAsignatura && c.letraCurso === l && (!esDesdobleUI || ((c.esDesdoble ? (c.grupoDesdoble||'GRUPO').toUpperCase().trim() : 'DEFAULT') === groupKey)));
      const otherH = otherCargas.reduce((sum, c) => sum + c.horasAllocadas, 0);
      
      const nombresDocentes = otherCargas.map(c => {
         const d = docentes.find(doc => doc.id === c.docenteId);
         return d ? `${d.nombres} ${d.apellidos}` : 'Otro Docente';
      });
      const docentesAsignadosUnicos = Array.from(new Set(nombresDocentes));
    
    const letterIsFull = (myH + otherH) >= det.horas;
    const combKeyUI = (grupoCombinadoUI || 'Comb1').toUpperCase().trim();
    const yaExisteGrupoCombinado = esCombinadoUI && [...cargasOtros, ...cargasMias].some(
      c => c.esCombinado && ((c.grupoCombinado || 'Comb1').toUpperCase().trim() === combKeyUI)
    );

    return (
      <button 
        key={l}
        onClick={() => handleAsignarLectiva(det, l)}
        disabled={!docenteSeleccionado || (!esDesdobleUI && !yaExisteGrupoCombinado && restantes < det.horas) || assignedToMe || letterIsFull}
        className={`px-2 py-1 rounded text-xs font-bold transition-colors ${assignedToMe ? 'bg-green-100 text-green-700' : letterIsFull ? 'bg-red-50 text-red-500 cursor-not-allowed opacity-60' : 'bg-gray-100 text-gray-700 hover:bg-[#016098] hover:text-white disabled:opacity-50 disabled:hover:bg-gray-100 disabled:hover:text-gray-700'}`}
        title={assignedToMe ? "Ya asignado a este docente" : letterIsFull ? `Letra sin horas disponibles (Asignado a: ${docentesAsignadosUnicos.join(', ')})` : (docentesAsignadosUnicos.length > 0 ? `Asignar (Horas parciales en: ${docentesAsignadosUnicos.join(', ')})` : "Asignar")}
      >
        Asignar {l}
      </button>
    );
  })}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )
                    ) : (
                      !asignaturaSeleccionada ? (
                        <div className="text-center text-[#94a3b8] mt-10">Seleccione una asignatura para ver los cursos.</div>
                      ) : (
                        <div className="space-y-3">
                          {Array.from(new Map(todosLosDetalles.filter(d => `${d.codAsignatura}-${d.especialidad || 'NONE'}` === asignaturaSeleccionada).map(d => [`${d.tienCod}-${d.grteCod}-${d.codAsignatura}-${d.especialidad || 'NONE'}`, d])).values()).map((det: any) => {
                            const gInfo = grados.find(g => g.tienCod === det.tienCod && g.grteCod === det.grteCod);
                            if (!gInfo) return null;
                            const cursos = gInfo.cantidadCursos || 1;
                            const totalDisp = det.horas * (det.grupos ?? cursos);
                            const letras = getLetras(gInfo);
                            
                            const cargasOtros = todasCargas.filter(c => 
                              c.docenteId.toString() !== docenteSeleccionado &&
                              c.planEstablecimientoId === det.planEstablecimientoId &&
                              c.tienCod === det.tienCod &&
                              c.grteCod === det.grteCod &&
                              c.asignaturaCod === det.codAsignatura &&
                              (c.especialidad || null) === (det.especialidad || null)
                            );

                            const cargasMias = cargasVivas.filter(c => 
                              c.planEstablecimientoId === det.planEstablecimientoId &&
                              c.tienCod === det.tienCod &&
                              c.grteCod === det.grteCod &&
                              c.codAsignatura === det.codAsignatura &&
                              (c.especialidad || null) === (det.especialidad || null)
                            );

                            const tomadasReal = calcularHorasConsumidas([...cargasOtros, ...cargasMias]);
                            const restantes = totalDisp - tomadasReal;

                            return (
                              <div key={det.id} className="flex justify-between items-center p-3 border border-[#e2e8f0] rounded-lg hover:border-[#016098] transition-colors bg-white shadow-sm">
                                <div>
                                  <p className="font-medium text-[#1e293b] text-sm">{gInfo.grteDescrip} ({gInfo.tipoEnsenanza?.tienDescripcion}) {det.especialidad && <span className="ml-2 px-1.5 py-0.5 rounded bg-blue-100 text-blue-800 text-[10px] font-bold tracking-widest uppercase">{det.especialidad}</span>}</p>
                                  <p className="text-xs text-[#64748b]">{det.horas} Pedagógicas/curso • {det.formacion}</p>
                                  <div className="mt-1 text-xs font-bold text-[#016098]">
                                    Disp: {restantes} / {totalDisp} hrs ped
                                  </div>
                                </div>
                                <div className="flex gap-1 flex-wrap justify-end max-w-[200px]">
                                  {letras.map((l: string) => {
    const assignedToMe = cargasVivas.some(c => 
      c.codAsignatura === det.codAsignatura && 
      c.tienCod === det.tienCod && 
      c.grteCod === det.grteCod && 
      c.letraCurso === l &&
      (!esDesdobleUI || c.grupoDesdoble === (grupoDesdobleUI || 'Grupo'))
    );
    
    const groupKey = esDesdobleUI ? (grupoDesdobleUI || 'Grupo').toUpperCase().trim() : 'DEFAULT';
    const myH = cargasVivas
        .filter(c => c.tienCod === det.tienCod && c.grteCod === det.grteCod && c.codAsignatura === det.codAsignatura && c.letraCurso === l && (!esDesdobleUI || ((c.esDesdoble ? (c.grupoDesdoble||'GRUPO').toUpperCase().trim() : 'DEFAULT') === groupKey)))
        .reduce((sum, c) => sum + c.horas, 0);
    const otherCargas = todasCargas
          .filter(c => c.docenteId.toString() !== docenteSeleccionado && c.tienCod === det.tienCod && c.grteCod === det.grteCod && c.asignaturaCod === det.codAsignatura && c.letraCurso === l && (!esDesdobleUI || ((c.esDesdoble ? (c.grupoDesdoble||'GRUPO').toUpperCase().trim() : 'DEFAULT') === groupKey)));
      const otherH = otherCargas.reduce((sum, c) => sum + c.horasAllocadas, 0);
      
      const nombresDocentes = otherCargas.map(c => {
         const d = docentes.find(doc => doc.id === c.docenteId);
         return d ? `${d.nombres} ${d.apellidos}` : 'Otro Docente';
      });
      const docentesAsignadosUnicos = Array.from(new Set(nombresDocentes));
    
    const letterIsFull = (myH + otherH) >= det.horas;
    const combKeyUI = (grupoCombinadoUI || 'Comb1').toUpperCase().trim();
    const yaExisteGrupoCombinado = esCombinadoUI && [...cargasOtros, ...cargasMias].some(
      c => c.esCombinado && ((c.grupoCombinado || 'Comb1').toUpperCase().trim() === combKeyUI)
    );

    return (
      <button 
        key={l}
        onClick={() => handleAsignarLectiva(det, l)}
        disabled={!docenteSeleccionado || (!esDesdobleUI && !yaExisteGrupoCombinado && restantes < det.horas) || assignedToMe || letterIsFull}
        className={`px-2 py-1 rounded text-xs font-bold transition-colors ${assignedToMe ? 'bg-green-100 text-green-700' : letterIsFull ? 'bg-red-50 text-red-500 cursor-not-allowed opacity-60' : 'bg-gray-100 text-gray-700 hover:bg-[#016098] hover:text-white disabled:opacity-50 disabled:hover:bg-gray-100 disabled:hover:text-gray-700'}`}
        title={assignedToMe ? "Ya asignado a este docente" : letterIsFull ? `Letra sin horas disponibles (Asignado a: ${docentesAsignadosUnicos.join(', ')})` : (docentesAsignadosUnicos.length > 0 ? `Asignar (Horas parciales en: ${docentesAsignadosUnicos.join(', ')})` : "Asignar")}
      >
        Asignar {l}
      </button>
    );
  })}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )
                    )}
                  </div>
                </>
              )}

              {activeTab === 'NO_LECTIVA' && (
                <div className="p-6 flex flex-col gap-4 h-full bg-[#f8fafc]">
                  <div>
                    <label className="block text-sm font-semibold text-gray-700 mb-1">Actividad No Lectiva</label>
                    <select 
                      className="w-full border border-gray-300 rounded-lg p-2.5 text-sm"
                      value={anlSeleccionada}
                      onChange={e => {
                        const val = e.target.value;
                        setAnlSeleccionada(val);
                        const anlInfo = actividadesNL.find(a => a.id.toString() === val);
                        if (anlInfo?.esPlanificacion && minPlanificacionDecimal > planificacionActual) {
                          setHorasManual(Number((minPlanificacionDecimal - planificacionActual).toFixed(2)));
                        } else if (anlInfo?.descripcion?.toUpperCase().includes('65/35 PIE') && deltaNoLectPie > 0) {
                          setHorasManual(deltaNoLectPie);
                        }
                      }}
                    >
                      <option value="">-- Seleccionar Actividad --</option>
                      {actividadesNL.map(a => (
                        <option key={a.id} value={a.id}>{a.descripcion} {a.esPlanificacion ? '(Planificación)' : ''}</option>
                      ))}
                    </select>
                  </div>
                  
                  <div>
                    <label className="block text-sm font-semibold text-gray-700 mb-1">Financiamiento / Origen</label>
                    <select 
                      className="w-full border border-gray-300 rounded-lg p-2.5 text-sm"
                      value={finanSeleccionado}
                      onChange={e => setFinanSeleccionado(e.target.value)}
                    >
                      <option value="Normal">Normal (Sin financiamiento especial)</option>
                      <option value="SEP">SEP (Subvención Escolar Preferencial)</option>
                      <option value="PIE">PIE (Proyecto de Integración)</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-sm font-semibold text-gray-700 mb-1">Horas Cronológicas a Asignar</label>
                    <input 
                      type="number" step="0.01" min="0"
                      className="w-full border border-gray-300 rounded-lg p-2.5 text-sm"
                      value={horasManual}
                      onChange={e => setHorasManual(parseFloat(e.target.value) || 0)}
                    />
                    <p className="text-xs text-gray-500 mt-1">
                      Se miden en horas reales de 60 mins (Equivale a: <strong>{formatCronoDecimal(horasManual)}</strong>).
                    </p>
                    {actividadesNL.find(a => a.id.toString() === anlSeleccionada)?.esPlanificacion && horasLectivasAsignadas > 0 && (
                      <p className="text-xs text-[#016098] font-semibold mt-1">
                        Mínimo requerido ({pctPlanificacion}% de {maxNoLectivasPropStr.replace(':', ' H ')} MIN): {minPlanificacionDecimal} hrs ({formatCronoDecimal(minPlanificacionDecimal)})
                      </p>
                    )}
                    {actividadesNL.find(a => a.id.toString() === anlSeleccionada)?.descripcion?.toUpperCase().includes('65/35 PIE') && (
                      <p className="text-xs text-purple-700 font-semibold mt-1">
                        Delta 65/35 PIE propuesto ({lectivasPedConPieExacto.toFixed(2)} ped. eq. vs {horasLectivasAsignadas} ped. aula): <strong>{deltaNoLectPie} hrs ({formatCronoDecimal(deltaNoLectPie)})</strong>
                      </p>
                    )}
                    {false && (
                      <p>
                      </p>
                    )}
                  </div>

                  <div className="mt-4">
                    <button 
                      onClick={handleAsignarNoLectiva}
                      disabled={!docenteSeleccionado || !anlSeleccionada}
                      className="w-full bg-[#F59E0B] hover:bg-[#d97706] text-white px-6 py-2.5 rounded-lg text-sm font-medium transition-colors disabled:opacity-50"
                    >
                      Agregar Actividad
                    </button>
                  </div>
                </div>
              )}

              {activeTab === 'EXTRACURRICULAR' && (
                <div className="p-6 flex flex-col gap-4 h-full bg-[#f8fafc]">
                  <div className="bg-purple-100 text-purple-800 p-3 rounded-lg text-xs font-medium mb-2 border border-purple-200">
                    Estas actividades no entran en la proporción 65/35.
                  </div>
                  <div>
                    <label className="block text-sm font-semibold text-gray-700 mb-1">Actividad Extracurricular</label>
                    <select 
                      className="w-full border border-gray-300 rounded-lg p-2.5 text-sm"
                      value={extSeleccionada}
                      onChange={e => {
  const val = e.target.value;
  setExtSeleccionada(val);
  const extInfo = actividadesExt.find(a => a.id.toString() === val);
  if (extInfo) {
    if (extInfo.horasDefault !== null && extInfo.horasDefault !== undefined) {
      setHorasManual(extInfo.horasDefault);
    } else {
      setHorasManual(1);
    }
  }
}}
                    >
                      <option value="">-- Seleccionar Actividad --</option>
                      {actividadesExt.map(a => (
                        <option key={a.id} value={a.id}>{a.descripcion}</option>
                      ))}
                    </select>
                  </div>
                  
                  <div>
                    <label className="block text-sm font-semibold text-gray-700 mb-1">Financiamiento / Origen</label>
                    <select 
                      className="w-full border border-gray-300 rounded-lg p-2.5 text-sm"
                      value={finanSeleccionado}
                      onChange={e => setFinanSeleccionado(e.target.value)}
                    >
                      <option value="Normal">Normal</option>
                      <option value="SEP">SEP</option>
                      <option value="PIE">PIE</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-sm font-semibold text-gray-700 mb-1">Horas a Asignar</label>
                    <input 
                      type="number" step="0.01" min="0"
                      className="w-full border border-gray-300 rounded-lg p-2.5 text-sm"
                      value={horasManual}
                      onChange={e => setHorasManual(parseFloat(e.target.value) || 0)}
                    />
                  </div>

                  <div className="mt-4">
                    <button 
                      onClick={handleAsignarExtracurricular}
                      disabled={!docenteSeleccionado || !extSeleccionada}
                      className="w-full bg-[#7e22ce] hover:bg-[#6b21a8] text-white px-6 py-2.5 rounded-lg text-sm font-medium transition-colors disabled:opacity-50"
                    >
                      Agregar Extracurricular
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Panel Derecho: Carga VIVA del docente */}
          <div className="bg-white rounded-xl shadow-sm border border-[#e2e8f0] flex flex-col overflow-hidden">
            <div className="p-4 border-b border-[#e2e8f0] bg-[#f8fafc]">
              <h3 className="font-semibold text-[#1e293b]">Carga Actual del Docente</h3>
            </div>
            <div className="p-4 bg-gray-50 border-b border-gray-200">
                <label className="block text-sm font-semibold text-gray-700 mb-1">Observaciones Globales (se imprimirán en el certificado)</label>
                <textarea 
                  className="w-full border border-gray-300 rounded-lg p-2.5 text-sm h-16 resize-none"
                  placeholder="Ingrese observaciones..."
                  value={observacionCarga}
                  onChange={(e) => setObservacionCarga(e.target.value)}
                  disabled={!docenteSeleccionado}
                />
              </div>
              <div className="flex-1 overflow-auto p-4 custom-scrollbar">
              {!docenteSeleccionado ? (
                 <div className="text-center text-[#94a3b8] mt-10">Seleccione un docente primero.</div>
              ) : (
                <div className="space-y-2">
                  
                  <div className="flex justify-between items-center p-3 border rounded-lg border-gray-300 bg-gray-50 text-gray-700">
                    <div>
                      <p className="font-medium text-sm">Derecho a Colación</p>
                      <p className="text-xs opacity-75">Global</p>
                      <div className="flex items-center gap-2 mt-1">
                        <span className="text-xs font-bold opacity-90">{colacion} Crono</span>
                        <span className="text-[10px] px-2 py-0.5 rounded-full font-bold bg-gray-200 text-gray-800">
                          COLACIÓN
                        </span>
                      </div>
                    </div>
                    <button disabled className="text-gray-400 px-3 py-1 rounded text-sm font-medium cursor-not-allowed">
                      Fijo
                    </button>
                  </div>
                  {cargasVivas.length === 0 && (
                    <div className="text-center text-[#94a3b8] mt-4 py-4 border-t border-dashed border-gray-200">
                      Aún no tiene horas de docencia o actividades asignadas.
                    </div>
                  )}
                  {cargas.map((carga, index) => {
                    if (carga.eliminada) return null;
                    const esHorasPie =
                      mostrarPieEnLectivas &&
                      carga.tipoCarga === 'EXTRACURRICULAR' &&
                      (carga.actividadExtracurricularId === 9 ||
                        String(carga.nombre || '').toUpperCase().startsWith('HORAS PIE'));
                    const esVisualLectiva = carga.tipoCarga === 'LECTIVA' || esHorasPie;
                    const color = esVisualLectiva ? 'border-[#bae6fd] bg-[#f0f9ff] text-[#016098]' : 
                                  carga.tipoCarga === 'NO_LECTIVA' ? 'border-[#fef08a] bg-[#fffbeb] text-[#d97706]' : 
                                  'border-purple-200 bg-purple-50 text-purple-700';
                    const badge = esVisualLectiva ? 'bg-[#e0f2fe] text-[#39BABD]' : 
                                  carga.tipoCarga === 'NO_LECTIVA' ? 'bg-[#fef3c7] text-[#F59E0B]' : 
                                  'bg-purple-200 text-purple-800';

                    return (
                      <div key={index} className={`flex justify-between items-center p-3 border rounded-lg ${color}`}>
                        <div>
                          <p className="font-medium text-sm">
                            {carga.nombre}
                          </p>
                          <p className="text-xs opacity-75">
                            {carga.tipoCarga === 'LECTIVA' ? `${getGradoNombre(carga.tienCod, carga.grteCod)} ${carga.letraCurso || ''}`.trim() : (carga.financiamiento ? `Financiamiento: ${carga.financiamiento}` : 'Global')}
                          </p>
                          <div className="flex items-center gap-2 mt-1">
                            <div className="flex items-center gap-1 bg-white rounded px-1 py-0.5 border border-gray-200 shadow-sm">
                              <button 
                                onClick={() => handleCambiarHoras(index, -0.5)}
                                className="w-5 h-5 flex items-center justify-center rounded hover:bg-gray-100 text-xs font-bold text-gray-600 transition-colors"
                              >
                                -
                              </button>
                              <span className="text-xs font-bold opacity-90 min-w-[28px] px-1 text-center">{carga.horas}</span>
                              <button 
                                onClick={() => handleCambiarHoras(index, 0.5)}
                                className="w-5 h-5 flex items-center justify-center rounded hover:bg-gray-100 text-xs font-bold text-gray-600 transition-colors"
                              >
                                +
                              </button>
                            </div>
                            <span className="text-xs font-bold opacity-90">{carga.tipoCarga === 'LECTIVA' ? 'Ped' : `Crono (${formatCronoDecimal(carga.horas)})`}</span>
                            <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold ${badge}`}>
                              {esHorasPie ? 'LECTIVA (CRONOLÓGICAS)' : carga.tipoCarga}
                            </span>
                          </div>
                        </div>
                        <button 
                          onClick={() => handleRemover(index)}
                          className="text-red-500 hover:bg-red-50 px-3 py-1 rounded text-sm font-medium transition-colors"
                        >
                          Quitar
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

        </div>
      </div>
    </div>
  );
}
