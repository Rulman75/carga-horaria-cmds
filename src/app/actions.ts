'use server';
import bcrypt from 'bcryptjs';
import * as jose from 'jose';
import { cookies } from 'next/headers';
import { PrismaClient } from '@prisma/client';
import { lookupTablaConversionExacta } from '@/lib/conversion6535';
import { generateRandomInitialPassword, evaluatePasswordStrength } from '@/lib/passwordPolicy';

const globalForPrisma = globalThis as unknown as {
  prisma?: PrismaClient;
  __cmdsCache?: Map<string, { data: any; expiresAt: number }>;
};

const prisma = globalForPrisma.prisma ?? new PrismaClient();
globalForPrisma.prisma = prisma;

const memoryCache =
  globalForPrisma.__cmdsCache ?? new Map<string, { data: any; expiresAt: number }>();
globalForPrisma.__cmdsCache = memoryCache;

async function getCached<T>(key: string, fetcher: () => Promise<T>, ttlMs = 300_000): Promise<T> {
  const now = Date.now();
  const entry = memoryCache.get(key);
  if (entry && entry.expiresAt > now) {
    return entry.data as T;
  }
  const data = await fetcher();
  memoryCache.set(key, { data, expiresAt: now + ttlMs });
  return data;
}

function invalidateCache(...keys: string[]) {
  for (const k of keys) {
    memoryCache.delete(k);
  }
}

async function verificarEstablecimientoNoBloqueado(establecimientoId?: number | null) {
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get('token')?.value;
    if (token) {
      const secret = new TextEncoder().encode(process.env.JWT_SECRET || 'cmds2026_super_secret_key');
      const { payload } = await jose.jwtVerify(token, secret);
      if (payload.rol === 'ADMIN') return; // Los administradores siempre pueden modificar
      if (payload.rol === 'SLEP') {
        throw new Error(
          'El perfil SLEP es estrictamente de solo lectura. No se permiten modificaciones.'
        );
      }
      const targetEstId = establecimientoId || (payload.establecimientoId as number | undefined);
      if (targetEstId) {
        const est = await prisma.establecimiento.findUnique({
          where: { esedSec: Number(targetEstId) },
          select: { bloqueado: true }
        });
        if (est?.bloqueado) {
          throw new Error(
            'El proceso de carga horaria de este establecimiento ha sido cerrado y bloqueado por Administración. No se permiten modificaciones.'
          );
        }
      }
    }
  } catch (err: any) {
    if (err?.message?.includes('cerrado y bloqueado') || err?.message?.includes('solo lectura')) {
      throw err;
    }
  }
}

export async function toggleBloqueoEstablecimiento(establecimientoId: number, bloqueado: boolean) {
  await verificarEstablecimientoNoBloqueado(establecimientoId);
  const res = await prisma.establecimiento.update({
    where: { esedSec: establecimientoId },
    data: { bloqueado }
  });
  invalidateCache('establecimientos');
  return res;
}

export async function getDocentes() {
  return await prisma.docente.findMany({ orderBy: { apellidos: 'asc' } });
}

export async function getTiposEnsenanza() {
  return await getCached('tipos-ensenanza', () =>
    prisma.tipoEnsenanza.findMany({
      orderBy: { tienDescripcion: 'asc' }
    })
  );
}

export async function getGrados() {
  return await getCached('grados-base', () =>
    prisma.grado.findMany({
      include: { tipoEnsenanza: true },
      orderBy: [{ tienCod: 'asc' }, { grteCod: 'asc' }]
    })
  );
}

export async function getAsignaturasPorGrado(tienCod: number, grteCod: number) {
  // Retorna los detalles del plan para ese grado específico, con la info de la asignatura
  return await prisma.planEstudioDet.findMany({
    where: {
      tienCod: tienCod,
      grteCod: grteCod
    },
    include: {
      asignatura: true,
      planEnc: true
    }
  });
}

export async function getPlanesEstudio() {
  return await prisma.planEstudioEnc.findMany({
    include: {
      _count: {
        select: { detalles: true }
      }
    },
    orderBy: {
      codPlan: 'asc'
    }
  });
}

export async function getPlanEstudio(codPlan: number) {
  return await prisma.planEstudioEnc.findUnique({
    where: { codPlan },
    include: {
      detalles: {
        include: {
          asignatura: true,
          tipoEnsenanza: true,
          grado: true
        },
        orderBy: [{ tienCod: 'asc' }, { grteCod: 'asc' }, { codAsignatura: 'asc' }]
      }
    }
  });
}

export async function getEstablecimientos() {
  return await getCached('establecimientos', () =>
    prisma.establecimiento.findMany({
      orderBy: {
        esedDescripcion: 'asc'
      }
    })
  );
}

export async function updatePlanEstudioEstado(codPlan: number, nuevoEstado: string) {
  return await prisma.planEstudioEnc.update({
    where: { codPlan },
    data: { estadoPlan: nuevoEstado }
  });
}

export async function clonarPlanEstudioBase(establecimientoId: number, codPlanBase: number, nombre: string) {
  await verificarEstablecimientoNoBloqueado(establecimientoId);
  // Obtener el plan base con sus detalles
  const planBase = await prisma.planEstudioEnc.findUnique({
    where: { codPlan: codPlanBase },
    include: { detalles: true }
  });

  if (!planBase) return { error: "Plan base no encontrado" };

  // Obtener tipos de enseñanza autorizados
  const tiposAutorizados = await prisma.establecimientoTipoEnsenanza.findMany({
    where: { establecimientoId }
  });
  const tiposPermitidos = new Set(tiposAutorizados.map((t: any) => t.tienCod));

  // Obtener la configuración de JEC por grado
  const estabGrados = await prisma.establecimientoGrado.findMany({
    where: { establecimientoId }
  });
  const isJecMap = new Map();
  for (const g of estabGrados) {
    if (g.cantidadCursos > 0) { isJecMap.set(`${g.tienCod}-${g.grteCod}`, g.esJec); }
  }

  const detallesFiltrados = planBase.detalles.filter((det: any) => {
    if (tiposPermitidos.size > 0 && !tiposPermitidos.has(det.tienCod)) {
      return false;
    }
    return true;
  });

  if (detallesFiltrados.length === 0) {
    return { error: "El decreto seleccionado no contiene asignaturas para los Tipos de Enseñanza que tu colegio tiene autorizados." };
  }

  // Crear la cabecera del plan propio
  const estab = await prisma.establecimiento.findUnique({ where: { esedSec: establecimientoId } });

  const planPropio = await prisma.planEstablecimiento.create({
    data: {
      establecimientoId,
      codPlanBase,
      nombre,
      detalles: {
        create: detallesFiltrados.reduce((acc: any[], det: any) => {
          const key = `${det.tienCod}-${det.grteCod}`;
          // Solo insertar si el colegio realmente tiene configurado este grado
          if (!isJecMap.has(key)) return acc;

          const esGradoJec = isJecMap.get(key);
          const horasFinales = esGradoJec ? (det.horasCJ || 0) : (det.horasSJ || 0);
          if (horasFinales > 0) {
            acc.push({
              tienCod: det.tienCod,
              grteCod: det.grteCod,
              codAsignatura: det.codAsignatura,
              horas: horasFinales,
              obligatoria: det.obligatoria,
              formacion: det.formacion,
              esPropio: false
            });
          }
          return acc;
        }, [])
      }
    }
  });

  return { success: true, planPropio };
}

export async function getPlanesPropios(establecimientoId: number) {
  return await prisma.planEstablecimiento.findMany({
    where: { establecimientoId },
    include: {
      planBase: true,
      _count: { select: { detalles: true } }
    },
    orderBy: { createdAt: 'desc' }
  });
}

export async function getEstablecimientoConfig(establecimientoId: number) {
  return await prisma.establecimiento.findUnique({
    where: { esedSec: establecimientoId },
    include: {
      grados: {
        include: { grado: { include: { tipoEnsenanza: true } } }
      },
      tiposEnsenanza: {
        include: { tipoEnsenanza: true }
      }
    }
  });
}

export async function updateEstablecimientoConfig(establecimientoId: number, esJec: boolean, gradosData: {tienCod: number, grteCod: number, cantidadCursos: number, esJec: boolean}[], tiposData: number[], letrasData: any[] = [], especialidades: string[] = []) {
  await verificarEstablecimientoNoBloqueado(establecimientoId);
  // Solo actualiza JEC y grados.

  const estabOld = await prisma.establecimiento.findUnique({ where: { esedSec: establecimientoId } });
  
  await prisma.establecimiento.update({
    where: { esedSec: establecimientoId },
    data: { esJec, especialidades }
  });

  await Promise.all(gradosData.map(g => 
    prisma.establecimientoGrado.upsert({
      where: {
        establecimientoId_tienCod_grteCod: {
          establecimientoId,
          tienCod: g.tienCod,
          grteCod: g.grteCod
        }
      },
      update: { cantidadCursos: g.cantidadCursos, esJec: g.esJec },
      create: {
        establecimientoId,
        tienCod: g.tienCod,
        grteCod: g.grteCod,
        cantidadCursos: g.cantidadCursos,
        esJec: g.esJec
      }
    })
  ));

  // Si cambió la bandera JEC, recalcular las horas de todos los planes propios asociados a este establecimiento
  if (estabOld && estabOld.esJec !== esJec) {
    const planesPropios = await prisma.planEstablecimiento.findMany({
      where: { establecimientoId },
      include: {
        planBase: { include: { detalles: true } },
        detalles: { where: { esPropio: false } }
      }
    });

    const updates: Promise<any>[] = [];
    for (const plan of planesPropios) {
      for (const detPropio of plan.detalles) {
        const baseDet = plan.planBase.detalles.find(d => 
          d.tienCod === detPropio.tienCod &&
          d.grteCod === detPropio.grteCod &&
          d.codAsignatura === detPropio.codAsignatura
        );
        
        if (baseDet) {
          const nuevasHoras = esJec ? (baseDet.horasCJ || 0) : (baseDet.horasSJ || 0);
          if (nuevasHoras !== detPropio.horas) {
            updates.push(prisma.planEstablecimientoDet.update({
              where: { id: detPropio.id },
              data: { horas: nuevasHoras }
            }));
          }
        }
      }
    }
        await Promise.all(updates);
    }

  // Sync letras
  if (letrasData && letrasData.length > 0) {
    await prisma.establecimientoCursoLetra.deleteMany({
      where: { establecimientoId }
    });
    await prisma.establecimientoCursoLetra.createMany({
      data: letrasData.map(l => ({
        establecimientoId,
        tienCod: l.tienCod,
        grteCod: l.grteCod,
        letra: l.letra,
        esJec: l.esJec,
        planEstablecimientoId: l.planEstablecimientoId || null
      }))
    });
  }
}

export async function getPlanPropio(id: number) {
  return await prisma.planEstablecimiento.findUnique({
    where: { id },
    include: {
      planBase: true,
      establecimiento: {
        include: { grados: true }
      },
      detalles: {
        include: { asignatura: true, tipoEnsenanza: true, grado: true },
        orderBy: [
          { tienCod: 'asc' },
          { grteCod: 'asc' },
          { codAsignatura: 'asc' }
        ]
      }
    }
  });
}

