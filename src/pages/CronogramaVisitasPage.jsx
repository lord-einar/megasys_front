import { useCallback, useEffect, useMemo, useState } from 'react'
import Swal from 'sweetalert2'
import { visitasAPI } from '../services/api'
import { parseLocalDate, getLocalDateString } from '../utils/dateUtils'
import GruposVisita from '../components/visitas/GruposVisita'

// Cronograma de visitas programadas (ADR 0012): propuesta, generación y ausencias.
const DIAS = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb']
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']

const primerDiaMesSiguiente = () => {
  const hoy = new Date()
  return getLocalDateString(new Date(hoy.getFullYear(), hoy.getMonth() + 1, 1))
}
const finDeMesMas = (desde, meses) => {
  const d = parseLocalDate(desde)
  return getLocalDateString(new Date(d.getFullYear(), d.getMonth() + meses, 0))
}
const fechaCorta = (texto) => {
  const d = parseLocalDate(texto)
  return `${DIAS[d.getDay()]} ${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`
}
const datos = (respuesta) => respuesta?.data ?? respuesta

export default function CronogramaVisitasPage() {
  const [desde, setDesde] = useState(primerDiaMesSiguiente)
  const [hasta, setHasta] = useState(() => finDeMesMas(primerDiaMesSiguiente(), 3))
  const [propuesta, setPropuesta] = useState(null)
  const [cargando, setCargando] = useState(false)
  const [generando, setGenerando] = useState(false)
  const [limpiando, setLimpiando] = useState(false)
  const [error, setError] = useState(null)
  const [tecnicoActivo, setTecnicoActivo] = useState(null)
  const [ausencias, setAusencias] = useState([])
  const [grupos, setGrupos] = useState([])

  const cargarPropuesta = useCallback(async () => {
    setCargando(true)
    setError(null)
    try {
      const p = datos(await visitasAPI.getCronogramaPropuesta(desde, hasta))
      setPropuesta(p)
      setTecnicoActivo(actual => (p.tecnicos.some(t => t.id === actual) ? actual : p.tecnicos[0]?.id ?? null))
    } catch (err) {
      setError(err.message || 'No se pudo armar la propuesta')
    } finally {
      setCargando(false)
    }
  }, [desde, hasta])

  const cargarAusencias = useCallback(async () => {
    try {
      setAusencias(datos(await visitasAPI.getAusencias(getLocalDateString())) || [])
    } catch (err) {
      console.error('Error cargando ausencias:', err)
    }
  }, [])

  const cargarGrupos = useCallback(async () => {
    try {
      setGrupos(datos(await visitasAPI.getGrupos()) || [])
    } catch (err) {
      console.error('Error cargando grupos:', err)
    }
  }, [])

  // Carga inicial; después la propuesta se recalcula con el botón
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { cargarPropuesta(); cargarAusencias(); cargarGrupos() }, [])

  const visitasPorTecnico = useMemo(() => {
    const mapa = {}
    for (const v of propuesta?.visitas || []) (mapa[v.tecnico_id] ??= []).push(v)
    return mapa
  }, [propuesta])

  const meses = useMemo(() => {
    // { 'YYYY-MM': { 'YYYY-MM-DD': [sede] } } del técnico activo
    const porMes = {}
    for (const v of visitasPorTecnico[tecnicoActivo] || []) {
      const mes = v.fecha.slice(0, 7)
      ;((porMes[mes] ??= {})[v.fecha] ??= []).push(v.sede_nombre)
    }
    return porMes
  }, [visitasPorTecnico, tecnicoActivo])

  const generar = async () => {
    const total = propuesta?.visitas.length || 0
    const confirmacion = await Swal.fire({
      title: `¿Generar ${total} visitas?`,
      html: `Se crean como <b>visitas programadas</b> del ${fechaCorta(desde)} al ${fechaCorta(hasta)}.<br/>`
        + 'El día anterior a cada una se avisa por mail al responsable de la sede.',
      icon: 'question',
      showCancelButton: true,
      confirmButtonText: 'Generar',
      cancelButtonText: 'Cancelar'
    })
    if (!confirmacion.isConfirmed) return

    setGenerando(true)
    try {
      const r = datos(await visitasAPI.generarCronograma(desde, hasta))
      await Swal.fire({ title: 'Cronograma generado', text: `Se crearon ${r.creadas} visitas.`, icon: 'success' })
      await cargarPropuesta()
    } catch (err) {
      Swal.fire({ title: 'Error', text: err.message || 'No se pudo generar el cronograma', icon: 'error' })
    } finally {
      setGenerando(false)
    }
  }

  const limpiar = async () => {
    const total = propuesta?.limpiables || 0
    const confirmacion = await Swal.fire({
      title: `¿Borrar ${total} visitas del cronograma?`,
      html: `Se borran las visitas que generó el cronograma del ${fechaCorta(desde)} al ${fechaCorta(hasta)}, desde mañana.<br/>`
        + 'Se quedan las realizadas, las que ya avisaron a la sede y las cargadas o editadas a mano. No se manda ningún mail.<br/>'
        + 'Después podés ajustar grupos o ausencias y volver a generar.',
      icon: 'warning',
      showCancelButton: true,
      confirmButtonText: 'Borrar',
      cancelButtonText: 'Volver'
    })
    if (!confirmacion.isConfirmed) return

    setLimpiando(true)
    try {
      const r = datos(await visitasAPI.limpiarCronograma(desde, hasta))
      await Swal.fire({ title: 'Cronograma limpiado', text: `Se borraron ${r.borradas} visitas.`, icon: 'success' })
      await cargarPropuesta()
    } catch (err) {
      Swal.fire({ title: 'Error', text: err.message || 'No se pudo limpiar el cronograma', icon: 'error' })
    } finally {
      setLimpiando(false)
    }
  }

  const tecnicos = propuesta?.tecnicos || []

  return (
    <div className="p-4 sm:p-6 space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold text-surface-900">Cronograma de visitas</h1>
        <p className="text-surface-600 mt-1 text-sm">
          Dos visitas por mes a cada sede, en los días de campo de cada técnico. Los grupos que armes se visitan juntos; el resto de
          las sedes cercanas se agrupa solo y las alejadas van solas. No se programa en feriados ni en ausencias.
        </p>
      </div>

      {/* Período */}
      <div className="card-base p-4 flex flex-wrap items-end gap-3">
        <div>
          <label className="label-base" htmlFor="cron-desde">Desde</label>
          <input id="cron-desde" type="date" className="input-base" value={desde} onChange={e => setDesde(e.target.value)} />
        </div>
        <div>
          <label className="label-base" htmlFor="cron-hasta">Hasta</label>
          <input id="cron-hasta" type="date" className="input-base" value={hasta} onChange={e => setHasta(e.target.value)} />
        </div>
        <button className="btn-secondary" onClick={cargarPropuesta} disabled={cargando}>
          {cargando ? 'Calculando…' : 'Ver propuesta'}
        </button>
        <div className="flex-1" />
        {propuesta?.limpiables > 0 && (
          <button
            className="px-4 py-2 rounded-md border border-red-300 text-red-700 text-sm font-semibold hover:bg-red-50 disabled:opacity-50"
            onClick={limpiar}
            disabled={limpiando || generando || cargando}
            title="Borra las visitas generadas por el cronograma en este período para volver a generarlo"
          >
            {limpiando ? 'Borrando…' : `Limpiar ${propuesta.limpiables} generadas`}
          </button>
        )}
        <button
          className="btn-primary"
          onClick={generar}
          disabled={generando || limpiando || cargando || !propuesta || propuesta.visitas.length === 0}
        >
          {generando ? 'Generando…' : `Generar ${propuesta?.visitas.length ?? 0} visitas`}
        </button>
      </div>

      {error && <div className="p-3 rounded-md bg-red-50 border border-red-200 text-red-700 text-sm">{error}</div>}

      {propuesta && (
        <>
          {propuesta.avisos.length > 0 && (
            <div className="p-3 rounded-md bg-amber-50 border border-amber-200 text-amber-800 text-sm space-y-1">
              {propuesta.avisos.map(a => <p key={a}>{a}</p>)}
            </div>
          )}
          {propuesta.visitas.length === 0 && !cargando && (
            <div className="p-3 rounded-md bg-surface-50 border border-surface-200 text-surface-700 text-sm">
              No hay visitas nuevas para programar: las sedes ya tienen sus visitas en este período.
            </div>
          )}
          {propuesta.feriados.length > 0 && (
            <p className="text-xs text-surface-500">
              Sin visitas: {propuesta.feriados.map(fechaCorta).join(' · ')}
            </p>
          )}

          {/* Técnicos */}
          <div className="flex flex-wrap gap-2" role="tablist">
            {tecnicos.map(t => (
              <button
                key={t.id}
                role="tab"
                aria-selected={t.id === tecnicoActivo}
                onClick={() => setTecnicoActivo(t.id)}
                className={`px-3 py-2 rounded-md border text-sm text-left transition-colors ${t.id === tecnicoActivo
                  ? 'bg-primary-50 border-primary-300 text-primary-800'
                  : 'bg-white border-surface-200 text-surface-700 hover:bg-surface-50'}`}
              >
                <span className="font-semibold">{t.nombre} {t.apellido}</span>
                <span className="block text-xs opacity-80">
                  {t.diasSemana.map(d => DIAS[d]).join(', ')} · {t.sedes.length} sedes · {(visitasPorTecnico[t.id] || []).length} visitas
                </span>
              </button>
            ))}
          </div>

          {/* Días del técnico, por mes */}
          <div className="grid gap-4 lg:grid-cols-3">
            {Object.entries(meses).sort().map(([mes, dias]) => (
              <div key={mes} className="card-base overflow-hidden">
                <div className="px-4 py-2 bg-surface-50 border-b border-surface-200 font-semibold text-surface-800 capitalize">
                  {MESES[Number(mes.slice(5)) - 1]} {mes.slice(0, 4)}
                </div>
                <ul className="divide-y divide-surface-100">
                  {Object.entries(dias).sort().map(([fecha, sedes]) => (
                    <li key={fecha} className="px-4 py-2 flex gap-3 text-sm">
                      <span className="w-20 shrink-0 whitespace-nowrap font-mono text-surface-500">{fechaCorta(fecha)}</span>
                      <span className="text-surface-900">{sedes.join(' · ')}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>

          <GruposVisita
            tecnico={tecnicos.find(t => t.id === tecnicoActivo)}
            grupos={grupos}
            onCambio={() => { cargarGrupos(); cargarPropuesta() }}
          />
        </>
      )}

      <AusenciasTecnicos tecnicos={tecnicos} ausencias={ausencias} onCambio={() => { cargarAusencias(); cargarPropuesta() }} />
    </div>
  )
}

function AusenciasTecnicos({ tecnicos, ausencias, onCambio }) {
  const [form, setForm] = useState({ personal_id: '', fecha_desde: '', fecha_hasta: '', motivo: 'Vacaciones' })
  const [guardando, setGuardando] = useState(false)
  const set = (campo) => (e) => setForm(f => ({ ...f, [campo]: e.target.value }))

  const guardar = async (e) => {
    e.preventDefault()
    const tecnico = tecnicos.find(t => t.id === form.personal_id)
    const confirmacion = await Swal.fire({
      title: 'Registrar ausencia',
      html: `${tecnico?.nombre} ${tecnico?.apellido}: del ${fechaCorta(form.fecha_desde)} al ${fechaCorta(form.fecha_hasta)}.<br/>`
        + 'Se <b>cancelan</b> sus visitas de esos días y se avisa por mail a cada sede.',
      icon: 'warning',
      showCancelButton: true,
      confirmButtonText: 'Registrar',
      cancelButtonText: 'Volver'
    })
    if (!confirmacion.isConfirmed) return

    setGuardando(true)
    try {
      const r = datos(await visitasAPI.crearAusencia(form))
      Swal.fire({ title: 'Ausencia registrada', text: `Visitas canceladas: ${r.visitasCanceladas}`, icon: 'success' })
      setForm(f => ({ ...f, fecha_desde: '', fecha_hasta: '' }))
      onCambio()
    } catch (err) {
      Swal.fire({ title: 'Error', text: err.message || 'No se pudo registrar la ausencia', icon: 'error' })
    } finally {
      setGuardando(false)
    }
  }

  const eliminar = async (ausencia) => {
    const confirmacion = await Swal.fire({
      title: '¿Eliminar la ausencia?',
      text: 'Las visitas que ya se cancelaron no se restauran: si hace falta, volvé a generar el cronograma.',
      icon: 'warning',
      showCancelButton: true,
      confirmButtonText: 'Eliminar',
      cancelButtonText: 'Volver'
    })
    if (!confirmacion.isConfirmed) return
    try {
      await visitasAPI.eliminarAusencia(ausencia.id)
      onCambio()
    } catch (err) {
      Swal.fire({ title: 'Error', text: err.message || 'No se pudo eliminar', icon: 'error' })
    }
  }

  return (
    <div className="card-base p-4 space-y-4">
      <div>
        <h2 className="text-lg font-bold text-surface-900">Vacaciones y ausencias</h2>
        <p className="text-sm text-surface-600">
          El cronograma no programa visitas en esos días. Si ya estaban programadas, se cancelan.
        </p>
      </div>

      <form onSubmit={guardar} className="flex flex-wrap items-end gap-3">
        <div className="min-w-48">
          <label className="label-base" htmlFor="aus-tecnico">Técnico</label>
          <select id="aus-tecnico" className="input-base" value={form.personal_id} onChange={set('personal_id')} required>
            <option value="">Elegir…</option>
            {tecnicos.map(t => <option key={t.id} value={t.id}>{t.nombre} {t.apellido}</option>)}
          </select>
        </div>
        <div>
          <label className="label-base" htmlFor="aus-desde">Desde</label>
          <input id="aus-desde" type="date" className="input-base" value={form.fecha_desde} onChange={set('fecha_desde')} required />
        </div>
        <div>
          <label className="label-base" htmlFor="aus-hasta">Hasta</label>
          <input id="aus-hasta" type="date" className="input-base" value={form.fecha_hasta} min={form.fecha_desde} onChange={set('fecha_hasta')} required />
        </div>
        <div className="min-w-40">
          <label className="label-base" htmlFor="aus-motivo">Motivo</label>
          <input id="aus-motivo" className="input-base" value={form.motivo} onChange={set('motivo')} maxLength={255} />
        </div>
        <button type="submit" className="btn-primary" disabled={guardando}>{guardando ? 'Guardando…' : 'Registrar'}</button>
      </form>

      {ausencias.length === 0 ? (
        <p className="text-sm text-surface-500">No hay ausencias cargadas desde hoy en adelante.</p>
      ) : (
        <ul className="divide-y divide-surface-100 border border-surface-200 rounded-md">
          {ausencias.map(a => (
            <li key={a.id} className="px-3 py-2 flex items-center gap-3 text-sm">
              <span className="font-semibold text-surface-900">{a.personal?.nombre} {a.personal?.apellido}</span>
              <span className="text-surface-600">{fechaCorta(a.fecha_desde)} → {fechaCorta(a.fecha_hasta)}</span>
              <span className="text-surface-500">{a.motivo}</span>
              <span className="flex-1" />
              <button className="text-xs font-semibold text-red-600 hover:underline" onClick={() => eliminar(a)}>Eliminar</button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
