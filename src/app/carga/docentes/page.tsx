'use client';

import React, { useState, useEffect } from 'react';
import {
  updateDocenteHoras,
  createOrUpdateDocente,
  deleteDocente,
  getCargaDocenteUnico,
  crearDocenteComodin,
  reemplazarDocenteComodin,
  convertirDocenteEnVacante,
  getDatosDocentesPage,
  getDatosPostGuardado,
  guardarResolucionCargaDocente,
  obtenerDocumentoFirmadoDocente,
  updateEstadoSituacionCargaDocente
} from '../../actions';
import {
  abrirVentanaImpresionCertificados,
  ESTADOS_SITUACION_CARGA,
  EstadoSituacionCarga
} from '@/lib/pdfCertificado';
import * as XLSX from 'xlsx';

export default function DocentesPage() {
  const parseCronoToDecimal = (cronoVal: string | number) => {
    if (!cronoVal) return 0;
    if (typeof cronoVal === 'number') return cronoVal;
    const parts = cronoVal.toString().split(':');
    if (parts.length === 2) {
      return parseInt(parts[0], 10) + parseInt(parts[1], 10) / 60;
    }
    return Number(cronoVal);
  };

  const formatCronoDecimal = (decimal: number) => {
    const horas = Math.floor(decimal);
    const mins = Math.round((decimal - horas) * 60);
    if (mins === 60) return `${horas + 1}:00`;
    return `${horas}:${mins.toString().padStart(2, '0')}`;
  };

  const [docentes, setDocentes] = useState<any[]>([]);
  const [todasCargas, setTodasCargas] = useState<any[]>([]);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editHoras, setEditHoras] = useState<number>(0);
  const [loading, setLoading] = useState(false);
  const [userRol, setUserRol] = useState<string>('');
  const [establecimientoId, setEstablecimientoId] = useState<number>(2);
  const [estBloqueado, setEstBloqueado] = useState<boolean>(false);
  const esModoSoloLectura = userRol !== 'ADMIN' && estBloqueado;

  const [showAddModal, setShowAddModal] = useState(false);
  const [addForm, setAddForm] = useState({
    rut: '',
    nombres: '',
    apellidoPaterno: '',
    apellidoMaterno: '',
    horasTitular: 44,
    contrato: 'TITULAR'
  });

  const [showComodinModal, setShowComodinModal] = useState(false);
  const [comodinForm, setComodinForm] = useState({
    glosa: '',
    horasTitular: 44,
    contrato: 'VACANTE'
  });

  const [showReemplazarModal, setShowReemplazarModal] = useState(false);
  const [comodinAReemplazar, setComodinAReemplazar] = useState<any>(null);
  const [reemplazarForm, setReemplazarForm] = useState({
    rut: '',
    nombres: '',
    apellidoPaterno: '',
    apellidoMaterno: '',
    horasTitular: 44,
    contrato: 'CONTRATA'
  });

  const [showPasarVacanteModal, setShowPasarVacanteModal] = useState(false);
  const [docenteAPasarVacante, setDocenteAPasarVacante] = useState<any>(null);
  const [pasarVacanteForm, setPasarVacanteForm] = useState({
    glosa: '',
    desvincularSaliente: true
  });

  const [showCargaModal, setShowCargaModal] = useState(false);
  const [cargaDocente, setCargaDocente] = useState<any[]>([]);
  const [docenteSeleccionado, setDocenteSeleccionado] = useState<any>(null);

  const [tablaConversion, setTablaConversion] = useState<any[]>([]);
  const [estConfig, setEstConfig] = useState<any>(null);
  const [grados, setGrados] = useState<any[]>([]);
  const [todasAsignaturas, setTodasAsignaturas] = useState<any[]>([]);
  const [actividadesNL, setActividadesNL] = useState<any[]>([]);
  const [actividadesExt, setActividadesExt] = useState<any[]>([]);
  const [filtroSituacion, setFiltroSituacion] = useState<string>('TODOS');
  const [docenteCargaObs, setDocenteCargaObs] = useState('');
  const [estadoAceptacionUI, setEstadoAceptacionUI] = useState<'PENDIENTE' | 'ACEPTADO' | 'RECHAZADO'>('PENDIENTE');
  const [nombreArchivoExistente, setNombreArchivoExistente] = useState<string | null>(null);
  const [archivoFirmadoUI, setArchivoFirmadoUI] = useState<{
    nombreArchivo: string;
    mimeType: string;
    archivoBase64: string;
  } | null>(null);
  const [guardandoResolucion, setGuardandoResolucion] = useState(false);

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
    getDatosDocentesPage(estId).then((data) => {
      setDocentes(data.docentes);
      setTodasCargas(data.todasCargas);
      setTablaConversion(data.tablaConversion);
      setEstBloqueado(!!data.estConfig?.bloqueado);
      setEstConfig(data.estConfig || null);
      setGrados((data as any).grados || []);
      setTodasAsignaturas((data as any).todasAsignaturas || []);
      setActividadesNL((data as any).actividadesNL || []);
      setActividadesExt((data as any).actividadesExt || []);
    });
  }, []);

  const loadDocentes = (estId: number = establecimientoId) => {
    getDatosPostGuardado(estId).then((data) => {
      setDocentes(data.docentes);
      setTodasCargas(data.todasCargas);
    });
  };

  const handleEdit = (doc: any) => {
    setEditingId(doc.id);
    setEditHoras(doc.totalJornada || doc.horasTitular || 44);
  };

  const handleSave = async (id: number) => {
    setLoading(true);
    try {
      await updateDocenteHoras(id, editHoras, establecimientoId);
      setEditingId(null);
      loadDocentes();
    } catch (e) {
      alert((e as any)?.message || 'Error al guardar las horas del docente');
    }
    setLoading(false);
  };

  const handleAddDocente = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await createOrUpdateDocente(establecimientoId, addForm);
      setShowAddModal(false);
      setAddForm({
        rut: '',
        nombres: '',
        apellidoPaterno: '',
        apellidoMaterno: '',
        horasTitular: 44,
        contrato: 'TITULAR'
      });
      loadDocentes();
    } catch (e: any) {
      alert(e.message || 'Error agregando docente');
    }
  };

  const handleCrearComodin = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await crearDocenteComodin(
        establecimientoId,
        comodinForm.horasTitular,
        comodinForm.glosa,
        comodinForm.contrato
      );
      setShowComodinModal(false);
      setComodinForm({ glosa: '', horasTitular: 44, contrato: 'VACANTE' });
      loadDocentes();
    } catch (e: any) {
      alert(e.message || 'Error creando docente comodín');
    }
  };

  const abrirModalReemplazar = (doc: any) => {
    setComodinAReemplazar(doc);
    setReemplazarForm({
      rut: '',
      nombres: '',
      apellidoPaterno: '',
      apellidoMaterno: '',
      horasTitular: doc.horasTitular || 44,
      contrato: 'CONTRATA'
    });
    setShowReemplazarModal(true);
  };

  const handleReemplazarComodin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!comodinAReemplazar) return;
    try {
      await reemplazarDocenteComodin(comodinAReemplazar.id, establecimientoId, reemplazarForm);
      setShowReemplazarModal(false);
      setComodinAReemplazar(null);
      loadDocentes();
    } catch (e: any) {
      alert(e.message || 'Error reemplazando vacante con docente real');
    }
  };

  const abrirModalPasarVacante = (doc: any) => {
    setDocenteAPasarVacante(doc);
    setPasarVacanteForm({
      glosa: `EX ${doc.apellidoPaterno || doc.nombres}`.trim().toUpperCase(),
      desvincularSaliente: true
    });
    setShowPasarVacanteModal(true);
  };

  const handlePasarAVacante = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!docenteAPasarVacante) return;
    try {
      await convertirDocenteEnVacante(
        docenteAPasarVacante.id,
        establecimientoId,
        pasarVacanteForm.glosa,
        pasarVacanteForm.desvincularSaliente
      );
      setShowPasarVacanteModal(false);
      setDocenteAPasarVacante(null);
      loadDocentes();
    } catch (e: any) {
      alert(e.message || 'Error al convertir docente en vacante');
    }
  };

  const handleDeleteDocente = async (id: number) => {
    if (!window.confirm('¿Estás seguro de que deseas desvincular a este docente del establecimiento?')) return;
    try {
      const res: any = await deleteDocente(id, establecimientoId);
      if (res.error) {
        alert(res.error);
      } else {
        loadDocentes();
      }
    } catch (e) {
      alert('Error eliminando docente');
    }
  };

  const handleVerCarga = async (doc: any) => {
    setDocenteSeleccionado(doc);
    const estRels = doc.establecimientos || [];
    const rel = estRels.find((r: any) => r.establecimientoId === establecimientoId) || estRels[0];
    setDocenteCargaObs(rel?.observacionCarga || '');
    setEstadoAceptacionUI((rel?.estadoAceptacion as any) || 'PENDIENTE');
    setNombreArchivoExistente(rel?.nombreArchivoFirmado || null);
    setArchivoFirmadoUI(null);

    const cargas = await getCargaDocenteUnico(doc.id, establecimientoId);
    setCargaDocente(cargas);
    setShowCargaModal(true);
  };

  const handleSeleccionarArchivoFirmado = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Si es imagen, comprimir automáticamente en el navegador para optimizar almacenamiento
    if (file.type.startsWith('image/')) {
      const reader = new FileReader();
      reader.onload = ev => {
        const img = new Image();
        img.onload = () => {
          const maxDim = 1600;
          let w = img.width;
          let h = img.height;
          if (w > maxDim || h > maxDim) {
            if (w > h) {
              h = Math.round((h * maxDim) / w);
              w = maxDim;
            } else {
              w = Math.round((w * maxDim) / h);
              h = maxDim;
            }
          }
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          if (ctx) {
            ctx.fillStyle = '#FFFFFF';
            ctx.fillRect(0, 0, w, h);
            ctx.drawImage(img, 0, 0, w, h);
            const dataUrl = canvas.toDataURL('image/jpeg', 0.75);
            setArchivoFirmadoUI({
              nombreArchivo: file.name.replace(/\.[^.]+$/, '') + '.jpg',
              mimeType: 'image/jpeg',
              archivoBase64: dataUrl
            });
          }
        };
        img.src = ev.target?.result as string;
      };
      reader.readAsDataURL(file);
      return;
    }

    // Si es PDF, validar tamaño razonable (máx 2.5 MB)
    if (file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')) {
      if (file.size > 2.5 * 1024 * 1024) {
        alert('El archivo PDF supera los 2.5 MB. Por favor escanee el formulario en resolución estándar o suba una foto/imagen del documento.');
        e.target.value = '';
        return;
      }
      const reader = new FileReader();
      reader.onload = ev => {
        setArchivoFirmadoUI({
          nombreArchivo: file.name,
          mimeType: 'application/pdf',
          archivoBase64: ev.target?.result as string
        });
      };
      reader.readAsDataURL(file);
      return;
    }

    alert('Formato no soportado. Por favor adjunte un archivo PDF o una imagen (JPG, PNG).');
    e.target.value = '';
  };

  const handleGuardarResolucion = async () => {
    if (!docenteSeleccionado) return;
    if (estadoAceptacionUI === 'ACEPTADO' || estadoAceptacionUI === 'RECHAZADO') {
      if (!archivoFirmadoUI && !nombreArchivoExistente) {
        alert('Debe adjuntar el documento firmado para poder guardar si el docente Aceptó o Rechazó.');
        return;
      }
    }

    setGuardandoResolucion(true);
    try {
      const res: any = await guardarResolucionCargaDocente(
        docenteSeleccionado.id,
        establecimientoId,
        estadoAceptacionUI,
        archivoFirmadoUI
      );
      if (res?.error) {
        alert(res.error);
      } else {
        setNombreArchivoExistente(res.nombreArchivoFirmado || null);
        setArchivoFirmadoUI(null);
        loadDocentes();
        alert('Resolución y documento firmado guardados correctamente.');
      }
    } catch (err: any) {
      alert(err?.message || 'Error al guardar la resolución del docente.');
    }
    setGuardandoResolucion(false);
  };

  const handleVerDocumentoFirmado = async (docId: number) => {
    try {
      const docFirmado = await obtenerDocumentoFirmadoDocente(docId, establecimientoId);
      if (!docFirmado || !docFirmado.archivoBase64) {
        alert('No se encontró el documento adjunto.');
        return;
      }
      const res = await fetch(docFirmado.archivoBase64);
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      window.open(url, '_blank');
    } catch (err) {
      alert('Error al abrir el documento firmado.');
    }
  };

  const exportToExcel = () => {
    const dataToExport = docentes.map(d => ({
      'RUT': d.rut,
      'NOMBRES': d.nombres,
      'APELLIDO PATERNO': d.apellidoPaterno,
      'APELLIDO MATERNO': d.apellidoMaterno,
      'CONTRATO': d.contrato,
      'INICIO CONTRATO': d.inicioContrato ? new Date(d.inicioContrato).toLocaleDateString('es-CL') : '',
      'TERMINO CONTRATO': d.terminoContrato ? new Date(d.terminoContrato).toLocaleDateString('es-CL') : '',
      'HRS TITULAR': d.horasTitular,
      'HRS CONTRATO': d.horasContrato,
      'TOTAL JORNADA': d.totalJornada,
      'ESTADO CARGA': todasCargas.some(c => c.docenteId === d.id)
        ? 'CARGA OK'
        : ESTADOS_SITUACION_CARGA[(d.estadoSituacionCarga || 'CARGA_OK') as EstadoSituacionCarga]?.label ||
          'SIN CARGA',
      'RESOLUCION CARGA': d.estadoAceptacion || 'PENDIENTE',
      'DOCUMENTO FIRMADO': d.nombreArchivoFirmado ? 'ADJUNTADO' : 'SIN ADJUNTAR'
    }));

    const worksheet = XLSX.utils.json_to_sheet(dataToExport);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Docentes');
    XLSX.writeFile(workbook, 'Listado_Docentes.xlsx');
  };

  // Calcular cuál será el próximo correlativo NN sugerido
  const calcularProximoNN = () => {
    let maxNum = 0;
    docentes.forEach(d => {
      const m1 = d.apellidoPaterno?.match(/^NN(\d+)$/i);
      if (m1) {
        const n = parseInt(m1[1], 10);
        if (n > maxNum) maxNum = n;
      }
      const m2 = d.rut?.match(/^NN-[^-]+-(\d+)$/i);
      if (m2) {
        const n = parseInt(m2[1], 10);
        if (n > maxNum) maxNum = n;
      }
    });
    return `NN${maxNum + 1}`;
  };

  let horasLectivasAsignadas = 0;
  let horasNoLectivasAsignadas = 0;
  let horasExtraAsignadas = 0;

  let maxLectivasPedagogicas = 0;
  let maxNoLectivasStr = '0:00';
  let maxNoLectivasDecimal = 0;
  let recreoDecimal = 0;
  let pctLectivas = 0;
  let pctNoLectivas = 0;

  let totalHorasContrato = 0;
  let colacion = 0;

  if (showCargaModal && docenteSeleccionado) {
    const lectivasDocente = cargaDocente.filter(c => c.tipoCarga === 'LECTIVA');
    let tmpLectivas = 0;
    const combinadosDoc: Record<string, number[]> = {};
    lectivasDocente.forEach(c => {
      if (c.esCombinado && c.grupoCombinado) {
        const g = c.grupoCombinado.toUpperCase().trim();
        const asig = c.asignaturaCod || c.codAsignatura || 'GEN';
        const key = `${asig}_${g}`;
        if (!combinadosDoc[key]) combinadosDoc[key] = [];
        combinadosDoc[key].push(c.horasAllocadas || c.horas || 0);
      } else {
        tmpLectivas += c.horasAllocadas || c.horas || 0;
      }
    });
    for (const key in combinadosDoc) {
      tmpLectivas += Math.max(...combinadosDoc[key]);
    }
    horasLectivasAsignadas = tmpLectivas;
    horasNoLectivasAsignadas = cargaDocente
      .filter(c => c.tipoCarga === 'NO_LECTIVA')
      .reduce((sum, c) => sum + (c.horasAllocadas || c.horas || 0), 0);
    horasExtraAsignadas = cargaDocente
      .filter(c => c.tipoCarga === 'EXTRACURRICULAR')
      .reduce((sum, c) => sum + (c.horasAllocadas || c.horas || 0), 0);

    totalHorasContrato =
      docenteSeleccionado?.totalDefinitivo ||
      docenteSeleccionado?.totalJornada ||
      docenteSeleccionado?.horasTitular ||
      0;
    colacion = totalHorasContrato >= 30 ? 2 : 1;
    const baseAsignable = Math.max(0, totalHorasContrato - colacion);

    const conversionData = tablaConversion.find((t: any) => t.jornadaSemanal === baseAsignable);

    maxLectivasPedagogicas = conversionData
      ? conversionData.lectivasPedagogicas
      : Math.floor(baseAsignable * (65 / 45));
    maxNoLectivasStr = conversionData
      ? conversionData.noLectivasCronologicas
      : `${Math.floor(baseAsignable * 0.35)}:00`;
    maxNoLectivasDecimal = parseCronoToDecimal(maxNoLectivasStr);

    const currentConversionData = tablaConversion.find(
      (t: any) => t.lectivasPedagogicas === Math.round(horasLectivasAsignadas)
    );
    recreoDecimal = currentConversionData
      ? parseCronoToDecimal(currentConversionData.recreoCronologicas)
      : 0;

    pctLectivas = Math.min(100, (horasLectivasAsignadas / maxLectivasPedagogicas) * 100) || 0;
    pctNoLectivas = Math.min(100, (horasNoLectivasAsignadas / maxNoLectivasDecimal) * 100) || 0;
  }

  const obtenerEstadoEfectivoDocente = (d: any): EstadoSituacionCarga => {
    const tieneCarga = todasCargas.some(c => c.docenteId === d.id);
    if (tieneCarga) return 'CARGA_OK';
    const rel =
      d.establecimientos?.find((r: any) => r.establecimientoId === establecimientoId) ||
      d.establecimientos?.[0];
    const est = (d.estadoSituacionCarga || rel?.estadoSituacionCarga || 'CARGA_OK') as EstadoSituacionCarga;
    return ESTADOS_SITUACION_CARGA[est] ? est : 'CARGA_OK';
  };

  const handleCambiarEstadoSituacion = async (docId: number, nuevoEstado: EstadoSituacionCarga) => {
    try {
      await updateEstadoSituacionCargaDocente(docId, establecimientoId, nuevoEstado);
      setDocentes(prev =>
        prev.map(d => {
          if (d.id !== docId) return d;
          const nuevosEst = (d.establecimientos || []).map((r: any) =>
            r.establecimientoId === establecimientoId ? { ...r, estadoSituacionCarga: nuevoEstado } : r
          );
          return { ...d, estadoSituacionCarga: nuevoEstado, establecimientos: nuevosEst };
        })
      );
    } catch (err: any) {
      alert(err?.message || 'Error al actualizar el estado de situación de carga.');
    }
  };

  const docentesFiltrados = docentes.filter(d => {
    const tieneCarga = todasCargas.some(c => c.docenteId === d.id);
    const estEfectivo = obtenerEstadoEfectivoDocente(d);
    if (filtroSituacion === 'TODOS') return true;
    if (filtroSituacion === 'CARGA_OK') return tieneCarga;
    if (filtroSituacion === 'SIN_CARGA_TODOS') return !tieneCarga;
    return !tieneCarga && estEfectivo === filtroSituacion;
  });

  const handleImprimirDocenteIndividual = (doc: any) => {
    const rel =
      doc.establecimientos?.find((r: any) => r.establecimientoId === establecimientoId) ||
      doc.establecimientos?.[0];
    abrirVentanaImpresionCertificados(
      [
        {
          docente: doc,
          cargasDocente: todasCargas.filter(c => c.docenteId === doc.id),
          observacionCarga: rel?.observacionCarga || '',
          estadoSituacionCarga: obtenerEstadoEfectivoDocente(doc),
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
      `Certificado - ${doc.apellidos}`
    );
  };

  const handleImprimirMasivoRbd = () => {
    abrirVentanaImpresionCertificados(
      docentesFiltrados.map(doc => {
        const rel =
          doc.establecimientos?.find((r: any) => r.establecimientoId === establecimientoId) ||
          doc.establecimientos?.[0];
        return {
          docente: doc,
          cargasDocente: todasCargas.filter(c => c.docenteId === doc.id),
          observacionCarga: rel?.observacionCarga || '',
          estadoSituacionCarga: obtenerEstadoEfectivoDocente(doc),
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
      `Formularios Carga Horaria - ${estConfig?.esedDescripcion || 'Establecimiento'}`
    );
  };

  return (
    <div className="flex flex-col gap-6 h-full">
      <div className="flex justify-between items-center flex-wrap gap-2">
        <h1 className="text-2xl font-semibold text-[#016098]">Registro de Docentes</h1>
        <div className="flex gap-2 flex-wrap">
          <button
            onClick={handleImprimirMasivoRbd}
            disabled={docentesFiltrados.length === 0}
            className="bg-[#016098] hover:bg-blue-800 text-white px-4 py-2 rounded-lg text-sm font-medium transition-colors flex items-center gap-2 disabled:opacity-50"
            title="Genera un único PDF con todos los docentes mostrados actualmente en la tabla"
          >
            📚 Imprimir Todos los PDF ({docentesFiltrados.length})
          </button>
          <button
            onClick={exportToExcel}
            className="bg-green-600 hover:bg-green-700 text-white px-4 py-2 rounded-lg text-sm font-medium transition-colors flex items-center gap-2"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth="2"
                d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
              ></path>
            </svg>
            Exportar Excel
          </button>

          {userRol === 'ADMIN' && (
            <>
              <button
                onClick={() => setShowComodinModal(true)}
                className="bg-amber-500 hover:bg-amber-600 text-white px-4 py-2 rounded-lg text-sm font-medium transition-colors"
              >
                + Crear Vacante ({calcularProximoNN()})
              </button>

              <button
                onClick={() => setShowAddModal(true)}
                className="bg-[#39BABD] hover:bg-[#2b9799] text-white px-4 py-2 rounded-lg text-sm font-medium transition-colors"
              >
                + Agregar Docente
              </button>
            </>
          )}
        </div>
      </div>

      <div className="flex-1 bg-white rounded-xl shadow-sm border border-[#e2e8f0] overflow-hidden flex flex-col">
        <div className="p-4 border-b border-[#e2e8f0] bg-[#f8fafc] flex flex-col md:flex-row md:items-center md:justify-between gap-3">
          <p className="text-[#64748b] text-sm">
            Administración de docentes y sus horas. Vista detallada según base de datos corporativa.
          </p>
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-xs font-bold text-gray-600 uppercase">Filtrar por Estado Carga:</span>
            <select
              value={filtroSituacion}
              onChange={e => setFiltroSituacion(e.target.value)}
              className="border border-gray-300 rounded-lg px-3 py-1.5 text-xs font-semibold text-gray-800 bg-white focus:outline-none focus:border-[#016098]"
            >
              <option value="TODOS">📋 Todos ({docentes.length})</option>
              <option value="CARGA_OK">
                🟢 CARGA OK ({docentes.filter(d => todasCargas.some(c => c.docenteId === d.id)).length})
              </option>
              <option value="SIN_CARGA_TODOS">
                ⚪ Todos Sin Carga ({docentes.filter(d => !todasCargas.some(c => c.docenteId === d.id)).length})
              </option>
              <option value="NO_REQUIERE_VACANTE">
                🚫 NO SE REQUIERE CUBRIR VACANTE (
                {
                  docentes.filter(
                    d =>
                      !todasCargas.some(c => c.docenteId === d.id) &&
                      obtenerEstadoEfectivoDocente(d) === 'NO_REQUIERE_VACANTE'
                  ).length
                }
                )
              </option>
              <option value="SIN_RENOVACION">
                📕 SIN RENOVACIÓN (
                {
                  docentes.filter(
                    d =>
                      !todasCargas.some(c => c.docenteId === d.id) &&
                      obtenerEstadoEfectivoDocente(d) === 'SIN_RENOVACION'
                  ).length
                }
                )
              </option>
              <option value="SITUACION_ESPECIAL">
                🏥 SITUACIÓN ESPECIAL (
                {
                  docentes.filter(
                    d =>
                      !todasCargas.some(c => c.docenteId === d.id) &&
                      obtenerEstadoEfectivoDocente(d) === 'SITUACION_ESPECIAL'
                  ).length
                }
                )
              </option>
            </select>
          </div>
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
                <th className="px-4 py-3 text-center">Hrs Titular</th>
                <th className="px-4 py-3 text-center">Hrs Contrato</th>
                <th className="px-4 py-3 text-center">Total Jornada</th>
                <th className="px-4 py-3 text-center">Estado Carga</th>
                <th className="px-4 py-3 text-center">Resolución / Firma</th>
                <th className="px-4 py-3 text-center">Acciones</th>
              </tr>
            </thead>
            <tbody>
              {docentesFiltrados.map(docente => {
                const tieneCarga = todasCargas.some(c => c.docenteId === docente.id);
                const estadoSituacion = obtenerEstadoEfectivoDocente(docente);
                const esComodin =
                  docente.rut?.startsWith('NN-') || /^NN\d+$/i.test(docente.apellidoPaterno || '');
                const relEst =
                  docente.establecimientos?.find((r: any) => r.establecimientoId === establecimientoId) ||
                  docente.establecimientos?.[0];
                const estadoAcep = relEst?.estadoAceptacion || 'PENDIENTE';
                const tieneDocFirmado = !!relEst?.nombreArchivoFirmado;
                return (
                  <tr
                    key={docente.id}
                    className={`border-b border-[#e2e8f0] transition-colors whitespace-nowrap ${
                      todasCargas.some(c => c.docenteId === docente.id)
                        ? 'bg-emerald-50 hover:bg-emerald-100'
                        : esComodin
                        ? 'bg-amber-50/40 hover:bg-amber-50'
                        : 'bg-white hover:bg-[#f8fafc]'
                    }`}
                  >
                    <td className="px-4 py-3 font-mono text-xs text-[#64748b]">{docente.rut}</td>
                    <td className="px-4 py-3 font-medium text-[#1e293b]">{docente.nombres}</td>
                    <td className="px-4 py-3 text-[#1e293b] font-semibold">{docente.apellidoPaterno}</td>
                    <td className="px-4 py-3 text-[#1e293b]">{docente.apellidoMaterno}</td>
                    <td className="px-4 py-3 text-center text-xs">
                      <span
                        className={`px-2 py-1 rounded border ${
                          esComodin
                            ? 'bg-amber-100 text-amber-800 border-amber-300 font-bold'
                            : 'bg-gray-100 text-gray-700 border-gray-200'
                        }`}
                      >
                        {docente.contrato || 'N/A'}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-center font-semibold text-[#016098]">
                      {editingId === docente.id ? (
                        <input
                          type="number"
                          min="1"
                          max="44"
                          value={editHoras}
                          onChange={e => setEditHoras(Number(e.target.value))}
                          className="w-16 px-1 py-1 border rounded text-center focus:outline-none focus:border-blue-500 font-normal"
                          autoFocus
                        />
                      ) : (
                        docente.horasTitular
                      )}
                    </td>
                    <td className="px-4 py-3 text-center text-gray-600">{docente.horasContrato || '-'}</td>
                    <td className="px-4 py-3 text-center font-bold text-[#39BABD]">
                      {docente.totalJornada || '-'}
                    </td>
                    <td className="px-4 py-3 text-center">
                      {tieneCarga ? (
                        <span className="px-2.5 py-1 rounded text-xs font-bold border bg-emerald-100 text-emerald-800 border-emerald-300">
                          🟢 CARGA OK
                        </span>
                      ) : (
                        <select
                          value={estadoSituacion}
                          disabled={esModoSoloLectura}
                          onChange={e =>
                            handleCambiarEstadoSituacion(docente.id, e.target.value as EstadoSituacionCarga)
                          }
                          className={`px-2 py-1 rounded text-xs font-bold border focus:outline-none cursor-pointer ${
                            ESTADOS_SITUACION_CARGA[estadoSituacion]?.badgeClass ||
                            'bg-gray-100 text-gray-700 border-gray-300'
                          }`}
                        >
                          <option value="CARGA_OK">⏳ SIN CARGA (PENDIENTE)</option>
                          <option value="NO_REQUIERE_VACANTE">🚫 NO SE REQUIERE CUBRIR VACANTE</option>
                          <option value="SIN_RENOVACION">📕 SIN RENOVACIÓN</option>
                          <option value="SITUACION_ESPECIAL">🏥 SITUACIÓN ESPECIAL</option>
                        </select>
                      )}
                    </td>
                    <td className="px-4 py-3 text-center">
                      <div className="flex items-center justify-center gap-1.5">
                        <button
                          onClick={() => handleImprimirDocenteIndividual(docente)}
                          title="Imprimir / Generar PDF de Carga Horaria o Glosa de Situación"
                          className="text-xs font-semibold px-2 py-1 rounded bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-300 transition-colors"
                        >
                          🖨️ PDF
                        </button>

                        <button
                          onClick={() => handleVerCarga(docente)}
                          title="Haz clic para registrar si el docente Aceptó o Rechazó y adjuntar su formulario firmado"
                          className={`px-2 py-1 rounded text-xs font-bold border transition-colors ${
                            estadoAcep === 'ACEPTADO'
                              ? 'bg-green-100 text-green-800 border-green-300 hover:bg-green-200'
                              : estadoAcep === 'RECHAZADO'
                              ? 'bg-red-100 text-red-800 border-red-300 hover:bg-red-200'
                              : 'bg-gray-100 text-gray-600 border-gray-200 hover:bg-gray-200'
                          }`}
                        >
                          {estadoAcep === 'ACEPTADO'
                            ? '✅ Aceptó'
                            : estadoAcep === 'RECHAZADO'
                            ? '❌ Rechazó'
                            : '⏳ Pendiente'}
                        </button>
                        {tieneDocFirmado && (
                          <button
                            onClick={() => handleVerDocumentoFirmado(docente.id)}
                            title={`Ver documento firmado (${relEst?.nombreArchivoFirmado})`}
                            className="px-2 py-1 rounded text-xs font-semibold bg-blue-50 text-[#016098] border border-blue-200 hover:bg-blue-100 transition-colors"
                          >
                            📄 Ver Doc.
                          </button>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-center w-48">
                      <div className="flex justify-center items-center gap-2">
                        {editingId === docente.id ? (
                          <>
                            <button
                              onClick={() => handleSave(docente.id)}
                              className="text-green-600 hover:text-green-800 text-xs font-bold"
                            >
                              Guardar
                            </button>
                            <button
                              onClick={() => setEditingId(null)}
                              className="text-gray-500 hover:text-gray-700 text-xs"
                            >
                              Cancelar
                            </button>
                          </>
                        ) : (
                          !esModoSoloLectura && (
                            <button
                              onClick={() => handleEdit(docente)}
                              className="text-blue-600 hover:text-blue-800 text-xs font-medium bg-blue-50 px-2 py-1 rounded"
                            >
                              Editar Horas
                            </button>
                          )
                        )}

                        <button
                          onClick={() => handleImprimirDocenteIndividual(docente)}
                          title="Imprimir / Generar PDF de Carga Horaria o Glosa de Situación"
                          className="text-xs font-semibold px-2 py-1 rounded bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-300 transition-colors"
                        >
                          🖨️ PDF
                        </button>

                        <button
                          onClick={() => handleVerCarga(docente)}
                          className={`text-xs font-medium px-2 py-1 rounded transition-colors ${
                            todasCargas.some(c => c.docenteId === docente.id)
                              ? 'text-emerald-700 bg-emerald-200 hover:bg-emerald-300 shadow-sm border border-emerald-400 font-bold'
                              : 'text-gray-500 bg-gray-50 hover:bg-gray-100 border border-gray-200'
                          }`}
                        >
                          {todasCargas.some(c => c.docenteId === docente.id)
                            ? 'Ver Carga (Activa)'
                            : 'Ver Carga (Vacía)'}
                        </button>

                        {userRol === 'ADMIN' && esComodin && (
                          <button
                            onClick={() => abrirModalReemplazar(docente)}
                            className="text-amber-700 hover:text-amber-900 text-xs font-semibold bg-amber-100 hover:bg-amber-200 border border-amber-300 px-2 py-1 rounded"
                            title="Reemplazar este comodín por el docente definitivo conservando su carga"
                          >
                            Asignar Titular Real
                          </button>
                        )}

                        {userRol === 'ADMIN' && !esComodin && (
                          <button
                            onClick={() => abrirModalPasarVacante(docente)}
                            className="text-purple-700 hover:text-purple-900 text-xs font-semibold bg-purple-50 hover:bg-purple-100 border border-purple-200 px-2 py-1 rounded"
                            title="Convertir este docente y toda su carga actual en una Vacante (NN) para el próximo año"
                          >
                            Pasar a Vacante
                          </button>
                        )}

                        {userRol === 'ADMIN' && (
                          <button
                            onClick={() => handleDeleteDocente(docente.id)}
                            className="text-red-600 hover:text-red-800 text-xs font-medium bg-red-50 px-2 py-1 rounded"
                          >
                            Eliminar
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
              {docentes.length === 0 && (
                <tr>
                  <td colSpan={15} className="px-6 py-8 text-center text-[#94a3b8]">
                    No hay docentes.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal Pasar Docente Actual a Vacante (NN) */}
      {showPasarVacanteModal && docenteAPasarVacante && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black bg-opacity-50 backdrop-blur-sm">
          <div className="bg-white rounded-xl shadow-2xl p-6 w-[440px]">
            <h2 className="text-xl font-bold text-[#016098] mb-1">
              Convertir en Vacante ({calcularProximoNN()})
            </h2>
            <p className="text-xs text-gray-600 mb-4">
              Se creará la vacante <strong>{calcularProximoNN()} VACANTE</strong> con las mismas horas (
              <strong>
                {docenteAPasarVacante.totalDefinitivo ||
                  docenteAPasarVacante.totalJornada ||
                  docenteAPasarVacante.horasTitular ||
                  44}{' '}
                hrs
              </strong>
              ) y se le traspasará automáticamente toda la carga actual de{' '}
              <strong>
                {docenteAPasarVacante.nombres} {docenteAPasarVacante.apellidoPaterno}
              </strong>
              .
            </p>
            <form onSubmit={handlePasarAVacante} className="flex flex-col gap-3">
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">
                  Glosa / Referencia para la Vacante
                </label>
                <input
                  type="text"
                  value={pasarVacanteForm.glosa}
                  onChange={e =>
                    setPasarVacanteForm({ ...pasarVacanteForm, glosa: e.target.value })
                  }
                  className="w-full border p-2 rounded text-sm"
                  placeholder="Ej: EX PEREZ, MATEMÁTICA, etc."
                />
                <span className="text-[11px] text-gray-400">
                  Quedará como: {calcularProximoNN()} VACANTE,{' '}
                  {pasarVacanteForm.glosa.trim()
                    ? pasarVacanteForm.glosa.trim().toUpperCase()
                    : 'POR ASIGNAR'}
                </span>
              </div>

              <label className="flex items-start gap-2 bg-amber-50 border border-amber-200 p-3 rounded-lg cursor-pointer mt-1">
                <input
                  type="checkbox"
                  checked={pasarVacanteForm.desvincularSaliente}
                  onChange={e =>
                    setPasarVacanteForm({
                      ...pasarVacanteForm,
                      desvincularSaliente: e.target.checked
                    })
                  }
                  className="mt-0.5 rounded border-gray-300 text-[#016098]"
                />
                <span className="text-xs text-amber-900">
                  <strong>Retirar al docente saliente de este establecimiento</strong> (recomendado para que no se dupliquen sus horas de contrato en la dotación del colegio).
                </span>
              </label>

              <div className="flex justify-end gap-2 mt-4">
                <button
                  type="button"
                  onClick={() => {
                    setShowPasarVacanteModal(false);
                    setDocenteAPasarVacante(null);
                  }}
                  className="px-4 py-2 bg-gray-100 text-gray-700 rounded-lg text-sm font-medium"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-purple-600 hover:bg-purple-700 text-white rounded-lg text-sm font-medium"
                >
                  Convertir en {calcularProximoNN()}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Crear Docente Comodín (NN) */}
      {showComodinModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black bg-opacity-50 backdrop-blur-sm">
          <div className="bg-white rounded-xl shadow-2xl p-6 w-[420px]">
            <h2 className="text-xl font-bold text-[#016098] mb-1">
              Crear Docente Vacante ({calcularProximoNN()})
            </h2>
            <p className="text-xs text-gray-500 mb-4">
              El sistema asignará automáticamente un código único para este establecimiento y el apellido{' '}
              <strong>{calcularProximoNN()} VACANTE</strong>.
            </p>
            <form onSubmit={handleCrearComodin} className="flex flex-col gap-3">
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">
                  Glosa / Asignatura / Cargo (Opcional)
                </label>
                <input
                  type="text"
                  value={comodinForm.glosa}
                  onChange={e => setComodinForm({ ...comodinForm, glosa: e.target.value })}
                  className="w-full border p-2 rounded text-sm"
                  placeholder="Ej: MATEMÁTICA, INGLÉS, PIE (o dejar en blanco)"
                />
                <span className="text-[11px] text-gray-400">
                  Se verá como: {calcularProximoNN()} VACANTE,{' '}
                  {comodinForm.glosa.trim() ? comodinForm.glosa.trim().toUpperCase() : 'POR ASIGNAR'}
                </span>
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">
                  Horas de la Vacante (Jornada)
                </label>
                <input
                  required
                  type="number"
                  min="1"
                  max="44"
                  value={comodinForm.horasTitular}
                  onChange={e =>
                    setComodinForm({ ...comodinForm, horasTitular: Number(e.target.value) })
                  }
                  className="w-full border p-2 rounded text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">
                  Tipo Contrato
                </label>
                <select
                  value={comodinForm.contrato}
                  onChange={e => setComodinForm({ ...comodinForm, contrato: e.target.value })}
                  className="w-full border p-2 rounded text-sm"
                >
                  <option value="VACANTE">VACANTE</option>
                  <option value="CONTRATA">CONTRATA</option>
                  <option value="REEMPLAZO">REEMPLAZO</option>
                  <option value="SEP">SEP</option>
                  <option value="PIE">PIE</option>
                </select>
              </div>
              <div className="flex justify-end gap-2 mt-4">
                <button
                  type="button"
                  onClick={() => setShowComodinModal(false)}
                  className="px-4 py-2 bg-gray-100 text-gray-700 rounded-lg text-sm font-medium"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-amber-500 hover:bg-amber-600 text-white rounded-lg text-sm font-medium"
                >
                  Crear {calcularProximoNN()}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Reemplazar Vacante NN por Docente Real */}
      {showReemplazarModal && comodinAReemplazar && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black bg-opacity-50 backdrop-blur-sm">
          <div className="bg-white rounded-xl shadow-2xl p-6 w-[420px]">
            <h2 className="text-xl font-bold text-[#016098] mb-1">
              Asignar Docente Real a {comodinAReemplazar.apellidoPaterno}
            </h2>
            <p className="text-xs text-gray-500 mb-4">
              Toda la carga horaria de <strong>{comodinAReemplazar.apellidoPaterno}</strong> pasará automáticamente a este docente (incluso si ya trabaja en otro establecimiento CMDS).
            </p>
            <form onSubmit={handleReemplazarComodin} className="flex flex-col gap-3">
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">RUT Definitivo</label>
                <input
                  required
                  type="text"
                  value={reemplazarForm.rut}
                  onChange={e => setReemplazarForm({ ...reemplazarForm, rut: e.target.value })}
                  className="w-full border p-2 rounded text-sm"
                  placeholder="12345678-9"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">Nombres</label>
                <input
                  required
                  type="text"
                  value={reemplazarForm.nombres}
                  onChange={e => setReemplazarForm({ ...reemplazarForm, nombres: e.target.value })}
                  className="w-full border p-2 rounded text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">
                  Apellido Paterno
                </label>
                <input
                  required
                  type="text"
                  value={reemplazarForm.apellidoPaterno}
                  onChange={e =>
                    setReemplazarForm({ ...reemplazarForm, apellidoPaterno: e.target.value })
                  }
                  className="w-full border p-2 rounded text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">
                  Apellido Materno
                </label>
                <input
                  type="text"
                  value={reemplazarForm.apellidoMaterno}
                  onChange={e =>
                    setReemplazarForm({ ...reemplazarForm, apellidoMaterno: e.target.value })
                  }
                  className="w-full border p-2 rounded text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">
                  Tipo Contrato
                </label>
                <select
                  value={reemplazarForm.contrato}
                  onChange={e => setReemplazarForm({ ...reemplazarForm, contrato: e.target.value })}
                  className="w-full border p-2 rounded text-sm"
                >
                  <option value="TITULAR">TITULAR</option>
                  <option value="CONTRATA">CONTRATA</option>
                  <option value="INDEFINIDO">INDEFINIDO</option>
                  <option value="PLAZO FIJO">PLAZO FIJO</option>
                  <option value="REEMPLAZO">REEMPLAZO</option>
                  <option value="SEP">SEP</option>
                  <option value="PIE">PIE</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">
                  Horas Contrato / Titular
                </label>
                <input
                  required
                  type="number"
                  min="1"
                  max="44"
                  value={reemplazarForm.horasTitular}
                  onChange={e =>
                    setReemplazarForm({
                      ...reemplazarForm,
                      horasTitular: Number(e.target.value)
                    })
                  }
                  className="w-full border p-2 rounded text-sm"
                />
              </div>
              <div className="flex justify-end gap-2 mt-4">
                <button
                  type="button"
                  onClick={() => {
                    setShowReemplazarModal(false);
                    setComodinAReemplazar(null);
                  }}
                  className="px-4 py-2 bg-gray-100 text-gray-700 rounded-lg text-sm font-medium"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-[#016098] text-white rounded-lg text-sm font-medium"
                >
                  Guardar y Traspasar Carga
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black bg-opacity-50 backdrop-blur-sm">
          <div className="bg-white rounded-xl shadow-2xl p-6 w-[400px]">
            <h2 className="text-xl font-bold text-[#016098] mb-4">Agregar Docente</h2>
            <form onSubmit={handleAddDocente} className="flex flex-col gap-3">
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">RUT</label>
                <input
                  required
                  type="text"
                  value={addForm.rut}
                  onChange={e => setAddForm({ ...addForm, rut: e.target.value })}
                  className="w-full border p-2 rounded text-sm"
                  placeholder="12345678-9"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">Nombres</label>
                <input
                  required
                  type="text"
                  value={addForm.nombres}
                  onChange={e => setAddForm({ ...addForm, nombres: e.target.value })}
                  className="w-full border p-2 rounded text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">
                  Apellido Paterno
                </label>
                <input
                  required
                  type="text"
                  value={addForm.apellidoPaterno}
                  onChange={e => setAddForm({ ...addForm, apellidoPaterno: e.target.value })}
                  className="w-full border p-2 rounded text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">
                  Apellido Materno
                </label>
                <input
                  type="text"
                  value={addForm.apellidoMaterno}
                  onChange={e => setAddForm({ ...addForm, apellidoMaterno: e.target.value })}
                  className="w-full border p-2 rounded text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">
                  Tipo Contrato
                </label>
                <select
                  value={addForm.contrato}
                  onChange={e => setAddForm({ ...addForm, contrato: e.target.value })}
                  className="w-full border p-2 rounded text-sm"
                >
                  <option value="TITULAR">TITULAR</option>
                  <option value="CONTRATA">CONTRATA</option>
                  <option value="REEMPLAZO">REEMPLAZO</option>
                  <option value="SEP">SEP</option>
                  <option value="PIE">PIE</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">
                  Horas Titular
                </label>
                <input
                  required
                  type="number"
                  min="1"
                  max="44"
                  value={addForm.horasTitular}
                  onChange={e => setAddForm({ ...addForm, horasTitular: Number(e.target.value) })}
                  className="w-full border p-2 rounded text-sm"
                />
              </div>
              <div className="flex justify-end gap-2 mt-4">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-4 py-2 bg-gray-100 text-gray-700 rounded-lg text-sm font-medium"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-[#016098] text-white rounded-lg text-sm font-medium"
                >
                  Guardar
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showCargaModal && docenteSeleccionado && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black bg-opacity-50 backdrop-blur-sm">
          <div className="bg-white rounded-xl shadow-2xl p-6 w-[800px] max-h-[90vh] flex flex-col">
            <div className="flex justify-between items-start mb-4 border-b pb-3">
              <div>
                <h2 className="text-xl font-bold text-[#016098]">Resumen de Carga Horaria</h2>
                <p className="text-sm text-gray-600">
                  {docenteSeleccionado.nombres} {docenteSeleccionado.apellidos}
                </p>
              </div>
              <button
                onClick={() => setShowCargaModal(false)}
                className="text-gray-400 hover:text-gray-600 font-bold text-xl"
              >
                &times;
              </button>
            </div>

            <div className="overflow-y-auto flex-1 flex flex-col gap-4 p-1">
              <div className="flex flex-col md:flex-row gap-6 p-4 border rounded-xl bg-white shadow-sm">
                <div className="flex-1 flex flex-col justify-center gap-3">
                  <div>
                    <div className="flex justify-between text-xs mb-1">
                      <span className="font-medium text-[#39BABD]">
                        Aula + JEC (Mx: {maxLectivasPedagogicas} ped)
                      </span>
                      <span
                        className={`font-bold ${
                          horasLectivasAsignadas > maxLectivasPedagogicas
                            ? 'text-red-500'
                            : 'text-[#64748b]'
                        }`}
                      >
                        {Math.round(horasLectivasAsignadas)} / {Math.round(maxLectivasPedagogicas)}
                      </span>
                    </div>
                    <div className="w-full bg-gray-100 rounded-full h-1.5 overflow-hidden">
                      <div
                        className={`h-1.5 rounded-full transition-all duration-500 ${
                          horasLectivasAsignadas > maxLectivasPedagogicas
                            ? 'bg-red-500'
                            : 'bg-[#39BABD]'
                        }`}
                        style={{ width: `${Math.min(100, pctLectivas)}%` }}
                      ></div>
                    </div>
                  </div>

                  <div>
                    <div className="flex justify-between text-xs mb-1">
                      <span className="font-medium text-[#F59E0B]">
                        No Lectivas (Max Crono: {maxNoLectivasStr})
                      </span>
                      <span
                        className={`font-bold ${
                          horasNoLectivasAsignadas > maxNoLectivasDecimal
                            ? 'text-red-500'
                            : 'text-[#64748b]'
                        }`}
                      >
                        {horasNoLectivasAsignadas} / {maxNoLectivasDecimal.toFixed(1)} hrs
                      </span>
                    </div>
                    <div className="w-full bg-gray-100 rounded-full h-1.5 overflow-hidden">
                      <div
                        className={`h-1.5 rounded-full transition-all duration-500 ${
                          horasNoLectivasAsignadas > maxNoLectivasDecimal
                            ? 'bg-red-500'
                            : 'bg-[#F59E0B]'
                        }`}
                        style={{ width: `${Math.min(100, pctNoLectivas)}%` }}
                      ></div>
                    </div>
                  </div>
                </div>

                <div className="w-full md:w-auto xl:w-[45%] shrink-0 md:border-l md:pl-6 border-gray-200 flex flex-col justify-center">
                  <div className="flex flex-col sm:flex-row xl:items-center gap-4">
                    <div className="shrink-0">
                      <span className="text-[10px] text-gray-500 uppercase font-bold tracking-wider mb-1 block">
                        Total Asignado (Aprox)
                      </span>
                      <div className="flex items-baseline gap-2">
                        <span
                          className={`text-2xl font-bold ${
                            (horasLectivasAsignadas * 45) / 60 +
                              recreoDecimal +
                              horasNoLectivasAsignadas +
                              horasExtraAsignadas +
                              colacion >
                            totalHorasContrato
                              ? 'text-red-500'
                              : 'text-green-600'
                          }`}
                        >
                          {Math.ceil(
                            (horasLectivasAsignadas * 45) / 60 +
                              recreoDecimal +
                              horasNoLectivasAsignadas +
                              horasExtraAsignadas +
                              colacion
                          )}{' '}
                          H
                        </span>
                        <span className="text-xs font-medium text-gray-400">
                          / {totalHorasContrato} hrs
                        </span>
                      </div>
                    </div>

                    <div className="bg-[#f8fafc] border border-gray-200 rounded text-[9px] text-gray-600 flex-1 w-full flex flex-col">
                      <div className="flex justify-between border-b border-gray-100 p-1.5 px-2">
                        <span>HA:</span>{' '}
                        <span className="font-semibold text-gray-800">
                          {formatCronoDecimal((horasLectivasAsignadas * 45) / 60)}
                        </span>
                      </div>
                      <div className="flex justify-between border-b border-gray-100 p-1.5 px-2">
                        <span>Recreo:</span>{' '}
                        <span className="font-semibold text-gray-800">
                          {formatCronoDecimal(recreoDecimal)}
                        </span>
                      </div>
                      {horasNoLectivasAsignadas > 0 && (
                        <div className="flex justify-between border-b border-gray-100 p-1.5 px-2">
                          <span>HNL:</span>{' '}
                          <span className="font-semibold text-gray-800">
                            {formatCronoDecimal(horasNoLectivasAsignadas)}
                          </span>
                        </div>
                      )}
                      {horasExtraAsignadas > 0 && (
                        <div className="flex justify-between border-b border-gray-100 p-1.5 px-2">
                          <span>HE:</span>{' '}
                          <span className="font-semibold text-gray-800">
                            {formatCronoDecimal(horasExtraAsignadas)}
                          </span>
                        </div>
                      )}
                      {colacion > 0 && (
                        <div className="flex justify-between border-b border-gray-100 p-1.5 px-2">
                          <span>Colación:</span>{' '}
                          <span className="font-semibold text-gray-800">
                            {formatCronoDecimal(colacion)}
                          </span>
                        </div>
                      )}
                      <div className="flex justify-between p-1.5 px-2 bg-gray-50 text-[#016098] font-bold rounded-b">
                        <span>TOTAL EXACTO:</span>
                        <span>
                          {formatCronoDecimal(
                            (horasLectivasAsignadas * 45) / 60 +
                              recreoDecimal +
                              horasNoLectivasAsignadas +
                              horasExtraAsignadas +
                              colacion
                          )}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {docenteCargaObs && (
                <div className="bg-amber-50 border border-amber-200 rounded p-3">
                  <span className="text-xs font-bold text-amber-800 uppercase block mb-1">
                    Observaciones / Nombramientos:
                  </span>
                  <p className="text-sm text-amber-900 whitespace-pre-wrap">{docenteCargaObs}</p>
                </div>
              )}

              {/* Resolución del Docente y Documento Firmado */}
              <div className="border border-blue-200 rounded-xl bg-blue-50/40 p-4 flex flex-col gap-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-blue-100 pb-2">
                  <div>
                    <h3 className="text-sm font-bold text-[#016098]">
                      Resolución del Docente (Formulario de Conocimiento y Aceptación)
                    </h3>
                    <p className="text-xs text-gray-600">
                      Declare si el docente aceptó o rechazó su propuesta y adjunte el formulario firmado.
                    </p>
                  </div>
                  {nombreArchivoExistente && (
                    <button
                      type="button"
                      onClick={() => handleVerDocumentoFirmado(docenteSeleccionado.id)}
                      className="shrink-0 bg-white border border-blue-300 text-[#016098] hover:bg-blue-50 px-3 py-1.5 rounded-lg text-xs font-bold shadow-sm transition-colors"
                    >
                      📄 Ver Documento Firmado ({nombreArchivoExistente})
                    </button>
                  )}
                </div>

                <div className="flex flex-col md:flex-row gap-4 items-start md:items-center justify-between">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-semibold text-gray-700 mr-1">Decisión del Docente:</span>
                    <button
                      type="button"
                      disabled={esModoSoloLectura}
                      onClick={() => setEstadoAceptacionUI('ACEPTADO')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-all ${
                        estadoAceptacionUI === 'ACEPTADO'
                          ? 'bg-green-600 text-white border-green-700 shadow-sm ring-2 ring-green-200'
                          : 'bg-white text-gray-700 border-gray-300 hover:bg-green-50'
                      }`}
                    >
                      ✅ Aceptó Propuesta
                    </button>
                    <button
                      type="button"
                      disabled={esModoSoloLectura}
                      onClick={() => setEstadoAceptacionUI('RECHAZADO')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-all ${
                        estadoAceptacionUI === 'RECHAZADO'
                          ? 'bg-red-600 text-white border-red-700 shadow-sm ring-2 ring-red-200'
                          : 'bg-white text-gray-700 border-gray-300 hover:bg-red-50'
                      }`}
                    >
                      ❌ Rechazó Propuesta
                    </button>
                    {estadoAceptacionUI !== 'PENDIENTE' && !esModoSoloLectura && (
                      <button
                        type="button"
                        onClick={() => {
                          setEstadoAceptacionUI('PENDIENTE');
                          setArchivoFirmadoUI(null);
                        }}
                        className="px-2 py-1 text-[11px] text-gray-500 hover:text-gray-700 underline"
                      >
                        Volver a Pendiente
                      </button>
                    )}
                  </div>

                  {!esModoSoloLectura && (
                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 w-full md:w-auto">
                      <label className="cursor-pointer bg-white border border-gray-300 hover:border-[#016098] text-gray-700 px-3 py-1.5 rounded-lg text-xs font-semibold text-center transition-colors shadow-sm">
                        📎 {archivoFirmadoUI ? 'Cambiar Archivo' : nombreArchivoExistente ? 'Reemplazar Documento' : 'Adjuntar Documento Firmado'}
                        <input
                          type="file"
                          accept=".pdf,image/*"
                          onChange={handleSeleccionarArchivoFirmado}
                          className="hidden"
                        />
                      </label>

                      <button
                        type="button"
                        onClick={handleGuardarResolucion}
                        disabled={
                          guardandoResolucion ||
                          ((estadoAceptacionUI === 'ACEPTADO' || estadoAceptacionUI === 'RECHAZADO') &&
                            !archivoFirmadoUI &&
                            !nombreArchivoExistente)
                        }
                        className="bg-[#016098] hover:bg-[#014976] disabled:bg-gray-300 disabled:text-gray-500 disabled:cursor-not-allowed text-white px-4 py-1.5 rounded-lg text-xs font-bold transition-colors shadow-sm"
                      >
                        {guardandoResolucion ? 'Guardando...' : 'Guardar Resolución'}
                      </button>
                    </div>
                  )}
                </div>

                {archivoFirmadoUI && (
                  <div className="text-xs text-emerald-700 font-semibold bg-emerald-50 border border-emerald-200 px-3 py-1.5 rounded">
                    📎 Archivo listo para subir: <strong>{archivoFirmadoUI.nombreArchivo}</strong> (haz clic en &ldquo;Guardar Resolución&rdquo; para confirmar)
                  </div>
                )}

                {(estadoAceptacionUI === 'ACEPTADO' || estadoAceptacionUI === 'RECHAZADO') &&
                  !archivoFirmadoUI &&
                  !nombreArchivoExistente && (
                    <div className="text-xs text-amber-800 bg-amber-50 border border-amber-200 px-3 py-1.5 rounded font-medium">
                      ⚠️ Para guardar el estado de <strong>{estadoAceptacionUI === 'ACEPTADO' ? 'Aceptación' : 'Rechazo'}</strong> es obligatorio adjuntar primero el formulario firmado por el docente.
                    </div>
                  )}
              </div>

              <div className="border rounded-lg bg-gray-50 p-2">
                <h3 className="text-sm font-bold text-[#1e293b] mb-2 px-1">
                  Detalle de Asignaciones
                </h3>
                {cargaDocente.length === 0 ? (
                  <p className="text-center text-sm text-gray-500 py-8">
                    No tiene carga asignada en este establecimiento.
                  </p>
                ) : (
                  <ul className="flex flex-col gap-2">
                    {cargaDocente.map(c => {
                      let text = '';
                      let horas = c.horas || c.horasAllocadas || 0;
                      if (c.tipoCarga === 'LECTIVA')
                        text =
                          (c.asignatura?.asigDescripcion || 'Asignatura') +
                          (c.especialidad ? ` (${c.especialidad})` : '');
                      if (c.tipoCarga === 'NO_LECTIVA')
                        text = c.actividadNoLectiva?.descripcion || 'No Lectiva';
                      if (c.tipoCarga === 'EXTRACURRICULAR')
                        text = c.actividadExtracurricular?.descripcion || 'Extracurricular';

                      return (
                        <li
                          key={c.id}
                          className="bg-white p-3 border rounded shadow-sm flex justify-between items-center"
                        >
                          <div>
                            {c.tipoCarga === 'LECTIVA' && (
                              <span className="text-sm font-medium text-[#1e293b]">
                                📚 {text} - {c.grado?.grteDescrip || ''} {c.letraCurso || ''}{' '}
                                {c.esDesdoble ? `[${c.grupoDesdoble || 'Grupo'}]` : ''}
                              </span>
                            )}
                            {c.tipoCarga === 'NO_LECTIVA' && (
                              <span className="text-sm font-medium text-amber-700">📝 {text}</span>
                            )}
                            {c.tipoCarga === 'EXTRACURRICULAR' && (
                              <span className="text-sm font-medium text-emerald-700">⭐ {text}</span>
                            )}
                            <p className="text-xs text-gray-500 mt-1 uppercase">
                              Origen: {c.financiamientoOrigen || 'Normal'}
                            </p>
                          </div>
                          <span className="bg-gray-100 px-2 py-1 rounded font-bold text-[#016098] text-xs">
                            {horas} Hrs
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}