export async function actualizarHorasDetallePropio(detalleId: number, horas: number, grupos?: number | null) {
  await verificarEstablecimientoNoBloqueado();
  if (horas <= 0) {
    const det = await prisma.planEstablecimientoDet.findUnique({
      where: { id: detalleId },
      include: { asignatura: true, grado: true }
    });
    if (det) {
      const cargaExistente = await prisma.cargaHoraria.findFirst({
        where: {
          planEstablecimientoId: det.planEstablecimientoId,
          tienCod: det.tienCod,
          grteCod: det.grteCod,
          asignaturaCod: det.codAsignatura,
          especialidad: det.especialidad || null,
          horasAllocadas: { gt: 0 }
        },
        include: { docente: true }
      });
      if (cargaExistente) {
        return {
          error: `No se puede dejar en 0 horas "${det.asignatura?.asigDescripcion || det.codAsignatura}" en ${det.grado?.grteDescrip || 'este curso'} porque ya tiene horas asignadas al docente ${cargaExistente.docente.nombres} ${cargaExistente.docente.apellidos}. Debe quitarle esa carga al docente primero.`
        };
      }
    }
  }
  return await prisma.planEstablecimientoDet.update({
    where: { id: detalleId },
    data: { horas, grupos: grupos !== undefined ? grupos : undefined }
  });
}

export async function eliminarDetallePropio(detalleId: number | number[]) {
  await verificarEstablecimientoNoBloqueado();
  const ids = Array.isArray(detalleId) ? detalleId : [detalleId];
  if (ids.length === 0) return { success: true };

  const detalles = await prisma.planEstablecimientoDet.findMany({
    where: { id: { in: ids } },
    include: { asignatura: true, grado: true }
  });

  for (const det of detalles) {
    const cargaExistente = await prisma.cargaHoraria.findFirst({
      where: {
        planEstablecimientoId: det.planEstablecimientoId,
        tienCod: det.tienCod,
        grteCod: det.grteCod,
        asignaturaCod: det.codAsignatura,
        especialidad: det.especialidad || null
      },
      include: { docente: true }
    });

    if (cargaExistente) {
      return {
        error: `No se puede eliminar "${det.asignatura?.asigDescripcion || det.codAsignatura}" en ${det.grado?.grteDescrip || 'este curso'} porque ya tiene horas asignadas al docente ${cargaExistente.docente.nombres} ${cargaExistente.docente.apellidos}. Debe quitarle esa carga al docente antes de eliminarla del plan.`
      };
    }
  }

  await prisma.planEstablecimientoDet.deleteMany({
    where: { id: { in: ids } }
  });

  return { success: true };
}

export async function importarPlanBaseAPropio(planPropioId: number, codPlanBase: number) {
  await verificarEstablecimientoNoBloqueado();
  // Obtener el plan base con sus detalles
  const planBase = await prisma.planEstudioEnc.findUnique({
    where: { codPlan: codPlanBase },
    include: { detalles: true }
  });

  if (!planBase) return { error: "Plan base no encontrado" };

  // Obtener si el colegio es JEC para saber qué horas traer
  const planPropio = await prisma.planEstablecimiento.findUnique({
    where: { id: planPropioId },
    include: { establecimiento: true }
  });
  
  if (!planPropio) return { error: "Plan propio no encontrado" };
  
  const esJec = planPropio.establecimiento.esJec || false;

  // Obtener los Tipos de Enseñanza autorizados para este colegio
  const tiposAutorizados = await prisma.establecimientoTipoEnsenanza.findMany({
    where: { establecimientoId: planPropio.establecimiento.esedSec }
  });
  const tiposPermitidos = new Set(tiposAutorizados.map((t: any) => t.tienCod));

  // Obtener la configuración de JEC por grado
  const estabGrados = await prisma.establecimientoGrado.findMany({
    where: { establecimientoId: planPropio.establecimiento.esedSec }
  });
  const isJecMap = new Map();
  for (const g of estabGrados) {
    if (g.cantidadCursos > 0) { isJecMap.set(`${g.tienCod}-${g.grteCod}`, g.esJec); }
  }

  let insertados = 0;
  // Insertar cada detalle nuevo
  for (const det of planBase.detalles) {
    // Filtrar automáticamente: si el colegio tiene tipos configurados, solo clonamos los que le corresponden.
    if (tiposPermitidos.size > 0 && !tiposPermitidos.has(det.tienCod)) {
      continue;
    }
    // Verificar si ya existe para no duplicar (por asignatura y grado)
    const existe = await prisma.planEstablecimientoDet.findFirst({
      where: {
        planEstablecimientoId: planPropioId,
        tienCod: det.tienCod,
        grteCod: det.grteCod,
        codAsignatura: det.codAsignatura
      }
    });

    if (!existe) {
      const key = `${det.tienCod}-${det.grteCod}`;
      // Solo insertar si el colegio realmente tiene configurado este grado
      if (!isJecMap.has(key)) continue;

      const esGradoJec = isJecMap.get(key);
      const horasFinales = esGradoJec ? (det.horasCJ || 0) : (det.horasSJ || 0);
      if (horasFinales === 0) continue;

      await prisma.planEstablecimientoDet.create({
        data: {
          planEstablecimientoId: planPropioId,
          tienCod: det.tienCod,
          grteCod: det.grteCod,
          codAsignatura: det.codAsignatura,
          horas: horasFinales,
          obligatoria: det.obligatoria,
          formacion: det.formacion,
          esPropio: false
        }
      });
      insertados++;
    }
  }

  if (insertados === 0) {
    return { error: "No se importó ninguna asignatura. Es posible que el decreto no aplique para los Tipos de Enseñanza autorizados en tu colegio, o que las asignaturas ya existieran." };
  }
  return { success: true };
}

export async function eliminarPlanPropio(planId: number) {
  await verificarEstablecimientoNoBloqueado();

  const cargaExistente = await prisma.cargaHoraria.findFirst({
    where: { planEstablecimientoId: planId },
    include: { docente: true, asignatura: true }
  });

  if (cargaExistente) {
    return {
      error: `No se puede eliminar este plan porque ya tiene horas asignadas al docente ${cargaExistente.docente.nombres} ${cargaExistente.docente.apellidos}${cargaExistente.asignatura ? ` (${cargaExistente.asignatura.asigDescripcion})` : ''}. Debe quitar la carga horaria asociada antes de eliminar el plan.`
    };
  }

  // Primero eliminar los detalles (si no hay cascade deletion configurado)
  await prisma.planEstablecimientoDet.deleteMany({
    where: { planEstablecimientoId: planId }
  });
  
  // Luego eliminar el plan
  await prisma.planEstablecimiento.delete({
    where: { id: planId }
  });

  return { success: true };
}

export async function getAllAsignaturas() {
  return await prisma.asignatura.findMany({
    orderBy: { asigDescripcion: 'asc' }
  });
}

export async function agregarAsignaturaIndividualPropio(
  planPropioId: number, 
  tienCod: number, 
  grteCod: number, 
  codAsignatura: string,
  categoria: string = 'BASE',
  especialidad: string | null = null
) {
  await verificarEstablecimientoNoBloqueado();
  const existe = await prisma.planEstablecimientoDet.findFirst({
    where: {
      planEstablecimientoId: planPropioId,
      tienCod,
      grteCod,
      codAsignatura,
      especialidad
    }
  });

  if (!existe) {
    await prisma.planEstablecimientoDet.create({
      data: {
        planEstablecimientoId: planPropioId,
        tienCod,
        grteCod,
        codAsignatura,
        horas: 0,
        obligatoria: 'NO',
        formacion: 'General',
        esPropio: true,
        categoria,
        especialidad
      }
    });
  }
}


export async function getAsignaturasPropiasPorGrado(establecimientoId: number, tienCod: number, grteCod: number) {
  return await prisma.planEstablecimientoDet.findMany({
    where: { 
      tienCod,
      grteCod,
      planEstablecimiento: {
        establecimientoId
      }
    },
    include: { 
      asignatura: true,
      planEstablecimiento: true
    }
  });
}


export async function getDocentesEstablecimiento(establecimientoId: number) {
  const docs = await prisma.docente.findMany({
    where: { establecimientos: { some: { establecimientoId } } },
    include: { establecimientos: { where: { establecimientoId } } },
    orderBy: { apellidos: 'asc' }
  });
  return docs.map(d => {
    const rel = (d as any).establecimientos?.[0];
    const hEst = rel?.horasContratoEstablecimiento;
    return {
      ...d,
      horasTitular: hEst != null ? hEst : d.horasTitular,
      horasContrato: hEst != null ? hEst : d.horasContrato,
      totalJornada: hEst != null ? hEst : d.totalJornada,
      totalDefinitivo: hEst != null ? hEst : d.totalDefinitivo,
      estadoSituacionCarga: rel?.estadoSituacionCarga || 'CARGA_OK'
    };
  });
}

export async function getGradosEstablecimiento(establecimientoId: number) {
  const estGrados = await prisma.establecimientoGrado.findMany({
    where: { establecimientoId },
    include: { 
      grado: { include: { tipoEnsenanza: true } }
    },
    orderBy: [
      { tienCod: 'asc' },
      { grteCod: 'asc' }
    ]
  });

  const letras = await prisma.establecimientoCursoLetra.findMany({
    where: { establecimientoId }
  });

  // Filtrar estrictamente solo los grados que tienen dotación de cursos asignada.
  const filtrados = estGrados.filter(eg => eg.cantidadCursos > 0);

  return filtrados.map(eg => ({
    ...eg.grado,
    cantidadCursos: eg.cantidadCursos,
    letrasCustom: letras.filter(l => l.tienCod === eg.tienCod && l.grteCod === eg.grteCod).map(l => l.letra)
  }));
}


function normalizarEscenario(escenario?: string | boolean): 'ESTANDAR' | 'PIE_NO_6535' | 'PIE_6535' {
  if (escenario === 'PIE_6535' || escenario === true) return 'PIE_6535';
  if (escenario === 'PIE_NO_6535') return 'PIE_NO_6535';
  return 'ESTANDAR';
}

function getCargaModel(escenario?: string | boolean): any {
  const esc = normalizarEscenario(escenario);
  if (esc === 'PIE_6535') return prisma.cargaHorariaPie6535;
  if (esc === 'PIE_NO_6535') return prisma.cargaHorariaPieNo6535;
  return prisma.cargaHoraria;
}

export async function getCargasEstablecimiento(establecimientoId: number, escenario: string | boolean = 'ESTANDAR') {
  const model = getCargaModel(escenario);
  return await model.findMany({
    where: {
      planEstablecimiento: { establecimientoId }
    },
    include: {
      asignatura: true,
      actividadNoLectiva: true,
      actividadExtracurricular: true,
      grado: { include: { tipoEnsenanza: true } }
    }
  });
}

