import { lookupTablaConversionExacta } from './conversion6535';

export type EstadoSituacionCarga = 'CON_CARGA' | 'SIN_CARGA' | 'CARGA_OK';

export const ESTADOS_SITUACION_CARGA: Record<
  string,
  {
    codigo: 'CON_CARGA' | 'SIN_CARGA';
    numero: 1 | 2;
    label: string;
    glosaPdf: string | null;
    badgeClass: string;
  }
> = {
  CON_CARGA: {
    codigo: 'CON_CARGA',
    numero: 1,
    label: '1 - CON CARGA HORARIA',
    glosaPdf: null,
    badgeClass: 'bg-emerald-100 text-emerald-800 border-emerald-300',
  },
  CARGA_OK: {
    codigo: 'CON_CARGA',
    numero: 1,
    label: '1 - CON CARGA HORARIA',
    glosaPdf: null,
    badgeClass: 'bg-emerald-100 text-emerald-800 border-emerald-300',
  },
  SIN_CARGA: {
    codigo: 'SIN_CARGA',
    numero: 2,
    label: '2 - SIN CARGA HORARIA',
    glosaPdf: 'NO RENOVACIÓN DE CONTRATO AÑO 2027',
    badgeClass: 'bg-rose-100 text-rose-800 border-rose-300',
  },
};

const parseCronoToDecimal = (str: string) => {
  if (!str) return 0;
  const [h, m] = str.split(':').map(Number);
  return h + (m || 0) / 60;
};

const formatTime = (cronoDecimal: number) => {
  if (!cronoDecimal) return '0 H';
  const h = Math.floor(cronoDecimal);
  const m = Math.round((cronoDecimal - h) * 60);
  if (h > 0 && m > 0) return `${h} H ${m} MIN`;
  if (h > 0) return `${h} H`;
  if (m > 0) return `${m} MIN`;
  return '0 H';
};

export interface CertificadoDocenteInput {
  docente: any;
  cargasDocente: any[];
  observacionCarga?: string | null;
  estadoSituacionCarga?: string | null;
}

export interface ContextoCertificado {
  estName: string;
  directorName: string;
  grados: any[];
  todasAsignaturas: any[];
  actividadesNL: any[];
  actividadesExt: any[];
  tablaConversion: any[];
  modoPie6535?: boolean;
  escenario?: 'ESTANDAR' | 'PIE_NO_6535' | 'PIE_6535';
}

function getGradoNombreHelper(grados: any[], tienCod?: number | null, grteCod?: number | null) {
  if (!tienCod || !grteCod) return 'Global';
  const g = grados.find((x: any) => x.tienCod === tienCod && x.grteCod === grteCod);
  return g ? `${g.grteDescrip || 'Grado'} (${g.tipoEnsenanza?.tienDescripcion || ''})` : 'Global';
}

