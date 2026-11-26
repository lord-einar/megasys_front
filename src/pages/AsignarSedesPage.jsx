import { useState, useEffect } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import Swal from 'sweetalert2'
import { sedesAPI, personalAPI } from '../services/api'
import { useAuth } from '../contexts/AuthContext'
import { esRolTecnico, ROLES_TECNICOS } from '../utils/responsableSedePolicy'

// Sedes de las que un técnico es responsable (sede_asignaciones, ADR 0011): define
// qué visitas ve y los casos CRM de su selector. No es dónde trabaja la persona
// (eso se edita en la ficha, "Editar"). Cada sede tiene un solo responsable.
export default function AsignarSedesPage() {
  const { id } = useParams()
  const navigate = useNavigate()

  const [personal, setPersonal] = useState(null)
  const [sedes, setSedes] = useState([])
  const [sedesAsignadas, setSedesAsignadas] = useState([])
  const [selectedSedes, setSelectedSedes] = useState([])
  // sedeId → nombre del técnico responsable actual (si no es esta persona)
  const [responsableDe, setResponsableDe] = useState({})
  const [loading, setLoading] = useState(true)
  const [enviando, setEnviando] = useState(false)
  const [error, setError] = useState(null)
  const [success, setSuccess] = useState(false)
  // El rol sale de la sesión: /auth/me no lo calcula (no pasa por el middleware de roles)
  const { user: currentUser } = useAuth()

  useEffect(() => {
    cargarDatos()
  }, [id])

  const cargarDatos = async () => {
    try {
      setLoading(true)
      setError(null)

      const personalResponse = await personalAPI.getById(id)
      const personalData = personalResponse?.data || personalResponse
      setPersonal(personalData)

      const sedesResponse = await sedesAPI.list({ limit: 100 })
      const sedesData = sedesResponse?.data?.data || sedesResponse?.data || []
      setSedes(Array.isArray(sedesData) ? sedesData : [])

      const asignacionesResponse = await sedesAPI.getSedesAsignadas(id)
      const asignacionesData = asignacionesResponse?.data || asignacionesResponse || []
      const sedesIds = Array.isArray(asignacionesData) ? asignacionesData.map(a => a.sede_id) : []
      setSedesAsignadas(sedesIds)
      setSelectedSedes(sedesIds)

      const responsables = (await sedesAPI.getResponsables())?.data || []
      const mapa = {}
      for (const t of responsables) {
        if (t.id === id) continue
        for (const s of t.sedes) mapa[s.id] = `${t.nombre} ${t.apellido}`
      }
      setResponsableDe(mapa)
    } catch (err) {
      setError(err.message || 'Error al cargar los datos')
      console.error('Error cargando datos:', err)
    } finally {
      setLoading(false)
    }
  }

  const handleToggleSede = (sedeId) => {
    setSelectedSedes(prev =>
      prev.includes(sedeId)
        ? prev.filter(sid => sid !== sedeId)
        : [...prev, sedeId]
    )
  }

  const handleGuardar = async (e) => {
    e.preventDefault()

    const sedesToRemove = sedesAsignadas.filter(sid => !selectedSedes.includes(sid))
    const sedesToAdd = selectedSedes.filter(sid => !sedesAsignadas.includes(sid))

    // Tomar una sede de otro técnico se la saca a él: confirmar antes
    const quitadas = sedesToAdd.filter(sid => responsableDe[sid])
    if (quitadas.length > 0) {
      const lista = quitadas
        .map(sid => `<li><b>${sedes.find(s => s.id === sid)?.nombre_sede}</b> (hoy a cargo de ${responsableDe[sid]})</li>`)
        .join('')
      const r = await Swal.fire({
        title: '¿Cambiar el responsable?',
        html: `<p>Cada sede tiene un solo técnico responsable. Estas sedes dejan de estar a cargo de su técnico actual:</p><ul style="text-align:left;margin-top:8px">${lista}</ul>`,
        icon: 'warning',
        showCancelButton: true,
        confirmButtonText: 'Sí, cambiar',
        cancelButtonText: 'Volver'
      })
      if (!r.isConfirmed) return
    }

    try {
      setEnviando(true)
      setError(null)
      setSuccess(false)

      for (const sedeId of sedesToRemove) {
        await sedesAPI.desasignarTecnico(sedeId, id)
      }
      for (const sedeId of sedesToAdd) {
        await sedesAPI.asignarTecnico(sedeId, {
          personal_id: id,
          notas: 'Asignado a través de Personal'
        })
      }

      setSuccess(true)
      setSedesAsignadas(selectedSedes)
      setTimeout(() => navigate(`/personal/${id}`), 2000)
    } catch (err) {
      setError(err.message || 'Error al guardar las asignaciones')
      console.error('Error guardando asignaciones:', err)
    } finally {
      setEnviando(false)
    }
  }

  const volver = (
    <button
      onClick={() => navigate(`/personal/${id}`)}
      className="mb-6 px-4 py-2 text-blue-600 hover:text-blue-800 font-medium flex items-center gap-2"
    >
      ← Volver{personal ? ` a ${personal.nombre} ${personal.apellido}` : ''}
    </button>
  )

  if (currentUser && currentUser.role !== 'super_admin') {
    return (
      <div className="p-6 bg-gray-50 min-h-screen">
        <div className="max-w-4xl mx-auto">
          {volver}
          <div className="p-6 bg-red-50 border-l-4 border-red-600 rounded-lg">
            <p className="text-red-800 font-medium">Acceso Denegado</p>
            <p className="text-red-600 text-sm mt-1">
              Solo los administradores de infraestructura pueden asignar sedes a cargo
            </p>
          </div>
        </div>
      </div>
    )
  }

  if (loading) {
    return (
      <div className="p-6 bg-gray-50 min-h-screen flex items-center justify-center">
        <div className="text-center">
          <div className="inline-block animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
          <p className="mt-4 text-gray-600">Cargando datos...</p>
        </div>
      </div>
    )
  }

  if (!personal) {
    return (
      <div className="p-6 bg-gray-50 min-h-screen">
        <div className="max-w-4xl mx-auto">
          {volver}
          <div className="text-center py-12">
            <p className="text-gray-500 text-lg">No se encontró el personal</p>
          </div>
        </div>
      </div>
    )
  }

  // Solo un técnico puede quedar a cargo de sedes (el backend también lo exige)
  if (!esRolTecnico(personal.rol?.nombre) && sedesAsignadas.length === 0) {
    return (
      <div className="p-6 bg-gray-50 min-h-screen">
        <div className="max-w-4xl mx-auto">
          {volver}
          <div className="p-6 bg-amber-50 border-l-4 border-amber-500 rounded-lg space-y-2">
            <p className="text-amber-900 font-medium">
              {personal.nombre} {personal.apellido} no es técnico (rol: {personal.rol?.nombre || 'sin rol'})
            </p>
            <p className="text-amber-800 text-sm">
              Esta pantalla define de qué sedes es responsable un técnico ({ROLES_TECNICOS.join(', ')}).
              Para cambiar en qué sede trabaja una persona, usá <b>Editar</b> en su ficha.
            </p>
          </div>
        </div>
      </div>
    )
  }

  const sinCambios = selectedSedes.length === sedesAsignadas.length &&
    selectedSedes.every(sid => sedesAsignadas.includes(sid))

  return (
    <div className="p-6 bg-gray-50 min-h-screen">
      <div className="max-w-4xl mx-auto">
        {volver}

        <div className="bg-white rounded-lg shadow-lg overflow-hidden">
          <div className="bg-gradient-to-r from-blue-500 to-blue-600 p-8 text-white">
            <h1 className="text-3xl font-bold">Sedes a cargo</h1>
            <p className="text-blue-100 text-lg mt-2">
              {personal.nombre} {personal.apellido}
            </p>
          </div>

          <div className="p-8">
            <div className="mb-6 p-4 bg-surface-50 border border-surface-200 rounded-lg text-sm text-surface-700">
              Sedes de las que es <b>técnico responsable</b>: define qué visitas ve en el calendario y los casos CRM de su selector.
              Cada sede tiene un solo responsable. Para cambiar dónde trabaja, usá <b>Editar</b> en la ficha.
            </div>

            {!esRolTecnico(personal.rol?.nombre) && (
              <div className="mb-6 p-4 bg-amber-50 border border-amber-200 rounded-lg text-sm text-amber-800">
                {personal.nombre} no tiene rol de técnico (rol: {personal.rol?.nombre || 'sin rol'}).
                Podés quitarle las sedes, pero no sumarle nuevas.
              </div>
            )}

            {error && (
              <div className="mb-6 p-4 bg-red-50 border border-red-200 rounded-lg">
                <p className="text-red-800 font-medium">Error</p>
                <p className="text-red-600 text-sm mt-1">{error}</p>
              </div>
            )}

            {success && (
              <div className="mb-6 p-4 bg-green-50 border border-green-200 rounded-lg">
                <p className="text-green-800 font-medium">¡Éxito!</p>
                <p className="text-green-600 text-sm mt-1">Sedes a cargo guardadas. Redirigiendo...</p>
              </div>
            )}

            <div className="mb-8">
              <h2 className="text-xl font-bold text-gray-900 mb-4">Elegí las sedes a cargo</h2>

              {sedes.length === 0 ? (
                <div className="text-center py-8 text-gray-500">No hay sedes disponibles</div>
              ) : (
                <div className="space-y-2">
                  {sedes.map(sede => {
                    const elegida = selectedSedes.includes(sede.id)
                    const bloqueada = !elegida && !esRolTecnico(personal.rol?.nombre)
                    return (
                      <label
                        key={sede.id}
                        className={`flex items-center p-4 border border-gray-200 rounded-lg transition-colors ${bloqueada ? 'opacity-60 cursor-not-allowed' : 'hover:bg-gray-50 cursor-pointer'}`}
                      >
                        <input
                          type="checkbox"
                          checked={elegida}
                          onChange={() => handleToggleSede(sede.id)}
                          disabled={enviando || bloqueada}
                          className="w-5 h-5 text-blue-600 rounded focus:ring-2 focus:ring-blue-500 cursor-pointer"
                        />
                        <div className="ml-4 flex-1">
                          <p className="font-semibold text-gray-900">{sede.nombre_sede}</p>
                          <p className="text-sm text-gray-600">{sede.direccion}, {sede.localidad}</p>
                        </div>
                        {responsableDe[sede.id] && !elegida && (
                          <span className="mr-3 text-xs text-surface-500">A cargo de {responsableDe[sede.id]}</span>
                        )}
                        {responsableDe[sede.id] && elegida && !sedesAsignadas.includes(sede.id) && (
                          <span className="mr-3 text-xs font-semibold text-amber-700">Se la quita a {responsableDe[sede.id]}</span>
                        )}
                        <span className={`px-3 py-1 rounded-full text-sm font-medium ${elegida ? 'bg-blue-100 text-blue-800' : 'bg-gray-100 text-gray-600'}`}>
                          {elegida ? '✓ A cargo' : 'No'}
                        </span>
                      </label>
                    )
                  })}
                </div>
              )}
            </div>

            <div className="mb-8 p-4 bg-blue-50 border border-blue-200 rounded-lg">
              <p className="text-blue-900 font-medium">
                Sedes a cargo: <span className="text-lg font-bold">{selectedSedes.length}</span>
              </p>
            </div>

            <div className="flex gap-4 pt-4 border-t">
              <button
                type="button"
                onClick={handleGuardar}
                disabled={enviando || sinCambios}
                className="flex-1 px-6 py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors font-semibold disabled:bg-gray-400 disabled:cursor-not-allowed"
              >
                {enviando ? 'Guardando...' : 'Guardar'}
              </button>
              <button
                type="button"
                onClick={() => navigate(`/personal/${id}`)}
                disabled={enviando}
                className="flex-1 px-6 py-3 bg-gray-300 text-gray-700 rounded-lg hover:bg-gray-400 transition-colors font-semibold disabled:cursor-not-allowed"
              >
                Cancelar
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