export async function saveCargasHorarias(docenteId: number, cargas: any[], establecimientoId?: number, observacionCarga?: string, escenario: string | boolean = 'ESTANDAR') {
  await verificarEstablecimientoNoBloqueado(establecimientoId);
  const esc = normalizarEscenario(escenario);
  const model = getCargaModel(esc);

  let fallbackPlanId: number | null = null;
  if (establecimientoId) {
    const firstPlan = await prisma.planEstablecimiento.findFirst({ where: { establecimientoId } });
    if (firstPlan) fallbackPlanId = firstPlan.id;
  }

  // Reemplazar asignaciones SOLO en la tabla física del escenario activo (aislamiento total entre los 3 escenarios)
  await model.deleteMany({
    where: {
      docenteId,
      ...(establecimientoId ? { planEstablecimiento: { establecimientoId } } : {})
    }
  });
  
  if (cargas.length > 0) {
    await model.createMany({
      data: cargas.map(c => {
        // Fix para Extracurriculares/No lectivas que envian planId=1 cuando no hay seleccion
        let pid = c.planEstablecimientoId;
        if (pid === 1 && fallbackPlanId) pid = fallbackPlanId;
        
        return {
          docenteId,
          planEstablecimientoId: pid,
          tienCod: c.tienCod || null,
          grteCod: c.grteCod || null,
          asignaturaCod: c.codAsignatura || null,
          actividadNoLectivaId: c.actividadNoLectivaId || null,
          actividadExtracurricularId: c.actividadExtracurricularId || null,
          financiamiento: c.financiamiento || null,
          letraCurso: c.letraCurso || null,
          esDesdoble: c.esDesdoble || false,
          grupoDesdoble: c.grupoDesdoble || null,
          esCombinado: c.esCombinado || false,
          grupoCombinado: c.grupoCombinado || null,
          especialidad: c.especialidad || null,
          horasAllocadas: c.horas,
          tipoCarga: c.tipoCarga,
          observacion: ''
        };
      })
    });
  }

  if (establecimientoId && esc === 'ESTANDAR') {
    await prisma.docenteEstablecimiento.update({
      where: { docenteId_establecimientoId: { docenteId, establecimientoId } },
      data: {
        observacionCarga: observacionCarga || null,
        ...(cargas.length > 0 ? { estadoSituacionCarga: 'CARGA_OK' } : {})
      }
    });
  }
}
export async function loginUsuario(email: string, pass: string) {
  const user = await prisma.usuario.findUnique({
    where: { email },
    include: { establecimiento: true }
  });
  if (user && await bcrypt.compare(pass, user.password)) {
    const { password, establecimiento, ...safeUser } = user;
    
    // Generar JWT seguro
    const secret = new TextEncoder().encode(process.env.JWT_SECRET || 'cmds2026_super_secret_key');
    const token = await new jose.SignJWT({ id: user.id, rol: user.rol, establecimientoId: user.establecimientoId })
      .setProtectedHeader({ alg: 'HS256' })
      .setExpirationTime('12h')
      .sign(secret);
    
    const cookieStore = await cookies();
    cookieStore.set('token', token, { httpOnly: true, path: '/' });

    return {
      ...safeUser,
      establecimientoNombre: establecimiento?.esedDescripcion || null,
      establecimientoBloqueado: establecimiento?.bloqueado || false
    };
  }
  return null;
}


export async function updateDocenteHoras(
  docenteId: number,
  horasTitular: number,
  establecimientoId?: number,
  totalJornada?: number
) {
  await verificarEstablecimientoNoBloqueado(establecimientoId);
  const jornadaFinal = totalJornada !== undefined ? totalJornada : horasTitular;
  if (establecimientoId) {
    const countEsts = await prisma.docenteEstablecimiento.count({ where: { docenteId } });
    if (countEsts > 1) {
      await prisma.docenteEstablecimiento.update({
        where: { docenteId_establecimientoId: { docenteId, establecimientoId } },
        data: { horasContratoEstablecimiento: jornadaFinal }
      });
      return await prisma.docente.findUnique({ where: { id: docenteId } });
    }
    await prisma.docenteEstablecimiento.update({
      where: { docenteId_establecimientoId: { docenteId, establecimientoId } },
      data: { horasContratoEstablecimiento: null }
    });
  }
  await verificarEstablecimientoNoBloqueado();
  return await prisma.docente.update({
    where: { id: docenteId },
    data: { horasTitular, horasContrato: jornadaFinal, totalJornada: jornadaFinal }
  });
}


export async function getTodasAsignaturas() {
  return await getCached('asignaturas', () =>
    prisma.asignatura.findMany({
      orderBy: { asigDescripcion: 'asc' }
    })
  );
}

export async function updateAsignaturaEspecialista(codAsignatura: string, esEspecialista: boolean) {
  const res = await prisma.asignatura.update({
    where: { asigCod: codAsignatura },
    data: { esEspecialistaSiempre: esEspecialista }
  });
  invalidateCache('asignaturas');
  return res;
}


export async function getEstablecimientosConTipos() {
  return await prisma.establecimiento.findMany({
    orderBy: { esedSec: 'asc' },
    include: {
      tiposEnsenanza: {
        include: { tipoEnsenanza: true }
      }
    }
  });
}

export async function updateEstablecimientoTipos(establecimientoId: number, tienCods: number[]) {
  // Primero eliminamos los tipos actuales
  await prisma.establecimientoTipoEnsenanza.deleteMany({
    where: { establecimientoId }
  });
  
  // Insertamos los nuevos
  if (tienCods.length > 0) {
    await prisma.establecimientoTipoEnsenanza.createMany({
      data: tienCods.map(t => ({
        establecimientoId,
        tienCod: t
      }))
    });
  }
  invalidateCache('establecimientos');
}

export async function getActividadesNoLectivas() {
  return await getCached('actividades-nl', () =>
    prisma.actividadNoLectiva.findMany({
      orderBy: { descripcion: 'asc' }
    })
  );
}

export async function createActividadNoLectiva(descripcion: string, esPlanificacion: boolean = false) {
  const res = await prisma.actividadNoLectiva.create({
    data: { descripcion, esPlanificacion }
  });
  invalidateCache('actividades-nl');
  return res;
}

export async function updateActividadNoLectiva(id: number, esPlanificacion: boolean) {
  const res = await prisma.actividadNoLectiva.update({
    where: { id },
    data: { esPlanificacion }
  });
  invalidateCache('actividades-nl');
  return res;
}

export async function deleteActividadNoLectiva(id: number) {
  const res = await prisma.actividadNoLectiva.delete({
    where: { id }
  });
  invalidateCache('actividades-nl');
  return res;
}

export async function createAsignatura(asigCod: string, asigDescripcion: string) {
  const res = await prisma.asignatura.create({
    data: { asigCod, asigDescripcion }
  });
  invalidateCache('asignaturas');
  return res;
}

export async function deleteAsignatura(asigCod: string) {
  const res = await prisma.asignatura.delete({
    where: { asigCod }
  });
  invalidateCache('asignaturas');
  return res;
}


export async function getTablaConversion() {
  return await getCached('tabla-conversion', () =>
    prisma.tablaConversion.findMany({
      orderBy: { jornadaSemanal: 'desc' }
    })
  );
}

export async function updateAsignaturaJec(asigCod: string, esTallerJec: boolean) {
  const res = await prisma.asignatura.update({
    where: { asigCod },
    data: { esTallerJec }
  });
  invalidateCache('asignaturas');
  return res;
}

export async function updateAsignaturaNombre(asigCod: string, asigDescripcion: string) {
  const res = await prisma.asignatura.update({
    where: { asigCod },
    data: { asigDescripcion }
  });
  invalidateCache('asignaturas');
  return res;
}

export async function getDashboardSummary(establecimientoId?: number) {
  if (establecimientoId) {
    const [docentes, config, grados] = await Promise.all([
      prisma.docenteEstablecimiento.count({ where: { establecimientoId } }),
      prisma.establecimiento.findUnique({ where: { esedSec: establecimientoId } }),
      prisma.establecimientoGrado.findMany({ where: { establecimientoId }, include: { grado: true } })
    ]);
    const totalCursos = grados.reduce((sum, g) => sum + g.cantidadCursos, 0);
    return { docentes, cursos: totalCursos, tipo: 'ESTABLECIMIENTO', nombre: config?.esedDescripcion || '' };
  } else {
    const [establecimientos, docentes, asignaturas] = await Promise.all([
      prisma.establecimiento.count(),
      prisma.docente.count(),
      prisma.asignatura.count()
    ]);
    return { establecimientos, docentes, asignaturas, tipo: 'GLOBAL' };
  }
}


// --- EXTRACURRICULARES ---
export async function getActividadesExtracurriculares() {
  return await getCached('actividades-ext', () =>
    prisma.actividadExtracurricular.findMany({
      orderBy: { descripcion: 'asc' }
    })
  );
}

export async function createActividadExtracurricular(descripcion: string, horasDefault?: number | null, topeMaximo?: number | null) {
  const res = await prisma.actividadExtracurricular.create({
    data: { descripcion, horasDefault: horasDefault || null, topeMaximo: topeMaximo || null }
  });
  invalidateCache('actividades-ext');
  return res;
}

export async function updateActividadExtracurricular(id: number, descripcion: string, horasDefault?: number | null, topeMaximo?: number | null) {
  const res = await prisma.actividadExtracurricular.update({
    where: { id },
    data: { descripcion, horasDefault: horasDefault || null, topeMaximo: topeMaximo || null }
  });
  invalidateCache('actividades-ext');
  return res;
}

export async function deleteActividadExtracurricular(id: number) {
  const res = await prisma.actividadExtracurricular.delete({
    where: { id }
  });
  invalidateCache('actividades-ext');
  return res;
}

// --- CONFIGURACION GLOBAL ---
export async function getConfiguracionGlobal() {
  return await getCached('config-global', async () => {
    let config = await prisma.configuracionGlobal.findFirst();
    if (!config) {
      config = await prisma.configuracionGlobal.create({
        data: { id: 1, horasColacion: 2, maxHorasPie: 3 }
      });
    }
    return config;
  });
}

export async function updateConfiguracionGlobal(horasColacion: number, maxHorasPie: number, porcentajeMinimoPlanificacion: number = 40) {
  const res = await prisma.configuracionGlobal.upsert({
    where: { id: 1 },
    update: { horasColacion, maxHorasPie, porcentajeMinimoPlanificacion },
    create: { id: 1, horasColacion, maxHorasPie, porcentajeMinimoPlanificacion }
  });
  invalidateCache('config-global');
  return res;
}

export async function getDashboardStats() {
  const [ests, rels] = await Promise.all([
    getEstablecimientos(),
    prisma.docenteEstablecimiento.findMany({
      include: { docente: true }
    })
  ]);

  const relsByEst = new Map<number, any[]>();
  for (const r of rels) {
    let list = relsByEst.get(r.establecimientoId);
    if (!list) {
      list = [];
      relsByEst.set(r.establecimientoId, list);
    }
    list.push(r);
  }

  const rows = ests
    .map(e => {
      const d = relsByEst.get(e.esedSec) || [];
      const totalHoras = d.reduce(
        (sum, r) =>
          sum + (r.docente.totalDefinitivo || r.docente.totalJornada || r.docente.horasTitular || 0),
        0
      );
      return {
        nombre: e.esedDescripcion,
        docentes: d.length,
        horas: totalHoras
      };
    })
    .filter(r => r.docentes > 0);

  return rows;
}

const parseCronoToDecimal = (crono: string) => {
  if (!crono) return 0;
  const parts = crono.split(':');
  if (parts.length !== 2) return 0;
  return parseInt(parts[0]) + parseInt(parts[1]) / 60;
};