export function generarHtmlHojaDocente(
  item: CertificadoDocenteInput,
  ctx: ContextoCertificado,
  originUrl: string
): string {
  const doc = item.docente;
  const cargasRaw = (item.cargasDocente || []).filter((c: any) => !c.eliminada);

  const cargasVivas = cargasRaw.map((c: any) => {
    const codAsignatura = c.codAsignatura || c.asignaturaCod || null;
    const horas = c.horas !== undefined ? Number(c.horas) : Number(c.horasAllocadas || 0);
    let nombre = c.nombre || '';
    if (!nombre) {
      if (c.tipoCarga === 'LECTIVA') {
        nombre =
          c.asignatura?.asigDescripcion ||
          ctx.todasAsignaturas.find((a: any) => a.asigCod === codAsignatura)?.asigDescripcion ||
          'Asignatura';
      } else if (c.tipoCarga === 'NO_LECTIVA') {
        const anlName =
          c.actividadNoLectiva?.descripcion ||
          ctx.actividadesNL.find((a: any) => a.id === c.actividadNoLectivaId)?.descripcion ||
          'Actividad No Lectiva';
        nombre = anlName + (c.financiamiento && c.financiamiento !== 'Normal' ? ` (${c.financiamiento})` : '');
      } else if (c.tipoCarga === 'EXTRACURRICULAR') {
        const extName =
          c.actividadExtracurricular?.descripcion ||
          ctx.actividadesExt.find((a: any) => a.id === c.actividadExtracurricularId)?.descripcion ||
          'Actividad Extracurricular';
        nombre = extName + (c.financiamiento && c.financiamiento !== 'Normal' ? ` (${c.financiamiento})` : '');
      }
    }
    return {
      ...c,
      codAsignatura,
      horas,
      nombre,
    };
  });

  const relEst = doc.establecimientos?.[0];
  const rawEstado = String(
    item.estadoSituacionCarga || doc.estadoSituacionCarga || relEst?.estadoSituacionCarga || ''
  );

  const tieneCargaReal = cargasVivas.length > 0;
  // Si el docente no tiene carga asignada o tiene estado SIN_CARGA / 2, es estado 2 (SIN CARGA HORARIA)
  const esSinCarga = !tieneCargaReal || rawEstado === 'SIN_CARGA' || rawEstado === '2';

  const totalHorasContrato =
    relEst?.horasContratoEstablecimiento ??
    (doc.totalDefinitivo || doc.totalJornada || doc.horasTitular || 0);
  const horasTitularMostrar = relEst?.horasContratoEstablecimiento ?? doc.horasTitular ?? 0;

  const lectivas = cargasVivas.filter((c: any) => c.tipoCarga === 'LECTIVA');
  let horasLectivasAsignadas = 0;
  const combinadosCalc: Record<string, number[]> = {};
  lectivas.forEach((c: any) => {
    if (c.esCombinado && c.grupoCombinado) {
      const g = c.grupoCombinado.toUpperCase().trim();
      const asig = c.codAsignatura || 'GEN';
      const key = `${asig}_${g}`;
      if (!combinadosCalc[key]) combinadosCalc[key] = [];
      combinadosCalc[key].push(c.horas);
    } else {
      horasLectivasAsignadas += c.horas;
    }
  });
  for (const key in combinadosCalc) {
    horasLectivasAsignadas += Math.max(...combinadosCalc[key]);
  }

  const escenarioEfectivo = ctx.escenario || (ctx.modoPie6535 ? 'PIE_6535' : 'ESTANDAR');
  const mostrarPieEnLectivas = escenarioEfectivo === 'PIE_NO_6535' || escenarioEfectivo === 'PIE_6535';
  const imputarPie6535 = escenarioEfectivo === 'PIE_6535';
  const esCargaHorasPie = (c: any) => {
    if (!mostrarPieEnLectivas || c.tipoCarga !== 'EXTRACURRICULAR') return false;
    const desc = String(c.actividadExtracurricular?.descripcion || c.nombre || '').toUpperCase();
    return c.actividadExtracurricularId === 9 || desc.startsWith('HORAS PIE');
  };

  const horasNoLectivasAsignadas = cargasVivas
    .filter((c: any) => c.tipoCarga === 'NO_LECTIVA')
    .reduce((sum: number, c: any) => sum + c.horas, 0);
  const horasPieCrono = cargasVivas
    .filter(esCargaHorasPie)
    .reduce((sum: number, c: any) => sum + c.horas, 0);
  const horasExtraAsignadas = cargasVivas
    .filter((c: any) => c.tipoCarga === 'EXTRACURRICULAR')
    .reduce((sum: number, c: any) => sum + c.horas, 0);
  const lectivasCronoConPie = (horasLectivasAsignadas * 45) / 60 + horasPieCrono;

  const colacion = totalHorasContrato >= 30 ? 2 : 1;
  let recreoDecimal = 0;
  if (imputarPie6535) {
    const lectivasPedConPieExacto = horasLectivasAsignadas + (horasPieCrono * 60) / 45;
    const convConPie = lookupTablaConversionExacta(ctx.tablaConversion, lectivasPedConPieExacto);
    recreoDecimal = convConPie.recreoDecimal;
  } else {
    const currentConversionData = ctx.tablaConversion.find(
      (t: any) => t.lectivasPedagogicas === Math.round(horasLectivasAsignadas)
    );
    recreoDecimal = currentConversionData
      ? parseCronoToDecimal(currentConversionData.recreoCronologicas)
      : 0;
  }

  const totalJornadaSema = (horasLectivasAsignadas * 45) / 60 + recreoDecimal + horasNoLectivasAsignadas;
  const asigTotal = tieneCargaReal ? totalJornadaSema + horasExtraAsignadas + colacion : 0;

  const observacionTexto =
    item.observacionCarga !== undefined ? item.observacionCarga : relEst?.observacionCarga || '';

  let seccionDosHtml = '';
  let seccionTresHtml = '';

  if (esSinCarga) {
    const glosaMostrar = 'NO RENOVACIÓN DE CONTRATO AÑO 2027';
    seccionDosHtml = `
      <div class="section">II. Detalle de Carga Horaria (Año Escolar 2027)</div>
      <div style="border: 2px solid #000; background-color: #f9fafb; padding: 28px 20px; margin: 20px 0 30px 0; text-align: center;">
        <div style="font-size: 13px; text-transform: uppercase; color: #4b5563; font-weight: bold; margin-bottom: 8px;">
          Situación Contractual / Carga Horaria
        </div>
        <div style="font-size: 20px; font-weight: bold; color: #000; text-transform: uppercase; letter-spacing: 0.5px;">
          ${glosaMostrar}
        </div>
      </div>
      ${
        observacionTexto
          ? `<div class="section">Observaciones Adicionales</div>
             <p style="font-size: 14px; text-align: justify; white-space: pre-wrap;">${observacionTexto}</p>`
          : ''
      }
    `;

    // Firma del docente y firma del director, sin casillas de aceptar o rechazar
    seccionTresHtml = `
      <p style="font-size: 14px; margin-top: 45px;">En Antofagasta, a ____ de ______________ de 202__.</p>

      <div class="flex">
        <div class="signature">
          <strong>${doc.nombres} ${doc.apellidos}</strong><br/>
          Docente<br/>
          RUT: ${doc.rut}
        </div>
        <div class="signature">
          <strong>${ctx.directorName}</strong><br/>
          Director(a)<br/>
          Timbre Institucional
        </div>
      </div>
    `;
  } else {
    const normales: any[] = [];
    const combinados: Record<string, any[]> = {};

    lectivas.forEach((c: any) => {
      if (c.esCombinado && c.grupoCombinado) {
        const asig = c.codAsignatura || 'GEN';
        const key = `${asig}_${c.grupoCombinado.toUpperCase().trim()}`;
        if (!combinados[key]) combinados[key] = [];
        combinados[key].push(c);
      } else {
        normales.push(c);
      }
    });

    let rowsLectivasHtml = '';
    normales.forEach((c: any) => {
      const asigDesc =
        ctx.todasAsignaturas.find((a: any) => a.asigCod === c.codAsignatura)?.asigDescripcion || c.nombre;
      rowsLectivasHtml +=
        "<tr><td class='center'>" +
        getGradoNombreHelper(ctx.grados, c.tienCod, c.grteCod) +
        (c.letraCurso ? ' ' + c.letraCurso : '') +
        '</td>' +
        "<td class='center'>" +
        asigDesc +
        (c.especialidad ? ` (${c.especialidad})` : '') +
        '</td>' +
        "<td class='center'>" +
        c.horas +
        '</td></tr>';
    });

    for (const key in combinados) {
      const arr = combinados[key];
      const asigObj = ctx.todasAsignaturas.find((a: any) => a.asigCod === arr[0].codAsignatura);
      const asigName = asigObj ? asigObj.asigDescripcion : arr[0].nombre;
      const especialidad = arr[0].especialidad ? ` (${arr[0].especialidad})` : '';
      const cursosComb = arr
        .map(
          (c: any) =>
            getGradoNombreHelper(ctx.grados, c.tienCod, c.grteCod) +
            (c.letraCurso ? ' ' + c.letraCurso : '')
        )
        .join(' + ');
      const maxHoras = Math.max(...arr.map((c: any) => c.horas));
      rowsLectivasHtml +=
        "<tr><td class='center' style='font-size: 11px;'>" +
        cursosComb +
        '</td>' +
        "<td class='center'>" +
        asigName +
        especialidad +
        " <span style='font-size: 10px; color: #666;'>(Multigrado)</span></td>" +
        "<td class='center'>" +
        maxHoras +
        '</td></tr>';
    }

    const rowsNoLectivasHtml = cargasVivas
      .filter((c: any) => c.tipoCarga === 'NO_LECTIVA')
      .map(
        (c: any) =>
          '<tr><td>' +
          c.nombre +
          "</td><td class='center' width='30%'>" +
          formatTime(c.horas) +
          '</td></tr>'
      )
      .join('');

    const rowsExtraHtml = cargasVivas
      .filter((c: any) => c.tipoCarga === 'EXTRACURRICULAR' && !esCargaHorasPie(c))
      .map(
        (c: any) =>
          '<tr><td>HORAS CRONOLÓGICAS ' +
          String(c.nombre || '').toUpperCase() +
          "</td><td class='center'>" +
          formatTime(c.horas) +
          '</td></tr>'
      )
      .join('');

    seccionDosHtml = `
      <div class="section">II. Detalle de Carga Horaria (Año Escolar 2027)</div>
      <p style="font-size: 14px;">Se detalla a continuación la distribución de las horas cronológicas asignadas para el presente periodo escolar, de acuerdo con la normativa vigente:</p>
      
      <table>
        <tr><th colspan="3" class="center">DESCRIPCIÓN HORAS LECTIVAS</th></tr>
        <tr style="background-color: #fff;">
          <td class="center font-bold" width="35%">CURSO</td>
          <td class="center font-bold">ASIGNATURA</td>
          <td class="center font-bold" width="15%">HORAS</td>
        </tr>
        ${rowsLectivasHtml}
        <tr style="background-color: #f3f4f6; font-weight: bold;">
          <td colspan="2" style="text-align: right;">HORAS PEDAGÓGICAS (LECTIVAS / AULA)</td>
          <td class="center">${Math.round(horasLectivasAsignadas)}</td>
        </tr>
        ${
          horasPieCrono > 0
            ? `<tr style="background-color: #f3f4f6; font-weight: bold;">
                <td colspan="2" style="text-align: right;">HORAS CRONOLÓGICAS (LECTIVAS / AULA)</td>
                <td class="center">${formatTime((horasLectivasAsignadas * 45) / 60)}</td>
              </tr>
              <tr style="background-color: #f3f4f6; font-weight: bold;">
                <td colspan="2" style="text-align: right;">HORAS CRONOLÓGICAS PIE</td>
                <td class="center">${formatTime(horasPieCrono)}</td>
              </tr>`
            : ''
        }
        <tr style="background-color: #f3f4f6; font-weight: bold;">
          <td colspan="2" style="text-align: right;">HORAS CRONOLÓGICAS LECTIVAS</td>
          <td class="center">${formatTime(lectivasCronoConPie)}</td>
        </tr>
      </table>

      <table>
        <tr><th colspan="2" class="center">DESCRIPCIÓN HORAS NO LECTIVAS</th></tr>
        ${rowsNoLectivasHtml}
        <tr style="background-color: #f3f4f6; font-weight: bold;">
          <td style="text-align: right;">TOTAL HORAS NO LECTIVAS</td>
          <td class="center" width="30%">${formatTime(horasNoLectivasAsignadas)}</td>
        </tr>
      </table>

      <table>
        <tr><th colspan="2" class="center">CÁLCULO HORAS CRONOLÓGICAS CONTRATO</th></tr>
        <tr>
          <td>HORAS CRONOLÓGICAS LECTIVAS</td>
          <td class="center" width="30%">${formatTime(lectivasCronoConPie)}</td>
        </tr>
        ${rowsExtraHtml}
        <tr>
          <td>HORAS CRONOLÓGICAS RECREO</td>
          <td class="center">${formatTime(recreoDecimal)}</td>
        </tr>
        <tr>
          <td>HORAS CRONOLÓGICAS NO LECTIVAS</td>
          <td class="center">${formatTime(horasNoLectivasAsignadas)}</td>
        </tr>
        ${
          colacion > 0
            ? `<tr>
                <td>DERECHO A COLACIÓN</td>
                <td class="center">${formatTime(colacion)}</td>
              </tr>`
            : ''
        }
        <tr style="background-color: #e5e7eb; font-weight: bold;">
          <td style="text-align: right;">TOTAL HORAS CONTRATO</td>
          <td class="center">${Math.ceil(asigTotal)} H</td>
        </tr>
      </table>
      ${
        observacionTexto
          ? `<div class="section">Observaciones Adicionales</div>
             <p style="font-size: 14px; text-align: justify; white-space: pre-wrap;">${observacionTexto}</p>`
          : ''
      }
    `;

    seccionTresHtml = `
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
          <strong>${doc.nombres} ${doc.apellidos}</strong><br/>
          Docente<br/>
          RUT: ${doc.rut}
        </div>
        <div class="signature">
          <strong>${ctx.directorName}</strong><br/>
          Director(a)<br/>
          Timbre Institucional
        </div>
      </div>
    `;
  }

  return `
    <div class="page-sheet">
      <div style="display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 20px;">
        <img src="${originUrl}/logo-oficial.png" alt="Logo CMDS" style="height: 70px; object-fit: contain;" />
        <div style="text-align: right; font-size: 12px; color: #666; font-weight: bold;">
           Corporación Municipal de Desarrollo Social<br/>
           Antofagasta
        </div>
      </div>
      <div class="title">Formulario de Conocimiento y Aceptación de Carga Horaria Docente</div>
      <div class="subtitle">Año Escolar 2027</div>

      <div class="section">I. Antecedentes del Docente</div>
      <table>
        <tr><td width="30%"><strong>Nombre Completo:</strong></td><td>${doc.nombres} ${doc.apellidos}</td></tr>
        <tr><td><strong>RUT:</strong></td><td>${doc.rut}</td></tr>
        <tr><td><strong>Establecimiento Educativo:</strong></td><td>${ctx.estName}</td></tr>
        <tr><td><strong>Tipo de Contrato:</strong></td><td style="text-transform: capitalize;">${
          doc.contrato ? String(doc.contrato).toLowerCase() : 'No especificado'
        }</td></tr>
        <tr><td><strong>Horas Titularidad:</strong></td><td>${horasTitularMostrar} horas cronológicas</td></tr>
      </table>

      ${seccionDosHtml}
      ${seccionTresHtml}
    </div>
  `;
}

