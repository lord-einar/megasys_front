import { useState } from 'react'
import Swal from 'sweetalert2'
import { visitasAPI } from '../../services/api'

// Grupos de sedes que el cronograma visita siempre el mismo día (ADR 0012).
const MAX_POR_GRUPO = 3

export default function GruposVisita({ tecnico, grupos, onCambio }) {
  const [seleccion, setSeleccion] = useState([])
  const [nombre, setNombre] = useState('')
  const [guardando, setGuardando] = useState(false)

  if (!tecnico) return null
  const propios = grupos.filter(g => g.tecnico_id === tecnico.id)
  const agrupadas = new Set(propios.flatMap(g => g.sedes.map(s => s.id)))
  const libres = tecnico.sedes.filter(s => !agrupadas.has(s.id))

  const alternar = (id) => setSeleccion(sel =>
    sel.includes(id) ? sel.filter(x => x !== id) : sel.length < MAX_POR_GRUPO ? [...sel, id] : sel)

  const crear = async () => {
    setGuardando(true)
    try {
      await visitasAPI.crearGrupo({ sede_ids: seleccion, nombre: nombre.trim() || null })
      setSeleccion([])
      setNombre('')
      onCambio()
    } catch (err) {
      Swal.fire({ title: 'No se pudo crear el grupo', text: err.message, icon: 'error' })
    } finally {
      setGuardando(false)
    }
  }

  const eliminar = async (grupo) => {
    const r = await Swal.fire({
      title: `¿Eliminar "${grupo.nombre}"?`,
      text: 'Sus sedes vuelven a agruparse por cercanía. Las visitas ya generadas no cambian.',
      icon: 'warning',
      showCancelButton: true,
      confirmButtonText: 'Eliminar',
      cancelButtonText: 'Volver'
    })
    if (!r.isConfirmed) return
    try {
      await visitasAPI.eliminarGrupo(grupo.id)
      onCambio()
    } catch (err) {
      Swal.fire({ title: 'Error', text: err.message, icon: 'error' })
    }
  }

  return (
    <div className="card-base p-4 space-y-4">
      <div>
        <h2 className="text-lg font-bold text-surface-900">Grupos de sedes de {tecnico.nombre}</h2>
        <p className="text-sm text-surface-600">
          Las sedes de un grupo se visitan siempre el mismo día, en un día propio. Las demás se agrupan solas por cercanía.
          Los cambios se ven en la propuesta; las visitas ya generadas no cambian.
        </p>
      </div>

      {propios.length === 0 ? (
        <p className="text-sm text-surface-500">Sin grupos: todas sus sedes se agrupan por cercanía.</p>
      ) : (
        <ul className="divide-y divide-surface-100 border border-surface-200 rounded-md">
          {propios.map(g => (
            <li key={g.id} className="px-3 py-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
              <span className="font-semibold text-surface-900">{g.nombre}</span>
              <span className="text-surface-600">{g.sedes.map(s => s.nombre_sede).join(' · ')}</span>
              {g.distancia_km !== null && (
                <span className={`text-xs ${g.distancia_km > 5 ? 'text-amber-700' : 'text-surface-500'}`}>
                  hasta {g.distancia_km} km entre sí
                </span>
              )}
              <span className="flex-1" />
              <button className="text-xs font-semibold text-red-600 hover:underline" onClick={() => eliminar(g)}>Eliminar</button>
            </li>
          ))}
        </ul>
      )}

      {libres.length >= 2 && (
        <div className="space-y-3">
          <p className="text-sm font-semibold text-surface-800">
            Nuevo grupo <span className="font-normal text-surface-500">(elegí 2 o {MAX_POR_GRUPO} sedes)</span>
          </p>
          <div className="flex flex-wrap gap-2">
            {libres.map(s => {
              const elegida = seleccion.includes(s.id)
              const bloqueada = !elegida && seleccion.length >= MAX_POR_GRUPO
              return (
                <label
                  key={s.id}
                  // relative: el checkbox sr-only (absolute) queda dentro de la etiqueta; sin esto se
                  // ubica respecto de la página y al enfocarlo el navegador desplaza todo el layout
                  className={`relative px-3 py-1.5 rounded-md border text-sm cursor-pointer select-none transition-colors ${elegida
                    ? 'bg-primary-50 border-primary-300 text-primary-800'
                    : bloqueada ? 'border-surface-200 text-surface-400 cursor-not-allowed' : 'border-surface-200 text-surface-700 hover:bg-surface-50'}`}
                >
                  <input type="checkbox" className="sr-only" checked={elegida} disabled={bloqueada} onChange={() => alternar(s.id)} />
                  {s.nombre_sede}
                </label>
              )
            })}
          </div>
          <div className="flex flex-wrap items-end gap-3">
            <div className="min-w-56">
              <label className="label-base" htmlFor="grupo-nombre">Nombre (opcional)</label>
              <input id="grupo-nombre" className="input-base" value={nombre} maxLength={100}
                placeholder="Se arma con las sedes" onChange={e => setNombre(e.target.value)} />
            </div>
            <button className="btn-primary" onClick={crear} disabled={guardando || seleccion.length < 2}>
              {guardando ? 'Guardando…' : 'Crear grupo'}
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