export async function getSchoolAnalytics(establecimientoId: number) {
  const [configGlobal, actividadesNL, est, tablaConversion, rels, cargas, planesDetalles] = await Promise.all([
    getConfiguracionGlobal(),
    getActividadesNoLectivas(),
    prisma.establecimiento.findUnique({ where: { esedSec: establecimientoId } }),
    getTablaConversion(),
    prisma.docenteEstablecimiento.findMany({
      where: { establecimientoId },
      include: { docente: true }
    }),
    prisma.cargaHoraria.findMany({
      where: {
        planEstablecimiento: { establecimientoId },
        OR: [{ actividadNoLectivaId: null }, { actividadNoLectivaId: { not: 11 } }]
      },
      include: { asignatura: true, actividadExtracurricular: true }
    }),
    prisma.planEstablecimientoDet.findMany({
      where: { planEstablecimiento: { establecimientoId } },
      include: {
        asignatura: true,
        grado: {
          include: { establecimientoGrados: { where: { establecimientoId } } }
        }
      }
    })
  ]);

  const establecimientoNombre = est?.esedDescripcion || 'Establecimiento';
  const establecimientoBloqueado = !!est?.bloqueado;
  const pctPlanExigido = configGlobal?.porcentajeMinimoPlanificacion ?? 40;
  const planificacionIds = new Set(
    (actividadesNL || []).filter((a: any) => a.esPlanificacion).map((a: any) => a.id)
  );
  const convByJornada = new Map<number, any>();
  for (const row of tablaConversion) {
    convByJornada.set(row.jornadaSemanal, row);
  }
  const convByLectivas = new Map<number, any>();
  for (const row of tablaConversion) {
    convByLectivas.set(row.lectivasPedagogicas, row);
  }

  const subjectNeed: Record<string, { needed: number; assigned: number; name: string }> = {};

  planesDetalles.forEach(det => {
    const asig = det.asignatura?.asigDescripcion || 'Desconocida';
    const gInfo = det.grado?.establecimientoGrados?.[0];
    const cursos = gInfo?.cantidadCursos || 1;
    if (!subjectNeed[det.codAsignatura])
      subjectNeed[det.codAsignatura] = { needed: 0, assigned: 0, name: asig };
    subjectNeed[det.codAsignatura].needed += det.horas * (det.grupos ?? cursos);
  });

  const cargasByDocente = new Map<any, any[]>();
  for (const c of cargas) {
    const estId = (c as any).planEstablecimiento?.establecimientoId;
    if (estId) {
      const key = `${c.docenteId}_${estId}`;
      let list = cargasByDocente.get(key);
      if (!list) {
        list = [];
        cargasByDocente.set(key, list);
      }
      list.push(c);
    }
  }
  cargas.forEach(c => {
    if (c.tipoCarga === 'LECTIVA' && c.asignaturaCod && subjectNeed[c.asignaturaCod]) {
      subjectNeed[c.asignaturaCod].assigned += c.horasAllocadas;
    }
    let list = cargasByDocente.get(c.docenteId);
    if (!list) {
      list = [];
      cargasByDocente.set(c.docenteId, list);
    }
    list.push(c);
  });

  const subjectProgress = Object.values(subjectNeed).sort((a, b) => b.needed - a.needed);

  let totalHorasContrato = 0;
  let totalHorasAsignadas = 0;
  let totalJecAsignadas = 0;
  let totalBaseAsignadas = 0;
  let docentesAsignados = 0;
  const extraDistribution: Record<string, number> = {};
  const contratoStatsMap: Record<
    string,
    { tipoContrato: string; totalConCarga: number; aceptados: number; rechazados: number; pendientes: number }
  > = {};
  let totalAceptados = 0;
  let totalRechazados = 0;
  let totalPendientes = 0;
  const cuadraturaJornada = { exactos: 0, subAsignados: 0, sobrecargados: 0, sinCarga: 0 };
  const vacantesListado: any[] = [];
  let horasContratoVacantes = 0;
  let horasAsignadasVacantes = 0;
  let vacantesConCarga = 0;
  const normativaResumen = {
    pctExigido: pctPlanExigido,
    cumplePlanificacion: 0,
    incumplePlanificacion: 0,
    cumpleTopeNoLectivo: 0,
    excedeTopeNoLectivo: 0
  };
  const finStats: Record<
    string,
    { fondo: string; horasFicha: number; horasLectivasPed: number; horasNoLectivasCrono: number; docentesSet: Set<number> }
  > = {
    NORMAL: { fondo: 'SUBVENCIÓN GENERAL (NORMAL)', horasFicha: 0, horasLectivasPed: 0, horasNoLectivasCrono: 0, docentesSet: new Set() },
    SEP: { fondo: 'SEP', horasFicha: 0, horasLectivasPed: 0, horasNoLectivasCrono: 0, docentesSet: new Set() },
    PIE: { fondo: 'PIE', horasFicha: 0, horasLectivasPed: 0, horasNoLectivasCrono: 0, docentesSet: new Set() }
  };

  for (const rel of rels) {
    const doc = rel.docente;
    const contrato = (rel as any).horasContratoEstablecimiento ?? (doc.totalDefinitivo || doc.totalJornada || doc.horasTitular || 0);
    totalHorasContrato += contrato;

    const docCargas = cargasByDocente.get(doc.id) || [];
    let lectivasPed = 0;
    let anlCrono = 0;
    let extraCrono = 0;

    const combinados: Record<string, any[]> = {};
    docCargas.forEach(c => {
      if (c.tipoCarga === 'LECTIVA') {
        if (c.esCombinado && c.grupoCombinado) {
          const g = c.grupoCombinado.toUpperCase().trim();
          const asig = c.asignaturaCod || 'GEN';
          const key = `${asig}_${g}`;
          if (!combinados[key]) combinados[key] = [];
          combinados[key].push(c);
        } else {
          lectivasPed += c.horasAllocadas;
          if (c.asignatura?.esTallerJec) totalJecAsignadas += c.horasAllocadas;
          else totalBaseAsignadas += c.horasAllocadas;
        }
      } else if (c.tipoCarga === 'NO_LECTIVA') {
        anlCrono += c.horasAllocadas;
      } else if (c.tipoCarga === 'EXTRACURRICULAR') {
        extraCrono += c.horasAllocadas;
        const extraName = c.actividadExtracurricular?.descripcion || 'Otra Extra';
        extraDistribution[extraName] = (extraDistribution[extraName] || 0) + c.horasAllocadas;
      }
    });
    for (const g in combinados) {
      const maxC = combinados[g].reduce((prev: any, curr: any) =>
        prev.horasAllocadas > curr.horasAllocadas ? prev : curr
      );
      lectivasPed += maxC.horasAllocadas;
      if (maxC.asignatura?.esTallerJec) totalJecAsignadas += maxC.horasAllocadas;
      else totalBaseAsignadas += maxC.horasAllocadas;
    }

    const colacion = contrato >= 30 ? 2 : 1;
    let recreoDecimal = 0;
    if (lectivasPed > 0) {
      const row = convByLectivas.get(lectivasPed);
      if (row) {
        const [h, m] = row.recreoCronologicas.split(':').map(Number);
        recreoDecimal = h + m / 60;
      }
    }

    let asigTotal = 0;
    if (lectivasPed > 0 || anlCrono > 0 || extraCrono > 0) {
      asigTotal = (lectivasPed * 45) / 60 + recreoDecimal + anlCrono + extraCrono + colacion;
    }

    totalHorasAsignadas += asigTotal;

    // Financiamiento en ficha docente
    finStats.NORMAL.horasFicha += doc.horasContrato || doc.horasTitular || 0;
    finStats.SEP.horasFicha += doc.horasSep || 0;
    finStats.PIE.horasFicha += doc.horasPie || 0;

    // Vacantes NN
    const esComodin =
      doc.rut?.startsWith('NN-') ||
      /^NN\d+$/i.test(doc.apellidoPaterno || '') ||
      (doc.contrato || '').toUpperCase() === 'VACANTE';
    if (esComodin) {
      horasContratoVacantes += contrato;
      horasAsignadasVacantes += Math.ceil(asigTotal);
      if (docCargas.length > 0) vacantesConCarga++;
      vacantesListado.push({
        codigo: doc.apellidoPaterno || doc.rut,
        glosa: doc.nombres,
        horasContrato: contrato,
        horasAsignadas: Math.ceil(asigTotal)
      });
    }

    // Semáforo cuadratura jornada
    const asigRedondeado = docCargas.length > 0 ? Math.ceil(asigTotal) : 0;
    const contratoRedondeado = Math.round(contrato);
    if (docCargas.length === 0) {
      cuadraturaJornada.sinCarga++;
    } else if (asigRedondeado === contratoRedondeado) {
      cuadraturaJornada.exactos++;
    } else if (asigRedondeado < contratoRedondeado) {
      cuadraturaJornada.subAsignados++;
    } else {
      cuadraturaJornada.sobrecargados++;
    }

    // Cumplimiento Normativo Ley 20.903 y Financiamiento en Cargas
    if (docCargas.length > 0) {
      let planifAsignada = 0;
      docCargas.forEach((c: any) => {
        const finKey = c.financiamiento === 'SEP' ? 'SEP' : c.financiamiento === 'PIE' ? 'PIE' : 'NORMAL';
        finStats[finKey].docentesSet.add(doc.id);
        if (c.tipoCarga === 'LECTIVA') {
          if (!c.esCombinado || !c.grupoCombinado) {
            finStats[finKey].horasLectivasPed += c.horasAllocadas;
          }
        } else {
          finStats[finKey].horasNoLectivasCrono += c.horasAllocadas;
        }
        if (c.tipoCarga === 'NO_LECTIVA' && planificacionIds.has(c.actividadNoLectivaId)) {
          planifAsignada += c.horasAllocadas;
        }
      });
      for (const g in combinados) {
        const maxC = combinados[g].reduce((prev: any, curr: any) =>
          prev.horasAllocadas > curr.horasAllocadas ? prev : curr
        );
        const finKey = maxC.financiamiento === 'SEP' ? 'SEP' : maxC.financiamiento === 'PIE' ? 'PIE' : 'NORMAL';
        finStats[finKey].horasLectivasPed += maxC.horasAllocadas;
      }

      const convProp = convByLectivas.get(Math.round(lectivasPed));
      const maxNoLectProp = convProp ? parseCronoToDecimal(convProp.noLectivasCronologicas) : 0;
      const minPlanifReq =
        Math.floor(Number((maxNoLectProp * (pctPlanExigido / 100) * 100).toFixed(6))) / 100;
      if (lectivasPed > 0 && minPlanifReq > 0 && planifAsignada + 0.0001 < minPlanifReq) {
        normativaResumen.incumplePlanificacion++;
      } else {
        normativaResumen.cumplePlanificacion++;
      }

      const rowJornada = convByJornada.get(contratoRedondeado);
      const maxNoLectJornada = rowJornada ? parseCronoToDecimal(rowJornada.noLectivasCronologicas) : maxNoLectProp;
      if (maxNoLectJornada > 0 && anlCrono > maxNoLectJornada + 0.05) {
        normativaResumen.excedeTopeNoLectivo++;
      } else {
        normativaResumen.cumpleTopeNoLectivo++;
      }
    }

    if (docCargas.length > 0) {
      docentesAsignados++;
      const tipoContrato = (doc.contrato || doc.tipoContrato || 'SIN ESPECIFICAR').trim().toUpperCase();
      if (!contratoStatsMap[tipoContrato]) {
        contratoStatsMap[tipoContrato] = {
          tipoContrato,
          totalConCarga: 0,
          aceptados: 0,
          rechazados: 0,
          pendientes: 0
        };
      }
      contratoStatsMap[tipoContrato].totalConCarga++;
      const estado = (rel as any).estadoAceptacion || 'PENDIENTE';
      if (estado === 'ACEPTADO') {
        contratoStatsMap[tipoContrato].aceptados++;
        totalAceptados++;
      } else if (estado === 'RECHAZADO') {
        contratoStatsMap[tipoContrato].rechazados++;
        totalRechazados++;
      } else {
        contratoStatsMap[tipoContrato].pendientes++;
        totalPendientes++;
      }
    }
  }

  const chartExtra = Object.entries(extraDistribution).map(([name, value]) => ({ name, value }));

  return {
    establecimientoNombre,
    establecimientoBloqueado,
    cuadraturaJornada,
    vacantesResumen: {
      totalVacantes: vacantesListado.length,
      vacantesConCarga,
      horasContratoVacantes: Math.ceil(horasContratoVacantes),
      horasAsignadasVacantes: Math.ceil(horasAsignadasVacantes),
      listado: vacantesListado
    },
    normativaResumen,
    financiamientoResumen: Object.values(finStats).map(f => ({
      fondo: f.fondo,
      horasFicha: Math.round(f.horasFicha * 10) / 10,
      horasLectivasPed: Math.round(f.horasLectivasPed * 10) / 10,
      horasNoLectivasCrono: Math.round(f.horasNoLectivasCrono * 10) / 10,
      docentesConCarga: f.docentesSet.size
    })),
    totalDocentes: rels.length,
    docentesAsignados,
    totalHorasContrato: Math.ceil(totalHorasContrato),
    totalHorasAsignadas: Math.ceil(totalHorasAsignadas),
    horasOciosas: Math.ceil(totalHorasContrato - totalHorasAsignadas),
    totalBaseAsignadas,
    totalJecAsignadas,
    chartExtra,
    subjectProgress,
    resolucionPorContrato: Object.values(contratoStatsMap)
      .sort((a, b) => b.totalConCarga - a.totalConCarga)
      .map(item => ({
        ...item,
        pctAceptados: item.totalConCarga > 0 ? Math.round((item.aceptados / item.totalConCarga) * 1000) / 10 : 0,
        pctRechazados: item.totalConCarga > 0 ? Math.round((item.rechazados / item.totalConCarga) * 1000) / 10 : 0,
        pctPendientes: item.totalConCarga > 0 ? Math.round((item.pendientes / item.totalConCarga) * 1000) / 10 : 0
      })),
    resumenResolucion: {
      totalConCarga: docentesAsignados,
      aceptados: totalAceptados,
      pctAceptados: docentesAsignados > 0 ? Math.round((totalAceptados / docentesAsignados) * 1000) / 10 : 0,
      rechazados: totalRechazados,
      pctRechazados: docentesAsignados > 0 ? Math.round((totalRechazados / docentesAsignados) * 1000) / 10 : 0,
      pendientes: totalPendientes,
      pctPendientes: docentesAsignados > 0 ? Math.round((totalPendientes / docentesAsignados) * 1000) / 10 : 0
    }
  };
}

