import { useState, useEffect } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { personalAPI, asignacionesAPI } from '../services/api'
import { usePermissions } from '../hooks/usePermissions'
import HistorialEquipos from '../components/solicitudesCompra/HistorialEquipos'
import { CATEGORIA_TIPO_LABELS, categoriaTipoDeArticulo } from '../utils/tipoEquipo'
import { aFecha } from '../utils/dateUtils'
import { esRolTecnico } from '../utils/responsableSedePolicy'

export default function PersonalDetailPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const [personal, setPersonal] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [activeTab, setActiveTab] = useState('general')
  const [asignaciones, setAsignaciones] = useState([])
  // Celulares y notebooks: los equipos que acompañan a la persona
  const equiposPersonales = asignaciones.filter(a =>
    ['celular', 'notebook'].includes(categoriaTipoDeArticulo(a.inventario?.tipoArticulo?.nombre))
  )
  const [editandoFechaId, setEditandoFechaId] = useState(null)
  const [nuevaFecha, setNuevaFecha] = useState('')
  const { canUpdate, isSuperAdmin, canViewSolicitudesCompra } = usePermissions()

  useEffect(() => {
    cargarDatos()
  }, [id])

  const cargarDatos = async () => {
    try {
      setLoading(true)
      setError(null)

      // Load personal details
      const response = await personalAPI.getById(id)
      const personalData = response?.data || response
      setPersonal(personalData)

      // Load historial de asignaciones de inventario (celulares, etc)
      try {
        const asigResp = await asignacionesAPI.list({ personal_id: id })
        const asigData = asigResp?.data || asigResp || []
        setAsignaciones(Array.isArray(asigData) ? asigData : [])
      } catch (asigErr) {
        console.warn('No se pudieron cargar las asignaciones:', asigErr)
        setAsignaciones([])
      }
    } catch (err) {
      setError(err.message || 'Error al cargar los datos')
      console.error('Error cargando datos:', err)
    } finally {
      setLoading(false)
    }
  }

  const formatDate = (dateString) => {
    if (!dateString) return 'N/A'
    return aFecha(dateString).toLocaleDateString('es-AR', {
      year: 'numeric',
      month: 'long',
      day: 'numeric'
    })
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-surface-50">
        <div className="text-center">
          <div className="inline-block animate-spin rounded-full h-8 w-8 border-2 border-surface-200 border-t-primary-600 mb-4"></div>
          <p className="text-surface-500 font-medium">Cargando perfil...</p>
        </div>
      </div>
    )
  }

  if (error || !personal) {
    return (
      <div className="p-6 sm:p-8 bg-surface-50 min-h-screen">
        <div className="p-8 text-center bg-white rounded-2xl border border-surface-200 shadow-sm max-w-lg mx-auto mt-20">
          <div className="w-16 h-16 bg-rose-50 rounded-full flex items-center justify-center mx-auto mb-4 text-rose-500">
            <svg className="w-8 h-8" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
            </svg>
          </div>
          <h3 className="text-lg font-bold text-rose-800 mb-2">No se pudo cargar el personal</h3>
          <p className="text-rose-600 mb-6">{error || 'El personal solicitado no existe o fue eliminado.'}</p>
          <button
            onClick={() => navigate('/personal')}
            className="btn-primary w-full"
          >
            Volver a la Lista
          </button>
        </div>
      </div>
    )
  }

  // Sedes donde trabaja (personal_sedes). La sede principal (personal.sede_id) a veces
  // no está en esa lista: se muestra igual, porque es la que cuenta en el resto del
  // sistema (por ejemplo, impide dar de baja la sede).
  const sedesDeTrabajo = [
    ...(personal.sede_id && personal.sede && !(personal.sedesAsignadas || []).some(a => a.sede_id === personal.sede_id)
      ? [{ id: `principal-${personal.sede_id}`, sede_id: personal.sede_id, sede: personal.sede, soloPrincipal: true }]
      : []),
    ...(personal.sedesAsignadas || [])
  ]

  return (
    <div className="p-6 sm:p-8 bg-surface-50 min-h-screen animate-fade-in">
      <div className="max-w-7xl mx-auto space-y-6">
        {/* Breadcrumb & Actions */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <button
            onClick={() => navigate('/personal')}
            className="text-surface-500 hover:text-primary-600 font-medium text-sm flex items-center gap-2 transition-colors w-fit"
          >
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 19l-7-7m0 0l7-7m-7 7h18" />
            </svg>
            Volver a Personal
          </button>

          <div className="flex gap-3">
            {canUpdate('personal') && (
              <button
                onClick={() => navigate(`/personal/${id}/editar`)}
                className="btn-primary flex items-center gap-2 text-sm shadow-lg shadow-primary-900/20"
              >
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                </svg>
                Editar
              </button>
            )}

            {/* Sedes de las que el técnico es responsable (visitas, CRM). No es dónde trabaja:
                eso se edita en "Editar". Solo aplica a técnicos. */}
            {isSuperAdmin && esRolTecnico(personal?.rol?.nombre) && (
              <button
                onClick={() => navigate(`/personal/${id}/asignar-sedes`)}
                title="Sedes de las que es técnico responsable (visitas y casos CRM)"
                className="px-4 py-2 bg-white border border-surface-200 text-surface-700 font-bold rounded-xl hover:bg-surface-50 hover:border-surface-300 transition-all text-sm shadow-sm flex items-center gap-2"
              >
                <svg className="w-4 h-4 text-surface-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
                </svg>
                Sedes a cargo
              </button>
            )}
          </div>
        </div>

        {/* Profile Header Card */}
        <div className="card-base bg-white overflow-hidden">
          <div className="h-32 bg-gradient-to-r from-primary-600 to-indigo-700 relative">
            <div className="absolute inset-0 bg-[url('https://www.transparenttextures.com/patterns/cubes.png')] opacity-10"></div>
          </div>
          <div className="px-8 pb-8">
            <div className="relative flex flex-col sm:flex-row items-end -mt-12 mb-6 gap-6">
              <div className="w-24 h-24 rounded-2xl bg-white p-1.5 shadow-xl">
                <div className="w-full h-full rounded-xl bg-gradient-to-br from-surface-100 to-surface-200 flex items-center justify-center text-3xl font-bold text-surface-400">
                  {personal.nombre?.[0]}{personal.apellido?.[0]}
                </div>
              </div>

              <div className="flex-1 mb-2">
                <h1 className="text-3xl font-bold text-surface-900 tracking-tight">{personal.nombre} {personal.apellido}</h1>
                <div className="flex items-center gap-4 mt-1">
                  <p className="text-surface-500 font-medium flex items-center gap-1.5">
                    <svg className="w-4 h-4 text-surface-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 13.255A23.931 23.931 0 0112 15c-3.183 0-6.22-.62-9-1.745M16 6V4a2 2 0 00-2-2h-4a2 2 0 00-2 2v2m4 6h.01M5 20h14a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
                    </svg>
                    {personal.rol?.nombre || 'Sin rol asignado'}
                  </p>
                  <span className={`px-2.5 py-0.5 rounded-full text-xs font-bold border ${personal.activo ? 'bg-emerald-50 text-emerald-700 border-emerald-100' : 'bg-rose-50 text-rose-700 border-rose-100'}`}>
                    {personal.activo ? 'Activo' : 'Inactivo'}
                  </span>
                  {personal.color && (
                    <span className="flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-bold border border-surface-200 bg-surface-50 text-surface-600" title="Color en el calendario">
                      <span
                        className="w-3 h-3 rounded-full shadow-sm border border-black/10"
                        style={{ backgroundColor: personal.color }}
                      />
                      Calendario
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* Tabs */}
            <div className="flex border-b border-surface-100 mb-8">
              <TabButton
                active={activeTab === 'general'}
                onClick={() => setActiveTab('general')}
                label="Información General"
              />
              <TabButton
                active={activeTab === 'sedes'}
                onClick={() => setActiveTab('sedes')}
                label={`Sedes donde trabaja (${sedesDeTrabajo.length})`}
              />
              <TabButton
                active={activeTab === 'remitos'}
                onClick={() => setActiveTab('remitos')}
                label="Estadísticas"
              />
              <TabButton
                active={activeTab === 'asignados'}
                onClick={() => setActiveTab('asignados')}
                label={`Equipos asignados (${equiposPersonales.filter(a => a.activo).length})`}
              />
              {canViewSolicitudesCompra && (
                <TabButton
                  active={activeTab === 'equipos'}
                  onClick={() => setActiveTab('equipos')}
                  label="Historial de equipos"
                />
              )}
            </div>

            {/* Tab Panels */}
            <div className="animate-fade-in">
              {activeTab === 'general' && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-x-12 gap-y-8">
                  <div className="space-y-6">
                    <h3 className="text-sm font-bold text-surface-900 border-b border-surface-100 pb-3 uppercase tracking-wide flex items-center gap-2">
                      <svg className="w-4 h-4 text-primary-500" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" /></svg>
                      Datos Personales
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                      <InfoItem label="Email" value={personal.email} />
                      <InfoItem label="Teléfono" value={personal.telefono} />
                    </div>
                  </div>

                  <div className="space-y-6">
                    <h3 className="text-sm font-bold text-surface-900 border-b border-surface-100 pb-3 uppercase tracking-wide flex items-center gap-2">
                      <svg className="w-4 h-4 text-primary-500" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" /></svg>
                      Ubicación y Empresa
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                      <InfoItem label="Empresa" value={personal.sede?.empresa?.nombre_empresa} />
                      <InfoItem label="Sede Principal" value={personal.sede?.nombre_sede} />
                    </div>
                  </div>

                  {isSuperAdmin && ENTRA_GRUPOS[personal.privilegio_app] && (
                    <div className="md:col-span-2 pt-6 border-t border-surface-100 mt-2">
                      <h3 className="text-sm font-bold text-surface-900 border-b border-surface-100 pb-3 uppercase tracking-wide flex items-center gap-2 mb-4">
                        <svg className="w-4 h-4 text-primary-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
                        </svg>
                        Acceso en Portal IT
                      </h3>
                      <div className="flex flex-wrap items-center gap-4">
                        <EntraIdBadge privilegio={personal.privilegio_app} />
                        {personal.ultimo_acceso ? (
                          <span className="text-xs text-surface-500 font-medium">
                            Último acceso:{' '}
                            <span className="text-surface-700 font-semibold">
                              {new Date(personal.ultimo_acceso).toLocaleString('es-AR', {
                                day: '2-digit', month: '2-digit', year: 'numeric',
                                hour: '2-digit', minute: '2-digit'
                              })}
                            </span>
                          </span>
                        ) : (
                          <span className="text-xs text-surface-400 italic">Sin accesos registrados</span>
                        )}
                      </div>
                    </div>
                  )}

                  <div className="md:col-span-2 pt-6 border-t border-surface-100 mt-2">
                    <div className="flex items-center gap-6 text-xs text-surface-400">
                      <span>Registrado: <span className="font-medium text-surface-600">{formatDate(personal.created_at)}</span></span>
                      <span>Actualizado: <span className="font-medium text-surface-600">{formatDate(personal.updated_at)}</span></span>
                    </div>
                  </div>
                </div>
              )}

              {activeTab === 'sedes' && (
                <div className="space-y-6">
                  {sedesDeTrabajo.some(a => a.soloPrincipal) && (
                    <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 text-sm">
                      La sede principal no figura en su lista de sedes. Editá la ficha y guardala para corregirlo.
                    </div>
                  )}
                  {sedesDeTrabajo.length > 0 ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                      {sedesDeTrabajo.map((asignacion) => (
                        <div key={asignacion.id} className="p-4 rounded-xl border border-surface-200 bg-surface-50 hover:bg-white hover:border-primary-200 hover:shadow-sm transition-all group">
                          <div className="flex justify-between items-start mb-2">
                            <div className="w-8 h-8 rounded-lg bg-surface-200 text-surface-500 flex items-center justify-center group-hover:bg-primary-50 group-hover:text-primary-600 transition-colors">
                              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
                              </svg>
                            </div>
                            <button
                              onClick={() => navigate(`/sedes/${asignacion.sede_id}`)}
                              className="text-primary-600 hover:text-primary-800 text-xs font-bold bg-primary-50 px-2 py-1 rounded group-hover:bg-primary-100 transition-colors"
                            >
                              Ver Sede
                            </button>
                          </div>
                          <h4 className="font-bold text-surface-900">
                            {asignacion.sede?.nombre_sede || 'Sede Desconocida'}
                            {asignacion.sede_id === personal.sede_id && (
                              <span className="ml-2 align-middle text-[10px] font-bold uppercase tracking-wide text-primary-700 bg-primary-50 px-1.5 py-0.5 rounded">Principal</span>
                            )}
                          </h4>
                          <p className="text-surface-500 text-sm mt-0.5">{asignacion.sede?.localidad}, {asignacion.sede?.provincia}</p>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="text-center py-12 bg-surface-50 rounded-xl border border-dashed border-surface-200">
                      <p className="text-surface-500 font-medium">No tiene sedes cargadas</p>
                    </div>
                  )}
                </div>
              )}

              {activeTab === 'remitos' && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
                  <StatBox
                    label="Remitos Solicitados"
                    value={personal.estadisticas?.remitosSolicitados || 0}
                    color="blue"
                  />
                  <StatBox
                    label="Remitos Asignados"
                    value={personal.estadisticas?.remitosAsignados || 0}
                    color="emerald"
                  />
                  <StatBox
                    label="Total Movimientos"
                    value={(personal.estadisticas?.remitosSolicitados || 0) + (personal.estadisticas?.remitosAsignados || 0)}
                    color="violet"
                  />
                </div>
              )}

              {activeTab === 'equipos' && canViewSolicitudesCompra && (
                <HistorialEquipos scope="personal" id={id} showHeader={false} />
              )}

              {activeTab === 'asignados' && (
                <EquiposAsignadosTab
                  asignaciones={equiposPersonales}
                  isSuperAdmin={isSuperAdmin}
                  editandoFechaId={editandoFechaId}
                  nuevaFecha={nuevaFecha}
                  onIniciarEditFecha={(asig) => {
                    setEditandoFechaId(asig.id)
                    setNuevaFecha(asig.fecha_asignacion)
                  }}
                  onCambiarFecha={setNuevaFecha}
                  onCancelarEdit={() => { setEditandoFechaId(null); setNuevaFecha('') }}
                  onGuardarFecha={async (asigId) => {
                    try {
                      await asignacionesAPI.actualizar(asigId, { fecha_asignacion: nuevaFecha })
                      const asigResp = await asignacionesAPI.list({ personal_id: id })
                      setAsignaciones(asigResp?.data || asigResp || [])
                      setEditandoFechaId(null)
                      setNuevaFecha('')
                    } catch (err) {
                      alert(err.message || 'Error al actualizar fecha')
                    }
                  }}
                  formatDate={formatDate}
                />
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

function TabButton({ active, onClick, label }) {
  return (
    <button
      onClick={onClick}
      className={`px-6 py-4 text-sm font-bold border-b-2 transition-colors relative ${active
        ? 'border-primary-600 text-primary-600'
        : 'border-transparent text-surface-500 hover:text-surface-900 hover:border-surface-300'
        }`}
    >
      {label}
    </button>
  )
}

function InfoItem({ label, value }) {
  return (
    <div>
      <p className="text-xs font-bold text-surface-500 uppercase tracking-wide mb-1 opacity-80">{label}</p>
      {value ? (
        <p className="text-surface-900 font-medium text-base">
          {value}
        </p>
      ) : (
        <p className="text-surface-400 text-sm italic">No especificado</p>
      )}
    </div>
  )
}

function StatBox({ label, value, color }) {
  const colorStyles = {
    blue: 'bg-blue-50 text-blue-700 border-blue-100',
    emerald: 'bg-emerald-50 text-emerald-700 border-emerald-100',
    violet: 'bg-violet-50 text-violet-700 border-violet-100'
  }

  return (
    <div className={`p-6 rounded-xl border flex flex-col items-center justify-center text-center ${colorStyles[color]}`}>
      <span className="text-4xl font-extrabold tracking-tight mb-2">{value}</span>
      <span className="text-xs font-bold uppercase tracking-wide opacity-80">{label}</span>
    </div>
  )
}

function EquiposAsignadosTab({ asignaciones, isSuperAdmin, editandoFechaId, nuevaFecha, onIniciarEditFecha, onCambiarFecha, onCancelarEdit, onGuardarFecha, formatDate }) {
  if (!asignaciones || asignaciones.length === 0) {
    return (
      <div className="text-center py-12 bg-surface-50 rounded-xl border border-dashed border-surface-200">
        <p className="text-surface-500 font-medium">Sin equipos asignados</p>
        <p className="text-surface-400 text-sm mt-1">Todavía no se registró ninguna entrega de celular o notebook a esta persona.</p>
      </div>
    )
  }

  const activos = asignaciones.filter(a => a.activo)
  const historial = asignaciones.filter(a => !a.activo)

  return (
    <div className="space-y-8">
      {activos.length > 0 && (
        <div>
          <h3 className="text-sm font-bold text-surface-900 uppercase tracking-wide mb-1">Equipos actuales</h3>
          <p className="text-xs text-surface-500 mb-4">Acompañan a la persona: si cambia su sede principal, se trasladan con ella.</p>
          <div className="grid grid-cols-1 gap-4">
            {activos.map(a => (
              <AsignacionCard
                key={a.id}
                asignacion={a}
                isSuperAdmin={isSuperAdmin}
                editandoFechaId={editandoFechaId}
                nuevaFecha={nuevaFecha}
                onIniciarEditFecha={onIniciarEditFecha}
                onCambiarFecha={onCambiarFecha}
                onCancelarEdit={onCancelarEdit}
                onGuardarFecha={onGuardarFecha}
                formatDate={formatDate}
                highlight
              />
            ))}
          </div>
        </div>
      )}

      {historial.length > 0 && (
        <div>
          <h3 className="text-sm font-bold text-surface-900 uppercase tracking-wide mb-4">Historial</h3>
          <div className="grid grid-cols-1 gap-4">
            {historial.map(a => (
              <AsignacionCard
                key={a.id}
                asignacion={a}
                isSuperAdmin={isSuperAdmin}
                editandoFechaId={editandoFechaId}
                nuevaFecha={nuevaFecha}
                onIniciarEditFecha={onIniciarEditFecha}
                onCambiarFecha={onCambiarFecha}
                onCancelarEdit={onCancelarEdit}
                onGuardarFecha={onGuardarFecha}
                formatDate={formatDate}
              />
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

function AsignacionCard({ asignacion, isSuperAdmin, editandoFechaId, nuevaFecha, onIniciarEditFecha, onCambiarFecha, onCancelarEdit, onGuardarFecha, formatDate, highlight }) {
  const editando = editandoFechaId === asignacion.id
  return (
    <div className={`p-5 rounded-xl border ${highlight ? 'border-primary-200 bg-primary-50/30' : 'border-surface-200 bg-surface-50'}`}>
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-wide text-surface-400">
            {CATEGORIA_TIPO_LABELS[categoriaTipoDeArticulo(asignacion.inventario?.tipoArticulo?.nombre)] || asignacion.inventario?.tipoArticulo?.nombre}
          </p>
          <p className="text-lg font-bold text-surface-900">
            {asignacion.inventario?.marca} {asignacion.inventario?.modelo}
          </p>
          {asignacion.inventario?.numero_serie && (
            <p className="text-xs text-surface-500 mt-1">S/N: {asignacion.inventario.numero_serie}</p>
          )}
          {asignacion.activo && asignacion.inventario?.sedePrincipal && (
            <p className="text-xs text-surface-500 mt-1">Ubicado en: {asignacion.inventario.sedePrincipal.nombre_sede}</p>
          )}
        </div>
        <div>
          <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold uppercase ${asignacion.activo ? 'bg-emerald-100 text-emerald-700' : 'bg-surface-200 text-surface-600'}`}>
            {asignacion.activo ? 'Activo' : 'Devuelto'}
          </span>
        </div>
      </div>

      <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
        <div>
          <p className="text-xs font-bold text-surface-500 uppercase tracking-wide mb-1">Fecha de asignación</p>
          {editando ? (
            <div className="flex items-center gap-2">
              <input
                type="date"
                value={nuevaFecha}
                onChange={(e) => onCambiarFecha(e.target.value)}
                className="px-2 py-1 border border-surface-300 rounded text-sm"
              />
              <button onClick={() => onGuardarFecha(asignacion.id)} className="text-xs font-bold text-emerald-700 hover:underline">Guardar</button>
              <button onClick={onCancelarEdit} className="text-xs font-bold text-surface-500 hover:underline">Cancelar</button>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <p className="text-surface-900 font-medium">{formatDate(asignacion.fecha_asignacion)}</p>
              {isSuperAdmin && (
                <button
                  onClick={() => onIniciarEditFecha(asignacion)}
                  className="text-xs text-primary-600 hover:text-primary-800 hover:underline"
                  title="Editar fecha (super_admin)"
                >
                  Editar
                </button>
              )}
            </div>
          )}
        </div>
        {asignacion.fecha_devolucion && (
          <div>
            <p className="text-xs font-bold text-surface-500 uppercase tracking-wide mb-1">Fecha de devolución</p>
            <p className="text-surface-900 font-medium">{formatDate(asignacion.fecha_devolucion)}</p>
          </div>
        )}
      </div>

      {asignacion.motivo && (
        <div className="mt-3 pt-3 border-t border-surface-200">
          <p className="text-xs font-bold text-surface-500 uppercase tracking-wide mb-1">Motivo</p>
          <p className="text-surface-700 text-sm">{asignacion.motivo}</p>
        </div>
      )}
    </div>
  )
}

const ENTRA_GRUPOS = {
  super_admin: { label: 'Infraestructura', color: 'bg-primary-50 text-primary-700 border-primary-200' },
  helpdesk:    { label: 'Mesa de Ayuda',   color: 'bg-amber-50 text-amber-700 border-amber-200' },
  support:     { label: 'Soporte',         color: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  rrhh:        { label: 'RRHH Acceso PortalIT', color: 'bg-violet-50 text-violet-700 border-violet-200' },
  compras:     { label: 'Compras',         color: 'bg-orange-50 text-orange-700 border-orange-200' },
}

function EntraIdBadge({ privilegio }) {
  const grupo = ENTRA_GRUPOS[privilegio]

  if (!grupo) {
    return (
      <div className="flex items-center gap-2">
        <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium border bg-surface-50 text-surface-500 border-surface-200">
          <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M18.364 18.364A9 9 0 005.636 5.636m12.728 12.728A9 9 0 015.636 5.636m12.728 12.728L5.636 5.636" />
          </svg>
          Sin grupo asignado
        </span>
        <span className="text-xs text-surface-400">No tiene acceso al portal</span>
      </div>
    )
  }

  return (
    <div className="flex items-center gap-3">
      <span className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-bold border ${grupo.color}`}>
        <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
        </svg>
        {grupo.label}
      </span>
      <span className="text-xs text-surface-400 font-medium">Grupo Entra ID</span>
    </div>
  )
}