export function abrirVentanaImpresionCertificados(
  items: CertificadoDocenteInput[],
  ctx: ContextoCertificado,
  tituloDocumento: string
) {
  if (!items || items.length === 0) {
    alert('No hay docentes para imprimir.');
    return;
  }

  const originUrl = typeof window !== 'undefined' ? window.location.origin : '';
  const hojasHtml = items.map(item => generarHtmlHojaDocente(item, ctx, originUrl)).join('\n');

  const html = `
  <html>
    <head>
      <title>${tituloDocumento}</title>
      <style>
        body { font-family: 'Arial', sans-serif; padding: 0; margin: 0; line-height: 1.5; color: #000; }
        .page-sheet { padding: 30px 40px; box-sizing: border-box; page-break-after: always; break-after: page; }
        .page-sheet:last-child { page-break-after: auto; break-after: auto; }
        table { width: 100%; border-collapse: collapse; margin-top: 10px; margin-bottom: 18px; }
        th, td { border: 1px solid #000; padding: 8px 10px; font-size: 13px; text-align: left; }
        th { background-color: #f3f4f6; }
        .center { text-align: center; }
        .font-bold { font-weight: bold; }
        .title { font-size: 18px; font-weight: bold; text-align: center; text-transform: uppercase; text-decoration: underline; margin-bottom: 5px; }
        .subtitle { font-size: 16px; font-weight: bold; text-align: center; margin-bottom: 24px; }
        .section { font-weight: bold; font-size: 15px; margin-top: 22px; margin-bottom: 8px; text-decoration: underline; }
        .flex { display: flex; justify-content: space-between; margin-top: 85px; page-break-inside: avoid; }
        .signature { width: 40%; text-align: center; border-top: 1px solid #000; padding-top: 5px; font-size: 14px; }
        @media print {
          @page { margin: 15mm; }
          .page-sheet { padding: 0; }
        }
      </style>
    </head>
    <body>
      ${hojasHtml}
    </body>
  </html>
  `;

  const printWindow = window.open('', '', 'width=900,height=900');
  if (printWindow) {
    printWindow.document.write(html);
    printWindow.document.close();
    printWindow.focus();
    setTimeout(() => {
      printWindow.print();
      printWindow.close();
    }, 350);
  }
}