export async function getGlobalAnalytics() {
  const [configGlobal, actividadesNL, tablaConversion, ests, rels, cargas] = await Promise.all([
    getConfiguracionGlobal(),
    getActividadesNoLectivas(),
    getTablaConversion(),
    getEstablecimientos(),
    prisma.docenteEstablecimiento.findMany({ include: { docente: true } }),
    prisma.cargaHoraria.findMany({
      where: { OR: [{ actividadNoLectivaId: null }, { actividadNoLectivaId: { not: 11 } }] },
      include: { planEstablecimiento: { select: { establecimientoId: true } } }
    })
  ]);

  const convByLectivas = new Map<number, any>();
  for (const row of tablaConversion) {
    convByLectivas.set(row.lectivasPedagogicas, row);
  }

  const relsByEst = new Map<number, any[]>();
  for (const r of rels) {
    let list = relsByEst.get(r.establecimientoId);
    if (!list) {
      list = [];
      relsByEst.set(r.establecimientoId, list);
    }
    list.push(r);
  }

  const cargasByDocente = new Map<any, any[]>();
  for (const c of cargas) {
    const estId = (c as any).planEstablecimiento?.establecimientoId;
    if (estId) {
      const key = `${c.docenteId}_${estId}`;
      let list = cargasByDocente.get(key);
      if (!list) {
        list = [];
        cargasByDocente.set(key, list);
      }
      list.push(c);
    }
  }
  for (const c of cargas) {
    let list = cargasByDocente.get(c.docenteId);
    if (!list) {
      list = [];
      cargasByDocente.set(c.docenteId, list);
    }
    list.push(c);
  }

  const schoolStats = [];
  let totalDocentesComuna = 0;
  let totalHorasComuna = 0;
  let totalDocentesConCargaComuna = 0;
  let totalAceptadosComuna = 0;
  let totalRechazadosComuna = 0;
  let totalPendientesComuna = 0;
  const pctPlanExigido = configGlobal?.porcentajeMinimoPlanificacion ?? 40;
  const planificacionIds = new Set(
    (actividadesNL || []).filter((a: any) => a.esPlanificacion).map((a: any) => a.id)
  );
  const convByJornada = new Map<number, any>();
  for (const row of tablaConversion) {
    convByJornada.set(row.jornadaSemanal, row);
  }
  const cuadraturaJornada = { exactos: 0, subAsignados: 0, sobrecargados: 0, sinCarga: 0 };
  let totalVacantesComuna = 0;
  let vacantesConCargaComuna = 0;
  let horasContratoVacantesComuna = 0;
  let horasAsignadasVacantesComuna = 0;
  const vacantesPorEstablecimiento: any[] = [];
  const normativaResumen = {
    pctExigido: pctPlanExigido,
    cumplePlanificacion: 0,
    incumplePlanificacion: 0,
    cumpleTopeNoLectivo: 0,
    excedeTopeNoLectivo: 0
  };
  const finStats: Record<
    string,
    { fondo: string; horasFicha: number; horasLectivasPed: number; horasNoLectivasCrono: number; docentesSet: Set<number> }
  > = {
    NORMAL: { fondo: 'SUBVENCIÓN GENERAL (NORMAL)', horasFicha: 0, horasLectivasPed: 0, horasNoLectivasCrono: 0, docentesSet: new Set() },
    SEP: { fondo: 'SEP', horasFicha: 0, horasLectivasPed: 0, horasNoLectivasCrono: 0, docentesSet: new Set() },
    PIE: { fondo: 'PIE', horasFicha: 0, horasLectivasPed: 0, horasNoLectivasCrono: 0, docentesSet: new Set() }
  };
  let colegiosCerrados = 0;
  let colegiosEnProceso = 0;
  const contratoStatsGlobalMap: Record<
    string,
    { tipoContrato: string; totalConCarga: number; aceptados: number; rechazados: number; pendientes: number }
  > = {};

  for (const est of ests) {
    const sRels = relsByEst.get(est.esedSec) || [];
    if (sRels.length === 0) continue;

    let estContrato = 0;
    let estAsignado = 0;
    let estDocentesConCarga = 0;
    let estAceptados = 0;
    let estRechazados = 0;
    let estPendientes = 0;
    let estVacantes = 0;
    let estVacantesHorasContrato = 0;
    let estVacantesHorasAsignadas = 0;
    if (est.bloqueado) colegiosCerrados++;
    else colegiosEnProceso++;

    for (const r of sRels) {
      const contrato =
        (r as any).horasContratoEstablecimiento ?? (r.docente.totalDefinitivo || r.docente.totalJornada || r.docente.horasTitular || 0);
      estContrato += contrato;
      totalDocentesComuna++;
      totalHorasComuna += contrato;
      finStats.NORMAL.horasFicha += r.docente.horasContrato || r.docente.horasTitular || 0;
      finStats.SEP.horasFicha += r.docente.horasSep || 0;
      finStats.PIE.horasFicha += r.docente.horasPie || 0;
      const esComodin =
        r.docente.rut?.startsWith('NN-') ||
        /^NN\d+$/i.test(r.docente.apellidoPaterno || '') ||
        (r.docente.contrato || '').toUpperCase() === 'VACANTE';

      const docCargas = cargasByDocente.get(`${r.docente.id}_${est.esedSec}`) || [];
      let lectPed = 0,
        noLect = 0,
        extra = 0;
      const combinadosRpt: Record<string, number[]> = {};
      for (const c of docCargas) {
        if (c.tipoCarga === 'LECTIVA') {
          if (c.esCombinado && c.grupoCombinado) {
            const g = c.grupoCombinado.toUpperCase().trim();
            const asig = c.asignaturaCod || 'GEN';
            const key = `${asig}_${g}`;
            if (!combinadosRpt[key]) combinadosRpt[key] = [];
            combinadosRpt[key].push(c.horasAllocadas);
          } else {
            lectPed += c.horasAllocadas;
          }
        }
        if (c.tipoCarga === 'NO_LECTIVA') noLect += c.horasAllocadas;
        if (c.tipoCarga === 'EXTRACURRICULAR') extra += c.horasAllocadas;
      }
      for (const g in combinadosRpt) {
        lectPed += Math.max(...combinadosRpt[g]);
      }

      const colacion = contrato >= 30 ? 2 : 1;
      let recreoDecimal = 0;
      if (lectPed > 0) {
        const row = convByLectivas.get(lectPed);
        if (row) recreoDecimal = parseCronoToDecimal(row.recreoCronologicas);
      }

      if (lectPed === 0 && noLect === 0 && extra === 0) {
        cuadraturaJornada.sinCarga++;
        if (esComodin) {
          totalVacantesComuna++;
          horasContratoVacantesComuna += contrato;
          estVacantes++;
          estVacantesHorasContrato += contrato;
        }
      }
      if (lectPed > 0 || noLect > 0 || extra > 0) {
        estAsignado += Math.ceil((lectPed * 45) / 60 + recreoDecimal + noLect + extra + colacion);
        estDocentesConCarga++;
        totalDocentesConCargaComuna++;

        const docAsigRedondeado = Math.ceil((lectPed * 45) / 60 + recreoDecimal + noLect + extra + colacion);
        const contratoRedondeado = Math.round(contrato);
        if (docAsigRedondeado === contratoRedondeado) cuadraturaJornada.exactos++;
        else if (docAsigRedondeado < contratoRedondeado) cuadraturaJornada.subAsignados++;
        else cuadraturaJornada.sobrecargados++;

        if (esComodin) {
          totalVacantesComuna++;
          vacantesConCargaComuna++;
          horasContratoVacantesComuna += contrato;
          horasAsignadasVacantesComuna += docAsigRedondeado;
          estVacantes++;
          estVacantesHorasContrato += contrato;
          estVacantesHorasAsignadas += docAsigRedondeado;
        }

        let planifAsignada = 0;
        const combinadosObj: Record<string, any[]> = {};
        for (const c of docCargas) {
          const finKey = c.financiamiento === 'SEP' ? 'SEP' : c.financiamiento === 'PIE' ? 'PIE' : 'NORMAL';
          finStats[finKey].docentesSet.add(r.docente.id);
          if (c.tipoCarga === 'LECTIVA') {
            if (c.esCombinado && c.grupoCombinado) {
              const g = c.grupoCombinado.toUpperCase().trim();
              const asig = c.asignaturaCod || 'GEN';
              const key = `${asig}_${g}`;
              if (!combinadosObj[key]) combinadosObj[key] = [];
              combinadosObj[key].push(c);
            } else {
              finStats[finKey].horasLectivasPed += c.horasAllocadas;
            }
          } else {
            finStats[finKey].horasNoLectivasCrono += c.horasAllocadas;
          }
          if (c.tipoCarga === 'NO_LECTIVA' && planificacionIds.has(c.actividadNoLectivaId)) {
            planifAsignada += c.horasAllocadas;
          }
        }
        for (const g in combinadosObj) {
          const maxC = combinadosObj[g].reduce((prev: any, curr: any) =>
            prev.horasAllocadas > curr.horasAllocadas ? prev : curr
          );
          const finKey = maxC.financiamiento === 'SEP' ? 'SEP' : maxC.financiamiento === 'PIE' ? 'PIE' : 'NORMAL';
          finStats[finKey].horasLectivasPed += maxC.horasAllocadas;
        }

        const convProp = convByLectivas.get(Math.round(lectPed));
        const maxNoLectProp = convProp ? parseCronoToDecimal(convProp.noLectivasCronologicas) : 0;
        const minPlanifReq =
          Math.floor(Number((maxNoLectProp * (pctPlanExigido / 100) * 100).toFixed(6))) / 100;
        if (lectPed > 0 && minPlanifReq > 0 && planifAsignada + 0.0001 < minPlanifReq) {
          normativaResumen.incumplePlanificacion++;
        } else {
          normativaResumen.cumplePlanificacion++;
        }

        const rowJornada = convByJornada.get(contratoRedondeado);
        const maxNoLectJornada = rowJornada ? parseCronoToDecimal(rowJornada.noLectivasCronologicas) : maxNoLectProp;
        if (maxNoLectJornada > 0 && noLect > maxNoLectJornada + 0.05) {
          normativaResumen.excedeTopeNoLectivo++;
        } else {
          normativaResumen.cumpleTopeNoLectivo++;
        }

        const tipoContrato = (r.docente.contrato || r.docente.tipoContrato || 'SIN ESPECIFICAR')
          .trim()
          .toUpperCase();
        if (!contratoStatsGlobalMap[tipoContrato]) {
          contratoStatsGlobalMap[tipoContrato] = {
            tipoContrato,
            totalConCarga: 0,
            aceptados: 0,
            rechazados: 0,
            pendientes: 0
          };
        }
        contratoStatsGlobalMap[tipoContrato].totalConCarga++;

        const estado = (r as any).estadoAceptacion || 'PENDIENTE';
        if (estado === 'ACEPTADO') {
          contratoStatsGlobalMap[tipoContrato].aceptados++;
          totalAceptadosComuna++;
          estAceptados++;
        } else if (estado === 'RECHAZADO') {
          contratoStatsGlobalMap[tipoContrato].rechazados++;
          totalRechazadosComuna++;
          estRechazados++;
        } else {
          contratoStatsGlobalMap[tipoContrato].pendientes++;
          totalPendientesComuna++;
          estPendientes++;
        }
      }
    }

    if (estVacantes > 0) {
      vacantesPorEstablecimiento.push({
        establecimiento: est.esedDescripcion,
        cantidadVacantes: estVacantes,
        horasContrato: Math.ceil(estVacantesHorasContrato),
        horasAsignadas: Math.ceil(estVacantesHorasAsignadas)
      });
    }

    schoolStats.push({
      nombre: est.esedDescripcion,
      contrato: estContrato,
      asignado: estAsignado,
      ociosas: estContrato - estAsignado,
      totalDocentes: sRels.length,
      docentesConCarga: estDocentesConCarga,
      aceptados: estAceptados,
      rechazados: estRechazados,
      pendientes: estPendientes,
      bloqueado: !!est.bloqueado
    });
  }

  schoolStats.sort((a, b) => b.ociosas - a.ociosas);

  const topDeficit = schoolStats.slice(0, 5);
  const topEfficient = schoolStats.slice(-5).reverse();

  return {
    totalDocentesComuna,
    cuadraturaJornada,
    vacantesResumen: {
      totalVacantes: totalVacantesComuna,
      vacantesConCarga: vacantesConCargaComuna,
      horasContratoVacantes: Math.ceil(horasContratoVacantesComuna),
      horasAsignadasVacantes: Math.ceil(horasAsignadasVacantesComuna),
      porEstablecimiento: vacantesPorEstablecimiento.sort((a, b) => b.horasContrato - a.horasContrato)
    },
    normativaResumen,
    financiamientoResumen: Object.values(finStats).map(f => ({
      fondo: f.fondo,
      horasFicha: Math.round(f.horasFicha * 10) / 10,
      horasLectivasPed: Math.round(f.horasLectivasPed * 10) / 10,
      horasNoLectivasCrono: Math.round(f.horasNoLectivasCrono * 10) / 10,
      docentesConCarga: f.docentesSet.size
    })),
    estadoCierreColegios: {
      cerrados: colegiosCerrados,
      enProceso: colegiosEnProceso,
      totalConDotacion: colegiosCerrados + colegiosEnProceso,
      colegiosConRechazos: schoolStats.filter((s: any) => s.rechazados > 0)
    },
    totalHorasComuna,
    topDeficit,
    topEfficient,
    schoolStats,
    resolucionPorContrato: Object.values(contratoStatsGlobalMap)
      .sort((a, b) => b.totalConCarga - a.totalConCarga)
      .map(item => ({
        ...item,
        pctAceptados: item.totalConCarga > 0 ? Math.round((item.aceptados / item.totalConCarga) * 1000) / 10 : 0,
        pctRechazados: item.totalConCarga > 0 ? Math.round((item.rechazados / item.totalConCarga) * 1000) / 10 : 0,
        pctPendientes: item.totalConCarga > 0 ? Math.round((item.pendientes / item.totalConCarga) * 1000) / 10 : 0
      })),
    resumenResolucion: {
      totalConCarga: totalDocentesConCargaComuna,
      aceptados: totalAceptadosComuna,
      pctAceptados:
        totalDocentesConCargaComuna > 0
          ? Math.round((totalAceptadosComuna / totalDocentesConCargaComuna) * 1000) / 10
          : 0,
      rechazados: totalRechazadosComuna,
      pctRechazados:
        totalDocentesConCargaComuna > 0
          ? Math.round((totalRechazadosComuna / totalDocentesConCargaComuna) * 1000) / 10
          : 0,
      pendientes: totalPendientesComuna,
      pctPendientes:
        totalDocentesConCargaComuna > 0
          ? Math.round((totalPendientesComuna / totalDocentesConCargaComuna) * 1000) / 10
          : 0
    }
  };
}

export async function getTodosDetallesPlanEstablecimiento(establecimientoId: number) {
  return await prisma.planEstablecimientoDet.findMany({
    where: { 
      planEstablecimiento: { establecimientoId }
    },
    include: { 
      asignatura: true,
      planEstablecimiento: true
    }
  });
}

export async function sincronizarHorasDecreto(codPlanBase: number) {
  const planBase = await prisma.planEstudioEnc.findUnique({
    where: { codPlan: codPlanBase },
    include: { detalles: true }
  });
  if (!planBase) return { error: 'Plan base no encontrado' };

  const ests = await prisma.establecimiento.findMany();
  const estMap = new Map(ests.map((e: any) => [e.esedSec, e.esJec]));
  
  const eGrados = await prisma.establecimientoGrado.findMany();
  const jecMap = new Map();
  for (const g of eGrados) {
     jecMap.set(`${g.establecimientoId}-${g.tienCod}-${g.grteCod}`, g.esJec);
  }

  let actualizados = 0;
  for (const detBase of planBase.detalles) {
    const childDetails = await prisma.planEstablecimientoDet.findMany({
      where: {
        tienCod: detBase.tienCod,
        grteCod: detBase.grteCod,
        codAsignatura: detBase.codAsignatura,
        esPropio: false
      },
      include: { planEstablecimiento: true }
    });

    for (const cDet of childDetails) {
      const estId = cDet.planEstablecimiento.establecimientoId;
      const key = `${estId}-${cDet.tienCod}-${cDet.grteCod}`;
      const esGradoJec = jecMap.has(key) ? jecMap.get(key) : (estMap.get(estId) || false);
      const nuevasHoras = esGradoJec ? (detBase.horasCJ || 0) : (detBase.horasSJ || 0);
      
      if (cDet.horas !== nuevasHoras) {
        await prisma.planEstablecimientoDet.update({
          where: { id: cDet.id },
          data: { horas: nuevasHoras }
        });
        actualizados++;
      }
    }
  }
  return { success: true, actualizados };
}

// --- USUARIOS ---
export async function getUsuarios() {
  return await prisma.usuario.findMany({
    orderBy: { nombre: 'asc' },
    include: { establecimiento: true }
  });
}

export async function createUsuario(data: any) {
  const rawPass = (data.password && String(data.password).trim()) || generateRandomInitialPassword();
  const hashedPassword = await bcrypt.hash(rawPass, 10);
  const created = await prisma.usuario.create({
    data: {
      email: data.email,
      nombre: data.nombre,
      password: hashedPassword,
      rol: data.rol,
      establecimientoId: data.establecimientoId || null,
      debeCambiarPassword: true
    }
  });
  return { ...created, tempPassword: rawPass };
}

export async function updateUsuario(id: number, data: any) {
  const updateData: any = {
    email: data.email,
    nombre: data.nombre,
    rol: data.rol,
    establecimientoId: data.establecimientoId || null
  };
  if (data.password && String(data.password).trim() && !String(data.password).startsWith('$2')) {
    updateData.password = await bcrypt.hash(String(data.password).trim(), 10);
    updateData.debeCambiarPassword = true;
  }
  return await prisma.usuario.update({
    where: { id },
    data: updateData
  });
}

export async function deleteUsuario(id: number) {
  return await prisma.usuario.delete({
    where: { id }
  });
}

export async function updatePlanBaseDetHoras(detalleId: number, horasCJ: number, horasSJ: number) { return await prisma.planEstudioDet.update({ where: { id: detalleId }, data: { horasCJ, horasSJ } }); }

export async function createOrUpdateDocente(establecimientoId: number, data: { rut: string; nombres: string; apellidoPaterno: string; apellidoMaterno: string; horasTitular: number; contrato: string }) {
  await verificarEstablecimientoNoBloqueado(establecimientoId);
  let doc = await prisma.docente.findUnique({ where: { rut: data.rut } });
  if (!doc) {
    doc = await prisma.docente.create({
      data: {
        rut: data.rut,
        nombres: data.nombres,
        apellidos: `${data.apellidoPaterno} ${data.apellidoMaterno}`.trim(),
        apellidoPaterno: data.apellidoPaterno,
        apellidoMaterno: data.apellidoMaterno,
        horasTitular: data.horasTitular,
        horasContrato: data.horasTitular,
        totalJornada: data.horasTitular,
        contrato: data.contrato
      }
    });
  } else {
    doc = await prisma.docente.update({
      where: { rut: data.rut },
      data: {
        nombres: data.nombres,
        apellidos: `${data.apellidoPaterno} ${data.apellidoMaterno}`.trim(),
        apellidoPaterno: data.apellidoPaterno,
        apellidoMaterno: data.apellidoMaterno,
        horasTitular: data.horasTitular,
        horasContrato: data.horasTitular,
        totalJornada: data.horasTitular,
        contrato: data.contrato
      }
    });
  }
  
  await prisma.docenteEstablecimiento.upsert({
    where: {
      docenteId_establecimientoId: {
        docenteId: doc.id,
        establecimientoId
      }
    },
    update: {},
    create: {
      docenteId: doc.id,
      establecimientoId
    }
  });
  
  return doc;
}

export async function deleteDocente(docenteId: number, establecimientoId: number) {
  await verificarEstablecimientoNoBloqueado(establecimientoId);
  const cargas = await prisma.cargaHoraria.findFirst({
    where: { 
      docenteId,
      planEstablecimiento: { establecimientoId } 
    }
  });
  
  if (cargas) {
    return { error: 'El docente tiene carga horaria asignada en este establecimiento. Debe removerla antes de eliminarlo.' };
  }
  
  await prisma.docenteEstablecimiento.delete({
    where: {
      docenteId_establecimientoId: {
        docenteId,
        establecimientoId
      }
    }
  });
  
  return { success: true };
}

export async function getCargaDocenteUnico(docenteId: number, establecimientoId: number, escenario: string | boolean = 'ESTANDAR') {
  const model = getCargaModel(escenario);
  return await model.findMany({
    where: {
      docenteId,
      planEstablecimiento: { establecimientoId }
    },
    include: {
      asignatura: true,
      actividadNoLectiva: true,
      actividadExtracurricular: true,
      grado: { include: { tipoEnsenanza: true } }
    }
  });
}


export async function resetPassword(id: number) {
  const tempPassword = generateRandomInitialPassword();
  const hash = await bcrypt.hash(tempPassword, 10);
  await prisma.usuario.update({
    where: { id },
    data: { password: hash, debeCambiarPassword: true }
  });
  return { tempPassword };
}

export async function changePassword(id: number, newPass: string) {
  const check = evaluatePasswordStrength(newPass);
  if (!check.valid) {
    throw new Error(check.firstError || 'La contraseña no cumple los requisitos de seguridad.');
  }
  const existing = await prisma.usuario.findUnique({ where: { id }, select: { password: true } });
  if (existing && (await bcrypt.compare(newPass, existing.password))) {
    throw new Error('La nueva contraseña no puede ser igual a la contraseña actual.');
  }
  const hash = await bcrypt.hash(newPass, 10);
  return await prisma.usuario.update({
    where: { id },
    data: { password: hash, debeCambiarPassword: false }
  });
}

export async function changeOwnPassword(currentPass: string, newPass: string) {
  const cookieStore = await cookies();
  const token = cookieStore.get('token')?.value;
  if (!token) throw new Error('Sesión expirada. Vuelve a iniciar sesión.');

  const secret = new TextEncoder().encode(process.env.JWT_SECRET || 'cmds2026_super_secret_key');
  const { payload } = await jose.jwtVerify(token, secret);
  const userId = Number(payload.id);
  if (!userId) throw new Error('Usuario no identificado.');

  const user = await prisma.usuario.findUnique({ where: { id: userId } });
  if (!user) throw new Error('Usuario no encontrado.');

  const validCurrent = await bcrypt.compare(currentPass, user.password);
  if (!validCurrent) {
    throw new Error('La contraseña actual es incorrecta.');
  }

  const check = evaluatePasswordStrength(newPass);
  if (!check.valid) {
    throw new Error(check.firstError || 'La nueva contraseña no cumple los requisitos de seguridad.');
  }
  if (currentPass === newPass) {
    throw new Error('La nueva contraseña debe ser distinta a la actual.');
  }

  const hash = await bcrypt.hash(newPass, 10);
  await prisma.usuario.update({
    where: { id: userId },
    data: { password: hash, debeCambiarPassword: false }
  });
  return { success: true };
}

export async function logoutUsuario() {
  const cookieStore = await cookies();
  cookieStore.delete('token');
}

export async function getCurrentUserFromSession() {
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get('token')?.value;
    if (!token) return null;

    const secret = new TextEncoder().encode(process.env.JWT_SECRET || 'cmds2026_super_secret_key');
    const { payload } = await jose.jwtVerify(token, secret);
    const userId = Number(payload.id);
    if (!userId) return null;

    const user = await prisma.usuario.findUnique({
      where: { id: userId },
      include: { establecimiento: true }
    });
    if (!user) return null;

    const { password, establecimiento, ...safeUser } = user;
    return {
      ...safeUser,
      establecimientoNombre: establecimiento?.esedDescripcion || null,
      establecimientoBloqueado: establecimiento?.bloqueado || false
    };
  } catch {
    return null;
  }
}


export async function getCursosLetra(establecimientoId: number) {
  return await prisma.establecimientoCursoLetra.findMany({
    where: { establecimientoId }
  });
}


export async function updateEspecialidadAsignaturaPropia(
  planPropioId: number,
  codAsignatura: string,
  oldEspecialidad: string | null,
  newEspecialidad: string | null
) {
  await prisma.planEstablecimientoDet.updateMany({
    where: {
      planEstablecimientoId: planPropioId,
      codAsignatura,
      especialidad: oldEspecialidad
    },
    data: {
      especialidad: newEspecialidad
    }
  });
}

export async function crearDocenteComodin(
  establecimientoId: number,
  horasTitular: number,
  glosa?: string,
  contrato: string = 'VACANTE'
) {
  const est = await prisma.establecimiento.findUnique({
    where: { esedSec: establecimientoId }
  });
  const rbdPrefix = est?.esedCod || String(establecimientoId);

  const docentesEst = await prisma.docente.findMany({
    where: {
      establecimientos: { some: { establecimientoId } }
    }
  });

  // Buscar el mayor correlativo NN existente en este establecimiento
  let maxNum = 0;
  docentesEst.forEach(d => {
    const matchApellido = d.apellidoPaterno?.match(/^NN(\d+)$/i);
    if (matchApellido) {
      const n = parseInt(matchApellido[1], 10);
      if (n > maxNum) maxNum = n;
    }
    const matchRut = d.rut?.match(/^NN-[^-]+-(\d+)$/i);
    if (matchRut) {
      const n = parseInt(matchRut[1], 10);
      if (n > maxNum) maxNum = n;
    }
  });

  let nextNum = maxNum + 1;
  let rutComodin = `NN-${rbdPrefix}-${nextNum}`;

  // Asegurar que el RUT no exista globalmente
  while (await prisma.docente.findUnique({ where: { rut: rutComodin } })) {
    nextNum++;
    rutComodin = `NN-${rbdPrefix}-${nextNum}`;
  }

  const codigoNN = `NN${nextNum}`;
  const nombreFinal = glosa && glosa.trim() ? glosa.trim().toUpperCase() : 'POR ASIGNAR';
  const apellidoPaterno = codigoNN;
  const apellidoMaterno = 'VACANTE';

  const doc = await prisma.docente.create({
    data: {
      rut: rutComodin,
      nombres: nombreFinal,
      apellidoPaterno,
      apellidoMaterno,
      apellidos: `${apellidoPaterno} ${apellidoMaterno}`,
      horasTitular,
      contrato
    }
  });

  await prisma.docenteEstablecimiento.create({
    data: {
      docenteId: doc.id,
      establecimientoId
    }
  });

  return doc;
}

export async function reemplazarDocenteComodin(
  docenteComodinId: number,
  establecimientoId: number,
  data: {
    rut: string;
    nombres: string;
    apellidoPaterno: string;
    apellidoMaterno: string;
    horasTitular: number;
    contrato: string;
  }
) {
  const rutClean = data.rut.trim();
  const apellidosFull = `${data.apellidoPaterno} ${data.apellidoMaterno}`.trim();
  const existente = await prisma.docente.findUnique({ where: { rut: rutClean } });

  // Si el docente real ya existe en la BD (ej. trabaja en otro colegio de la CMDS)
  if (existente && existente.id !== docenteComodinId) {
    const relComodin = await prisma.docenteEstablecimiento.findUnique({
      where: {
        docenteId_establecimientoId: {
          docenteId: docenteComodinId,
          establecimientoId
        }
      }
    });

    await prisma.docenteEstablecimiento.upsert({
      where: {
        docenteId_establecimientoId: {
          docenteId: existente.id,
          establecimientoId
        }
      },
      update: {
        observacionCarga: relComodin?.observacionCarga || undefined
      },
      create: {
        docenteId: existente.id,
        establecimientoId,
        observacionCarga: relComodin?.observacionCarga || null
      }
    });

    // Traspasar todas las cargas de este establecimiento del comodín al docente real
    await prisma.cargaHoraria.updateMany({
      where: {
        docenteId: docenteComodinId,
        planEstablecimiento: { establecimientoId }
      },
      data: {
        docenteId: existente.id
      }
    });

    // Eliminar vínculo y registro del comodín
    await prisma.docenteEstablecimiento.deleteMany({
      where: { docenteId: docenteComodinId, establecimientoId }
    });
    const otrosVinculos = await prisma.docenteEstablecimiento.count({
      where: { docenteId: docenteComodinId }
    });
    if (otrosVinculos === 0) {
      await prisma.docente.delete({ where: { id: docenteComodinId } });
    }

    return existente;
  }

  // Si el RUT no existe aún, simplemente actualizamos el registro del comodín con los datos reales
  return await prisma.docente.update({
    where: { id: docenteComodinId },
    data: {
      rut: rutClean,
      nombres: data.nombres.trim().toUpperCase(),
      apellidoPaterno: data.apellidoPaterno.trim().toUpperCase(),
      apellidoMaterno: data.apellidoMaterno.trim().toUpperCase(),
      apellidos: apellidosFull.toUpperCase(),
      horasTitular: data.horasTitular,
      contrato: data.contrato
    }
  });
}

export async function convertirDocenteEnVacante(
  docenteId: number,
  establecimientoId: number,
  glosa?: string,
  desvincularSaliente: boolean = true
) {
  const docSaliente = await prisma.docente.findUnique({
    where: { id: docenteId }
  });
  if (!docSaliente) {
    throw new Error('Docente no encontrado');
  }

  const relSaliente = await prisma.docenteEstablecimiento.findUnique({
    where: {
      docenteId_establecimientoId: {
        docenteId,
        establecimientoId
      }
    }
  });

  const horasVacante =
    docSaliente.totalDefinitivo ||
    docSaliente.totalJornada ||
    docSaliente.horasTitular ||
    44;

  const glosaFinal =
    glosa && glosa.trim()
      ? glosa.trim().toUpperCase()
      : `REEMP. ${docSaliente.apellidoPaterno || docSaliente.nombres}`.trim().toUpperCase();

  // Crear el comodín NN en este establecimiento
  const nuevoComodin = await crearDocenteComodin(
    establecimientoId,
    horasVacante,
    glosaFinal,
    'VACANTE'
  );

  // Copiar observación de carga si existía
  if (relSaliente?.observacionCarga) {
    await prisma.docenteEstablecimiento.update({
      where: {
        docenteId_establecimientoId: {
          docenteId: nuevoComodin.id,
          establecimientoId
        }
      },
      data: {
        observacionCarga: relSaliente.observacionCarga
      }
    });
  }

  // Traspasar toda la carga horaria de este establecimiento al nuevo comodín NN
  await prisma.cargaHoraria.updateMany({
    where: {
      docenteId,
      planEstablecimiento: { establecimientoId }
    },
    data: {
      docenteId: nuevoComodin.id
    }
  });

  // Desvincular al docente saliente de este establecimiento si se solicitó
  if (desvincularSaliente) {
    await prisma.docenteEstablecimiento.deleteMany({
      where: {
        docenteId,
        establecimientoId
      }
    });
  } else if (relSaliente?.observacionCarga) {
    await prisma.docenteEstablecimiento.update({
      where: {
        docenteId_establecimientoId: {
          docenteId,
          establecimientoId
        }
      },
      data: { observacionCarga: null }
    });
  }

  return nuevoComodin;
}

export async function getDatosInicialesAsignacion(establecimientoId: number, escenario: string | boolean = 'ESTANDAR') {
  const esPie6535 = normalizarEscenario(escenario) === 'PIE_6535';
  const [
    docentes,
    grados,
    todasCargas,
    actividadesNLRaw,
    actividadesExt,
    tablaConversion,
    configGlobal,
    estConfig,
    todasAsignaturas,
    todosLosDetalles
  ] = await Promise.all([
    getDocentesEstablecimiento(establecimientoId),
    getGradosEstablecimiento(establecimientoId),
    getCargasEstablecimiento(establecimientoId, escenario),
    getActividadesNoLectivas(),
    getActividadesExtracurriculares(),
    getTablaConversion(),
    getConfiguracionGlobal(),
    getEstablecimientoConfig(establecimientoId),
    getTodasAsignaturas(),
    getTodosDetallesPlanEstablecimiento(establecimientoId)
  ]);

  const actividadesNL = esPie6535 ? actividadesNLRaw : actividadesNLRaw.filter((a: any) => a.id !== 11);

  return {
    docentes,
    grados,
    todasCargas,
    actividadesNL,
    actividadesExt,
    tablaConversion,
    configGlobal,
    estConfig,
    todasAsignaturas,
    todosLosDetalles
  };
}

export async function getDatosPostGuardado(establecimientoId: number, escenario: string | boolean = 'ESTANDAR') {
  const [todasCargas, docentes] = await Promise.all([
    getCargasEstablecimiento(establecimientoId, escenario),
    getDocentesEstablecimiento(establecimientoId)
  ]);
  return { todasCargas, docentes };
}

export async function getDatosSabanaClasica(establecimientoId: number, escenario: string | boolean = 'ESTANDAR') {
  const esPie6535 = normalizarEscenario(escenario) === 'PIE_6535';
  const [
    docentes,
    cargas,
    grados,
    tablaConversion,
    catAnlRaw,
    catExt,
    config
  ] = await Promise.all([
    getDocentesEstablecimiento(establecimientoId),
    getCargasEstablecimiento(establecimientoId, escenario),
    getGradosEstablecimiento(establecimientoId),
    getTablaConversion(),
    getActividadesNoLectivas(),
    getActividadesExtracurriculares(),
    getConfiguracionGlobal()
  ]);
  const catAnl = esPie6535 ? catAnlRaw : catAnlRaw.filter((a: any) => a.id !== 11);

  return {
    docentes,
    cargas,
    grados,
    tablaConversion,
    catAnl,
    catExt,
    config
  };
}

export async function getDatosDocentesPage(establecimientoId: number, escenario: string | boolean = 'ESTANDAR') {
  const esPie6535 = normalizarEscenario(escenario) === 'PIE_6535';
  const [grados, todasAsignaturas, actividadesNLRaw, actividadesExt, docentes, todasCargas, tablaConversion, estConfig] = await Promise.all([
    getGradosEstablecimiento(establecimientoId),
    getTodasAsignaturas(),
    getActividadesNoLectivas(),
    getActividadesExtracurriculares(),
    getDocentesEstablecimiento(establecimientoId),
    getCargasEstablecimiento(establecimientoId, escenario),
    getTablaConversion(),
    getEstablecimientoConfig(establecimientoId)
  ]);
  const actividadesNL = esPie6535 ? actividadesNLRaw : actividadesNLRaw.filter((a: any) => a.id !== 11);

  return { docentes, todasCargas, tablaConversion, estConfig, grados, todasAsignaturas, actividadesNL, actividadesExt };
}

export async function guardarResolucionCargaDocente(
  docenteId: number,
  establecimientoId: number,
  estadoAceptacion: 'PENDIENTE' | 'ACEPTADO' | 'RECHAZADO',
  archivo?: { nombreArchivo: string; mimeType: string; archivoBase64: string } | null
) {
  await verificarEstablecimientoNoBloqueado(establecimientoId);

  const docExistente = await prisma.docenteDocumentoFirmado.findUnique({
    where: {
      docenteId_establecimientoId: { docenteId, establecimientoId }
    },
    select: { nombreArchivo: true }
  });

  if (estadoAceptacion === 'ACEPTADO' || estadoAceptacion === 'RECHAZADO') {
    if (!archivo?.archivoBase64 && !docExistente) {
      return {
        error:
          'Para declarar que el docente ACEPTÓ o RECHAZÓ la propuesta, es obligatorio adjuntar el formulario firmado.'
      };
    }
  }

  if (archivo?.archivoBase64) {
    await prisma.docenteDocumentoFirmado.upsert({
      where: {
        docenteId_establecimientoId: { docenteId, establecimientoId }
      },
      update: {
        nombreArchivo: archivo.nombreArchivo,
        mimeType: archivo.mimeType,
        archivoBase64: archivo.archivoBase64
      },
      create: {
        docenteId,
        establecimientoId,
        nombreArchivo: archivo.nombreArchivo,
        mimeType: archivo.mimeType,
        archivoBase64: archivo.archivoBase64
      }
    });
  } else if (estadoAceptacion === 'PENDIENTE' && docExistente) {
    await prisma.docenteDocumentoFirmado.delete({
      where: {
        docenteId_establecimientoId: { docenteId, establecimientoId }
      }
    });
  }

  const nombreFinal =
    estadoAceptacion === 'PENDIENTE'
      ? null
      : archivo?.nombreArchivo || docExistente?.nombreArchivo || null;

  await prisma.docenteEstablecimiento.update({
    where: {
      docenteId_establecimientoId: { docenteId, establecimientoId }
    },
    data: {
      estadoAceptacion,
      fechaAceptacion: estadoAceptacion === 'PENDIENTE' ? null : new Date(),
      nombreArchivoFirmado: nombreFinal
    }
  });

  return {
    success: true,
    estadoAceptacion,
    nombreArchivoFirmado: nombreFinal,
    fechaAceptacion: estadoAceptacion === 'PENDIENTE' ? null : new Date()
  };
}

export async function updateEstadoSituacionCargaDocente(
  docenteId: number,
  establecimientoId: number,
  estadoSituacionCarga: string
) {
  await verificarEstablecimientoNoBloqueado(establecimientoId);
  return await prisma.docenteEstablecimiento.update({
    where: {
      docenteId_establecimientoId: { docenteId, establecimientoId }
    },
    data: { estadoSituacionCarga }
  });
}

export async function obtenerDocumentoFirmadoDocente(
  docenteId: number,
  establecimientoId: number
) {
  return await prisma.docenteDocumentoFirmado.findUnique({
    where: {
      docenteId_establecimientoId: { docenteId, establecimientoId }
    }
  });
}

export async function getReporteExcedidosPie6535() {
  const [tablaConversion, cargas] = await Promise.all([
    getTablaConversion(),
    prisma.cargaHorariaPie6535.findMany({
      include: {
        docente: { include: { establecimientos: true } },
        actividadExtracurricular: true,
        planEstablecimiento: { include: { establecimiento: true } }
      }
    })
  ]);

  const byDocEst = new Map<string, any>();
  for (const c of cargas) {
    const estId = c.planEstablecimiento?.establecimientoId || 0;
    const key = `${c.docenteId}_${estId}`;
    if (!byDocEst.has(key)) {
      byDocEst.set(key, {
        docente: c.docente,
        estId,
        establecimiento: c.planEstablecimiento?.establecimiento,
        cargas: []
      });
    }
    byDocEst.get(key).cargas.push(c);
  }

  const filas: any[] = [];
  for (const entry of byDocEst.values()) {
    const pieCargas = entry.cargas.filter(
      (c: any) =>
        c.tipoCarga === 'EXTRACURRICULAR' &&
        (c.actividadExtracurricularId === 9 ||
          (c.actividadExtracurricular?.descripcion || '').toUpperCase() === 'HORAS PIE')
    );
    if (pieCargas.length === 0) continue;

    let lectPed = 0;
    const comb: Record<string, number[]> = {};
    let anlSinPie6535 = 0;
    let horasPie6535Guardadas = 0;
    let otrasExtraCrono = 0;

    for (const c of entry.cargas) {
      if (c.tipoCarga === 'LECTIVA') {
        if (c.esCombinado && c.grupoCombinado) {
          const k = `${c.asignaturaCod || 'GEN'}_${c.grupoCombinado.toUpperCase().trim()}`;
          if (!comb[k]) comb[k] = [];
          comb[k].push(c.horasAllocadas);
        } else {
          lectPed += c.horasAllocadas;
        }
      } else if (c.tipoCarga === 'NO_LECTIVA') {
        if (c.actividadNoLectivaId === 11) {
          horasPie6535Guardadas += c.horasAllocadas;
        } else {
          anlSinPie6535 += c.horasAllocadas;
        }
      } else if (c.tipoCarga === 'EXTRACURRICULAR') {
        const isPie =
          c.actividadExtracurricularId === 9 ||
          (c.actividadExtracurricular?.descripcion || '').toUpperCase() === 'HORAS PIE';
        if (!isPie) otrasExtraCrono += c.horasAllocadas;
      }
    }
    for (const k in comb) lectPed += Math.max(...comb[k]);

    const horasPieCrono = pieCargas.reduce((s: number, c: any) => s + c.horasAllocadas, 0);
    const lectCronoAula = (lectPed * 45) / 60;
    const lectCronoTotal = lectCronoAula + horasPieCrono;
    const lectPedConPieExacto = (lectCronoTotal * 60) / 45;

    const rel = entry.docente.establecimientos.find((r: any) => r.establecimientoId === entry.estId);
    const totalJornada =
      rel?.horasContratoEstablecimiento ??
      (entry.docente.totalDefinitivo || entry.docente.totalJornada || entry.docente.horasTitular || 0);
    const horasTitular = rel?.horasContratoEstablecimiento ?? (entry.docente.horasTitular || 0);
    const colacion = totalJornada >= 30 ? 2 : 1;

    const antesTabla = lookupTablaConversionExacta(tablaConversion, lectPed);
    const despuesTabla = lookupTablaConversionExacta(tablaConversion, lectPedConPieExacto);
    const deltaTeoricoPie = Math.max(0, Number((despuesTabla.noLectivasDecimal - antesTabla.noLectivasDecimal).toFixed(2)));

    // Usar las horas 65/35 PIE efectivamente guardadas en la carga actual del docente
    const totalNoLectActual = anlSinPie6535 + horasPie6535Guardadas;
    const totalNuevoExacto = lectCronoTotal + despuesTabla.recreoDecimal + totalNoLectActual + otrasExtraCrono + colacion;
    const totalNuevoRedond = Math.ceil(totalNuevoExacto);

    const excesoSobreJornada = Number(Math.max(0, totalNuevoExacto - totalJornada).toFixed(2));
    const excesoSobreTitular = horasTitular > 0 ? Number(Math.max(0, totalNuevoExacto - horasTitular).toFixed(2)) : 0;

    filas.push({
      estId: entry.estId,
      rbd: entry.establecimiento?.esedCod || '',
      establecimiento: entry.establecimiento?.esedDescripcion || 'Establecimiento',
      rut: entry.docente.rut,
      docente: `${entry.docente.apellidos}, ${entry.docente.nombres}`,
      contrato: entry.docente.contrato || 'N/A',
      horasTitular,
      totalJornada,
      lectPedAula: Number(lectPed.toFixed(2)),
      lectCronoAula: Number(lectCronoAula.toFixed(2)),
      horasPieCrono: Number(horasPieCrono.toFixed(2)),
      lectCronoTotal: Number(lectCronoTotal.toFixed(2)),
      lectPedConPieExacto: Number(lectPedConPieExacto.toFixed(2)),
      recreoNuevo: Number(despuesTabla.recreoDecimal.toFixed(2)),
      noLectBase: Number(anlSinPie6535.toFixed(2)),
      horasPie6535: Number(horasPie6535Guardadas.toFixed(2)),
      deltaTeoricoPie,
      otrasExtraCrono: Number(otrasExtraCrono.toFixed(2)),
      colacion,
      totalNuevoExacto: Number(totalNuevoExacto.toFixed(2)),
      totalNuevoRedond,
      excesoSobreJornada,
      excesoSobreTitular,
      excedeJornada: totalNuevoExacto > totalJornada + 0.01,
      excedeTitular: horasTitular > 0 && totalNuevoExacto > horasTitular + 0.01
    });
  }

  filas.sort((a, b) => b.excesoSobreJornada - a.excesoSobreJornada || a.establecimiento.localeCompare(b.establecimiento));
  return filas;
}




