// API Base Configuration - imported from config
import { API_BASE_URL } from '../config/api'

// Helper para hacer requests con auth token
const apiCall = async (endpoint, options = {}) => {
  const token = localStorage.getItem('authToken')

  const headers = {
    'Content-Type': 'application/json',
    ...options.headers,
  }

  if (token) {
    headers.Authorization = `Bearer ${token}`
  }

  try {
    const response = await fetch(`${API_BASE_URL}${endpoint}`, {
      ...options,
      headers,
    })

    // Algunos endpoints pueden devolver solo headers sin body
    const contentType = response.headers.get('content-type')
    let data = null

    if (contentType && contentType.includes('application/json')) {
      data = await response.json()
    }

    // Si es 401, el token expiró
    if (response.status === 401) {
      localStorage.removeItem('authToken')
      // Lanzar error para que la aplicación lo maneje, luego redirigir
      const error = new Error(data?.message || 'Token expirado. Por favor, inicia sesión nuevamente.')
      error.status = 401
      throw error
    }

    if (!response.ok) {
      // Cuando el 400 viene de express-validator, `errors` trae el detalle
      // por campo (ej: "beneficiario_personal_id debe ser un UUID válido").
      // Sin esto, el usuario solo ve el mensaje genérico "Errores de validación".
      const detalle = Array.isArray(data?.errors)
        ? data.errors.map(e => e.message).filter(Boolean).join(' | ')
        : null
      throw new Error(detalle || data?.message || `Error HTTP ${response.status}`)
    }

    return data || { success: response.ok }
  } catch (error) {
    console.error('API Error:', error)
    // Si el error es 401, redirigir a login después de un pequeño delay
    // para que el usuario pueda ver el mensaje de error
    if (error.status === 401) {
      setTimeout(() => {
        window.location.href = '/login'
      }, 2000)
    }
    throw error
  }
}

const apiUpload = async (endpoint, formData) => {
  const token = localStorage.getItem('authToken')
  const response = await fetch(`${API_BASE_URL}${endpoint}`, {
    method: 'POST',
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    body: formData
  })

  const data = await response.json().catch(() => null)
  if (!response.ok) {
    throw new Error(data?.message || `Error HTTP ${response.status}`)
  }
  return data
}

// Auth Endpoints
export const authAPI = {
  login: () => apiCall('/auth/login'),
  devUsers: () => apiCall('/auth/dev-users'),
  devLogin: (user) => apiCall('/auth/dev-login', {
    method: 'POST',
    body: JSON.stringify({ user })
  }),
  callback: (code) => apiCall(`/auth/callback?code=${code}`),
  getMe: () => apiCall('/auth/me'),
  getStatus: () => apiCall('/auth/status'),
  refresh: (refreshToken) => apiCall('/auth/refresh', {
    method: 'POST',
    body: JSON.stringify({ refreshToken })
  }),
  logout: () => apiCall('/auth/logout', { method: 'POST' }),
  getPermissions: () => apiCall('/auth/permissions'),
  getPhoto: (userId) => apiCall(`/auth/photo/${userId}`),
  getPhotoBase64: () => apiCall('/auth/photo-base64'),
}

// Empresas Endpoints
export const empresasAPI = {
  getActivas: () => apiCall('/empresas/activas'),
  list: (params = {}) => {
    const query = new URLSearchParams(params).toString()
    return apiCall(`/empresas${query ? '?' + query : ''}`)
  },
  getById: (id) => apiCall(`/empresas/${id}`),
  create: (data) => apiCall('/empresas', {
    method: 'POST',
    body: JSON.stringify(data)
  }),
  update: (id, data) => apiCall(`/empresas/${id}`, {
    method: 'PUT',
    body: JSON.stringify(data)
  }),
  delete: (id) => apiCall(`/empresas/${id}`, { method: 'DELETE' }),
}

// Sedes Endpoints
export const sedesAPI = {
  list: (params = {}) => {
    const query = new URLSearchParams(params).toString()
    return apiCall(`/sedes${query ? '?' + query : ''}`)
  },
  getEstadisticas: () => apiCall('/sedes/estadisticas'),
  getById: (id) => apiCall(`/sedes/${id}`),
  create: (data) => apiCall('/sedes', {
    method: 'POST',
    body: JSON.stringify(data)
  }),
  update: (id, data) => apiCall(`/sedes/${id}`, {
    method: 'PUT',
    body: JSON.stringify(data)
  }),
  delete: (id) => apiCall(`/sedes/${id}`, { method: 'DELETE' }),
  getPersonal: (id, params = {}) => {
    const query = new URLSearchParams(params).toString()
    return apiCall(`/sedes/${id}/personal${query ? '?' + query : ''}`)
  },
  getInventario: (id, params = {}) => {
    const query = new URLSearchParams(params).toString()
    return apiCall(`/sedes/${id}/inventario${query ? '?' + query : ''}`)
  },
  getServicios: (id, params = {}) => {
    const query = new URLSearchParams(params).toString()
    return apiCall(`/sedes/${id}/servicios${query ? '?' + query : ''}`)
  },
  assignService: (id, serviceData) => apiCall(`/sedes/${id}/servicios`, {
    method: 'POST',
    body: JSON.stringify(serviceData)
  }),
  // SedeAsignacion methods (support technician assignments)
  getTecnicoActivo: (id) => apiCall(`/sedes/${id}/asignaciones/tecnico/activo`),
  getAsignaciones: (id, params = {}) => {
    const query = new URLSearchParams(params).toString()
    return apiCall(`/sedes/${id}/asignaciones${query ? '?' + query : ''}`)
  },
  asignarTecnico: (id, data) => apiCall(`/sedes/${id}/asignaciones`, {
    method: 'POST',
    body: JSON.stringify(data)
  }),
  desasignarTecnico: (sedeId, personalId) => apiCall(`/sedes/${sedeId}/asignaciones/${personalId}`, {
    method: 'DELETE'
  }),
  getTecnicosDisponibles: () => apiCall('/sedes/asignaciones/tecnicos/disponibles'),
  getSedesAsignadas: (personalId) => apiCall(`/sedes/asignaciones/personal/${personalId}`),
  // Técnicos responsables, cada uno con sus sedes (para saber de quién es cada sede)
  getResponsables: () => apiCall('/sedes/asignaciones/responsables'),
}

// Personal Endpoints
export const personalAPI = {
  list: (params = {}) => {
    const query = new URLSearchParams(params).toString()
    return apiCall(`/personal${query ? '?' + query : ''}`)
  },
  getEstadisticas: () => apiCall('/personal/estadisticas'),
  buscar: (params = {}) => {
    const query = new URLSearchParams(params).toString()
    return apiCall(`/personal/buscar${query ? '?' + query : ''}`)
  },
  getById: (id) => apiCall(`/personal/${id}`),
  create: (data) => apiCall('/personal', {
    method: 'POST',
    body: JSON.stringify(data)
  }),
  update: (id, data) => apiCall(`/personal/${id}`, {
    method: 'PUT',
    body: JSON.stringify(data)
  }),
  delete: (id) => apiCall(`/personal/${id}`, { method: 'DELETE' }),
  syncEntra: () => apiCall('/personal/sync-entra', { method: 'POST' }),
  export: async (params = {}) => {
    const token = localStorage.getItem('authToken')
    const query = new URLSearchParams(params).toString()
    const response = await fetch(`${API_BASE_URL}/personal/export${query ? '?' + query : ''}`, {
      headers: {
        'Authorization': `Bearer ${token}`
      }
    })
    if (!response.ok) throw new Error('Error al exportar')
    const blob = await response.blob()
    return blob
  },
  getRemitos: (id, params = {}) => {
    const query = new URLSearchParams(params).toString()
    return apiCall(`/personal/${id}/remitos${query ? '?' + query : ''}`)
  },
  // PersonalSede methods (asignaciones)
  getSedes: (personalId) => apiCall(`/personal/${personalId}/sedes`),
  listAsignaciones: (params = {}) => {
    const query = new URLSearchParams(params).toString()
    return apiCall(`/personal/sedes/asignaciones${query ? '?' + query : ''}`)
  },
  getSedePersonal: (sedeId) => apiCall(`/personal/sedes/${sedeId}`),
  crearAsignacion: (data) => apiCall('/personal/sedes/asignaciones', {
    method: 'POST',
    body: JSON.stringify(data)
  }),
  actualizarAsignacion: (id, data) => apiCall(`/personal/sedes/asignaciones/${id}`, {
    method: 'PUT',
    body: JSON.stringify(data)
  }),
  eliminarAsignacion: (id) => apiCall(`/personal/sedes/asignaciones/${id}`, {
    method: 'DELETE'
  }),
  getEstadisticasAsignaciones: () => apiCall('/personal/sedes/estadisticas'),
}

// Roles Endpoints (Configuración)
export const rolesAPI = {
  list: (params = {}) => {
    const query = new URLSearchParams(params).toString()
    return apiCall(`/personal/configuracion/roles${query ? '?' + query : ''}`)
  },
  getById: (id) => apiCall(`/personal/configuracion/roles/${id}`),
  getPersonalPorRol: (id) => apiCall(`/personal/configuracion/roles/${id}/personal`),
  create: (data) => apiCall('/personal/configuracion/roles', {
    method: 'POST',
    body: JSON.stringify(data)
  }),
  update: (id, data) => apiCall(`/personal/configuracion/roles/${id}`, {
    method: 'PUT',
    body: JSON.stringify(data)
  }),
  delete: (id) => apiCall(`/personal/configuracion/roles/${id}`, {
    method: 'DELETE'
  }),
  asignarRol: (personalId, rolId) => apiCall('/personal/configuracion/asignar-rol', {
    method: 'POST',
    body: JSON.stringify({ personalId, rolId })
  }),
}

// Inventario Endpoints
export const inventarioAPI = {
  list: (params = {}) => {
    const query = new URLSearchParams(params).toString()
    return apiCall(`/inventario${query ? '?' + query : ''}`)
  },
  getEstadisticas: (params = {}) => {
    const query = new URLSearchParams(params).toString()
    return apiCall(`/inventario/estadisticas${query ? '?' + query : ''}`)
  },
  buscar: (params = {}) => {
    const query = new URLSearchParams(params).toString()
    return apiCall(`/inventario/buscar${query ? '?' + query : ''}`)
  },
  getById: (id) => apiCall(`/inventario/${id}`),
  create: (data) => apiCall('/inventario', {
    method: 'POST',
    body: JSON.stringify(data)
  }),
  update: (id, data) => apiCall(`/inventario/${id}`, {
    method: 'PUT',
    body: JSON.stringify(data)
  }),
  delete: (id) => apiCall(`/inventario/${id}`, { method: 'DELETE' }),
  cambiarEstado: (id, estado, observaciones = '') => apiCall(`/inventario/${id}/estado`, {
    method: 'PATCH',
    body: JSON.stringify({ estado, observaciones })
  }),
  getHistorial: (id, params = {}) => {
    const query = new URLSearchParams(params).toString()
    return apiCall(`/inventario/${id}/historial${query ? '?' + query : ''}`)
  },
  getGarantias: (id) => apiCall(`/inventario/${id}/garantias`),
  refrescarGarantia: (id) => apiCall(`/inventario/${id}/garantias/refrescar`, {
    method: 'POST'
  }),
}

// Remitos Endpoints
// Query string que envía los arrays como claves repetidas (?estado=a&estado=b),
// el formato que esperan los filtros de varios valores del backend.
const toQueryString = (params = {}) => {
  const search = new URLSearchParams()
  for (const [clave, valor] of Object.entries(params)) {
    if (Array.isArray(valor)) valor.forEach(v => search.append(clave, v))
    else search.append(clave, valor)
  }
  return search.toString()
}

export const remitosAPI = {
  list: (params = {}) => {
    const query = toQueryString(params)
    return apiCall(`/remitos${query ? '?' + query : ''}`)
  },
  getById: (id) => apiCall(`/remitos/${id}`),
  create: (data) => apiCall('/remitos', {
    method: 'POST',
    body: JSON.stringify(data)
  }),
  update: (id, data) => apiCall(`/remitos/${id}`, {
    method: 'PUT',
    body: JSON.stringify(data)
  }),
  delete: (id) => apiCall(`/remitos/${id}`, { method: 'DELETE' }),
  agregarDetalle: (id, data) => apiCall(`/remitos/${id}/detalles`, { method: 'POST', body: JSON.stringify(data) }),
  quitarDetalle: (id, detalleId) => apiCall(`/remitos/${id}/detalles/${detalleId}`, { method: 'DELETE' }),
  getDetalles: (id) => apiCall(`/remitos/${id}/detalles`),
  cambiarEstado: (id, estado) => apiCall(`/remitos/${id}/estado`, {
    method: 'PATCH',
    body: JSON.stringify({ estado })
  }),
  getArticulosDisponibles: (params = {}) => {
    const query = new URLSearchParams(params).toString()
    return apiCall(`/remitos/articulos-disponibles${query ? '?' + query : ''}`)
  },
  actualizarFechaDevolucion: (remitoId, detalleId, fecha_devolucion_esperada) => apiCall(
    `/remitos/${remitoId}/detalles/${detalleId}/fecha-devolucion`,
    {
      method: 'PATCH',
      body: JSON.stringify({ fecha_devolucion_esperada })
    }
  ),
  // Loan endpoints
  obtenerResumenPrestamos: () => apiCall('/remitos/prestamos/resumen'),
  obtenerPrestamosProximosAVencer: (dias = 7) => apiCall(`/remitos/prestamos/proximos-a-vencer?dias=${dias}`),
  obtenerPrestamosVencidos: () => apiCall('/remitos/prestamos/vencidos'),
  enviarAvisoDevolucion: (detalleId) => apiCall(`/remitos/detalles/${detalleId}/enviar-aviso-devolucion`, {
    method: 'POST'
  }),
  // Procesar devolución granular de préstamos
  procesarDevolucion: (id, items) => apiCall(`/remitos/${id}/procesar-devolucion`, {
    method: 'POST',
    body: JSON.stringify({ items })
  }),
  // Email resending
  reenviarEmails: (id) => apiCall(`/remitos/${id}/reenviar-emails`, {
    method: 'POST'
  }),
  // Assign alternative receptor
  asignarReceptor: (id, receptorNombre, receptorEmail) => apiCall(`/remitos/${id}/asignar-receptor`, {
    method: 'PATCH',
    body: JSON.stringify({ receptor_nombre: receptorNombre, receptor_email: receptorEmail })
  }),
  // Public confirmation endpoint (no auth required)
  confirmarRecepcion: (id, token) => apiCall(`/remitos/${id}/confirmar-recepcion?token=${encodeURIComponent(token)}`, {
    method: 'POST'
  }),
}

// Proveedores Endpoints
export const proveedoresAPI = {
  list: (params = {}) => {
    const query = new URLSearchParams(params).toString()
    return apiCall(`/proveedores${query ? '?' + query : ''}`)
  },
  getEstadisticas: () => apiCall('/proveedores/estadisticas'),
  getById: (id) => apiCall(`/proveedores/${id}`),
  create: (data) => apiCall('/proveedores', {
    method: 'POST',
    body: JSON.stringify(data)
  }),
  update: (id, data) => apiCall(`/proveedores/${id}`, {
    method: 'PUT',
    body: JSON.stringify(data)
  }),
  delete: (id) => apiCall(`/proveedores/${id}`, { method: 'DELETE' }),
}

// Ejecutivos de Cuentas Endpoints
export const ejecutivosAPI = {
  list: (params = {}) => {
    const query = new URLSearchParams(params).toString()
    return apiCall(`/proveedores/ejecutivos${query ? '?' + query : ''}`)
  },
  getById: (id) => apiCall(`/proveedores/ejecutivos/${id}`),
  create: (data) => apiCall('/proveedores/ejecutivos', {
    method: 'POST',
    body: JSON.stringify(data)
  }),
  update: (id, data) => apiCall(`/proveedores/ejecutivos/${id}`, {
    method: 'PUT',
    body: JSON.stringify(data)
  }),
  delete: (id) => apiCall(`/proveedores/ejecutivos/${id}`, { method: 'DELETE' }),
}

// Tipos de Servicio Endpoints
export const tiposServicioAPI = {
  list: (params = {}) => {
    const query = new URLSearchParams(params).toString()
    return apiCall(`/proveedores/tipos-servicio${query ? '?' + query : ''}`)
  },
  getById: (id) => apiCall(`/proveedores/tipos-servicio/${id}`),
  create: (data) => apiCall('/proveedores/tipos-servicio', {
    method: 'POST',
    body: JSON.stringify(data)
  }),
  update: (id, data) => apiCall(`/proveedores/tipos-servicio/${id}`, {
    method: 'PUT',
    body: JSON.stringify(data)
  }),
  delete: (id) => apiCall(`/proveedores/tipos-servicio/${id}`, { method: 'DELETE' }),
}

// Servicios Endpoints
export const serviciosAPI = {
  list: (params = {}) => {
    const query = new URLSearchParams(params).toString()
    return apiCall(`/proveedores/servicios${query ? '?' + query : ''}`)
  },
  getById: (id) => apiCall(`/proveedores/servicios/${id}`),
  create: (data) => apiCall('/proveedores/servicios', {
    method: 'POST',
    body: JSON.stringify(data)
  }),
  update: (id, data) => apiCall(`/proveedores/servicios/${id}`, {
    method: 'PUT',
    body: JSON.stringify(data)
  }),
  delete: (id) => apiCall(`/proveedores/servicios/${id}`, { method: 'DELETE' }),
}

// Niveles de Soporte Endpoints (anidados bajo proveedor -> tipo servicio)
export const nivelesServiciosAPI = {
  // Listar todos los niveles de un proveedor
  listByProveedor: (proveedorId, params = {}) => {
    const query = new URLSearchParams(params).toString()
    return apiCall(`/proveedores/${proveedorId}/soporte${query ? '?' + query : ''}`)
  },
  // Listar niveles de un proveedor para un tipo de servicio específico
  listByProveedorYTipo: (proveedorId, tipoServicioId, params = {}) => {
    const query = new URLSearchParams(params).toString()
    return apiCall(`/proveedores/${proveedorId}/soporte/${tipoServicioId}${query ? '?' + query : ''}`)
  },
  getById: (proveedorId, id) => apiCall(`/proveedores/${proveedorId}/soporte/nivel/${id}`),
  create: (proveedorId, tipoServicioId, data) => apiCall(`/proveedores/${proveedorId}/soporte/${tipoServicioId}`, {
    method: 'POST',
    body: JSON.stringify(data)
  }),
  update: (proveedorId, id, data) => apiCall(`/proveedores/${proveedorId}/soporte/nivel/${id}`, {
    method: 'PUT',
    body: JSON.stringify(data)
  }),
  delete: (proveedorId, id) => apiCall(`/proveedores/${proveedorId}/soporte/nivel/${id}`, { method: 'DELETE' }),
}

// Equipos de Servicio Endpoints
export const equiposServicioAPI = {
  list: (params = {}) => {
    const query = new URLSearchParams(params).toString()
    return apiCall(`/proveedores/equipos${query ? '?' + query : ''}`)
  },
  getById: (id) => apiCall(`/proveedores/equipos/${id}`),
  create: (data) => apiCall('/proveedores/equipos', {
    method: 'POST',
    body: JSON.stringify(data)
  }),
  update: (id, data) => apiCall(`/proveedores/equipos/${id}`, {
    method: 'PUT',
    body: JSON.stringify(data)
  }),
  delete: (id) => apiCall(`/proveedores/equipos/${id}`, { method: 'DELETE' }),
}

// Reclamos Endpoints
export const reclamosAPI = {
  list: (params = {}) => {
    const query = new URLSearchParams(params).toString()
    return apiCall(`/proveedores/reclamos${query ? '?' + query : ''}`)
  },
  getEstadisticas: () => apiCall('/proveedores/reclamos/estadisticas'),
  getById: (id) => apiCall(`/proveedores/reclamos/${id}`),
  create: (data) => apiCall('/proveedores/reclamos', {
    method: 'POST',
    body: JSON.stringify(data)
  }),
  update: (id, data) => apiCall(`/proveedores/reclamos/${id}`, {
    method: 'PUT',
    body: JSON.stringify(data)
  }),
  cambiarEstado: (id, estado) => apiCall(`/proveedores/reclamos/${id}/estado`, {
    method: 'PUT',
    body: JSON.stringify({ estado })
  }),
  asignarTecnico: (id, tecnico_id) => apiCall(`/proveedores/reclamos/${id}/asignar`, {
    method: 'PUT',
    body: JSON.stringify({ tecnico_id })
  }),
}

// TipoArticulo Endpoints
export const tipoArticuloAPI = {
  list: (params = {}) => {
    const query = new URLSearchParams(params).toString()
    return apiCall(`/tipo-articulo${query ? '?' + query : ''}`)
  },
  getById: (id) => apiCall(`/tipo-articulo/${id}`),
  create: (data) => apiCall('/tipo-articulo', {
    method: 'POST',
    body: JSON.stringify(data)
  }),
  update: (id, data) => apiCall(`/tipo-articulo/${id}`, {
    method: 'PUT',
    body: JSON.stringify(data)
  }),
  delete: (id) => apiCall(`/tipo-articulo/${id}`, { method: 'DELETE' }),
}

// Visitas Endpoints
export const visitasAPI = {
  list: (params = {}) => {
    const query = new URLSearchParams(params).toString()
    return apiCall(`/visitas${query ? '?' + query : ''}`)
  },
  getById: (id) => apiCall(`/visitas/${id}`),
  create: (data) => apiCall('/visitas', {
    method: 'POST',
    body: JSON.stringify(data)
  }),
  update: (id, data, actualizarSerie = false) => apiCall(`/visitas/${id}?actualizar_serie=${actualizarSerie}`, {
    method: 'PUT',
    body: JSON.stringify(data)
  }),
  marcarRealizada: (id, data) => apiCall(`/visitas/${id}/realizada`, {
    method: 'POST',
    body: JSON.stringify(data)
  }),
  cancelar: (id, data) => apiCall(`/visitas/${id}/cancelar`, {
    method: 'POST',
    body: JSON.stringify(data)
  }),
  reprogramar: (id, data) => apiCall(`/visitas/${id}/reprogramar`, {
    method: 'POST',
    body: JSON.stringify(data)
  }),
  delete: (id, eliminarSerie = false) => apiCall(`/visitas/${id}?eliminar_serie=${eliminarSerie}`, {
    method: 'DELETE'
  }),
  enviarAviso: (id) => apiCall(`/visitas/${id}/aviso`, {
    method: 'POST'
  }),
  getCalendario: (mes, anio, tecnicoId = '', soloMisSedes = false) =>
    apiCall(`/visitas/calendario?mes=${mes}&anio=${anio}&tecnico_id=${tecnicoId}&solo_mis_sedes=${soloMisSedes}`),
  // Sedes asignadas al usuario y si la restricción es obligatoria u opcional
  getMiAlcance: () => apiCall('/visitas/mi-alcance'),
  // Cronograma de visitas programadas y ausencias de técnicos (solo super_admin)
  getCronogramaPropuesta: (desde, hasta) =>
    apiCall(`/visitas/cronograma/propuesta?desde=${desde}&hasta=${hasta}`),
  generarCronograma: (desde, hasta) => apiCall('/visitas/cronograma', {
    method: 'POST',
    body: JSON.stringify({ desde, hasta })
  }),
  limpiarCronograma: (desde, hasta) =>
    apiCall(`/visitas/cronograma?desde=${desde}&hasta=${hasta}`, { method: 'DELETE' }),
  getAusencias: (desde = '') => apiCall(`/visitas/ausencias${desde ? `?desde=${desde}` : ''}`),
  crearAusencia: (data) => apiCall('/visitas/ausencias', {
    method: 'POST',
    body: JSON.stringify(data)
  }),
  eliminarAusencia: (id) => apiCall(`/visitas/ausencias/${id}`, { method: 'DELETE' }),
  getGrupos: () => apiCall('/visitas/grupos'),
  crearGrupo: (data) => apiCall('/visitas/grupos', {
    method: 'POST',
    body: JSON.stringify(data)
  }),
  actualizarGrupo: (id, data) => apiCall(`/visitas/grupos/${id}`, {
    method: 'PUT',
    body: JSON.stringify(data)
  }),
  eliminarGrupo: (id) => apiCall(`/visitas/grupos/${id}`, { method: 'DELETE' }),
  getEstadisticas: (params = {}) => {
    const query = new URLSearchParams(params).toString()
    return apiCall(`/visitas/estadisticas${query ? '?' + query : ''}`)
  },
  getChecklistItems: () => apiCall('/visitas/checklist-items'),
  // Public endpoint
  agregarSolicitud: (data) => apiCall('/visitas/solicitudes', {
    method: 'POST',
    body: JSON.stringify(data)
  }),
}

// Visita Imagenes
export const visitaImagenesAPI = {
  upload: async (visitaId, file) => {
    const token = localStorage.getItem('authToken');
    const formData = new FormData();
    formData.append('imagen', file);
    const response = await fetch(`${API_BASE_URL}/visitas/${visitaId}/imagenes`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: formData,
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data?.message || `Error HTTP ${response.status}`);
    return data;
  },
  delete: (visitaId, imagenId) => apiCall(`/visitas/${visitaId}/imagenes/${imagenId}`, { method: 'DELETE' }),
};

// Sede Imagenes Endpoints
export const sedeImagenesAPI = {
  list: (sedeId) => apiCall(`/sedes/${sedeId}/imagenes`),
  upload: async (sedeId, file, titulo = '') => {
    const token = localStorage.getItem('authToken');
    const formData = new FormData();
    formData.append('imagen', file);
    if (titulo) formData.append('titulo', titulo);
    const response = await fetch(`${API_BASE_URL}/sedes/${sedeId}/imagenes`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: formData,
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data?.message || `Error HTTP ${response.status}`);
    return data;
  },
  delete: (sedeId, imagenId) => apiCall(`/sedes/${sedeId}/imagenes/${imagenId}`, { method: 'DELETE' }),
};

// Checklist Items Endpoints
export const checklistItemsAPI = {
  list: (params = {}) => {
    const query = new URLSearchParams(params).toString()
    return apiCall(`/visitas/checklist-items${query ? '?' + query : ''}`)
  },
  getById: (id) => apiCall(`/visitas/checklist-items/${id}`),
  create: (data) => apiCall('/visitas/checklist-items', {
    method: 'POST',
    body: JSON.stringify(data)
  }),
  update: (id, data) => apiCall(`/visitas/checklist-items/${id}`, {
    method: 'PUT',
    body: JSON.stringify(data)
  }),
  delete: (id) => apiCall(`/visitas/checklist-items/${id}`, { method: 'DELETE' }),
  reordenar: (items) => apiCall('/visitas/checklist-items/reordenar', {
    method: 'PATCH',
    body: JSON.stringify({ items })
  }),
}

// Categorias Problemas Endpoints
export const categoriasProblemasAPI = {
  list: (params = {}) => {
    const query = new URLSearchParams(params).toString()
    return apiCall(`/visitas/categorias-problemas${query ? '?' + query : ''}`)
  },
  getById: (id) => apiCall(`/visitas/categorias-problemas/${id}`),
  create: (data) => apiCall('/visitas/categorias-problemas', {
    method: 'POST',
    body: JSON.stringify(data)
  }),
  update: (id, data) => apiCall(`/visitas/categorias-problemas/${id}`, {
    method: 'PUT',
    body: JSON.stringify(data)
  }),
  delete: (id) => apiCall(`/visitas/categorias-problemas/${id}`, { method: 'DELETE' }),
  reordenar: (categorias) => apiCall('/visitas/categorias-problemas/reordenar', {
    method: 'PATCH',
    body: JSON.stringify({ categorias })
  }),
}

// CRM (Dynamics 365) Endpoints
export const crmAPI = {
  getCuentas: (q = '') => {
    const query = q ? `?q=${encodeURIComponent(q)}` : ''
    return apiCall(`/crm/cuentas${query}`)
  },
  getCasosBySede: (accountId, params = {}) => {
    const query = new URLSearchParams(params).toString()
    return apiCall(`/crm/cuentas/${accountId}/casos${query ? '?' + query : ''}`)
  },
  getCasos: (params = {}) => {
    const query = new URLSearchParams(params).toString()
    return apiCall(`/crm/casos${query ? '?' + query : ''}`)
  },
  getCaso: (id) => apiCall(`/crm/casos/${id}`),
  // Técnicos con sedes asignadas (y sus sedes, con o sin cuenta CRM vinculada)
  getTecnicos: () => apiCall('/crm/tecnicos'),
  completarTarea: (tareaId) => apiCall(`/crm/tareas/${tareaId}/completar`, { method: 'PATCH' }),
  cancelarTarea: (tareaId) => apiCall(`/crm/tareas/${tareaId}/cancelar`, { method: 'PATCH' }),
  agregarNotaTarea: (tareaId, texto) => apiCall(`/crm/tareas/${tareaId}/nota`, {
    method: 'POST',
    body: JSON.stringify({ texto }),
  }),
  // Comentario (con autor, lo agrega el backend) y después completar/cancelar.
  // accion: 'completar' | 'cancelar' | 'postergar'
  resolverTarea: (tareaId, accion, observacion) => apiCall(`/crm/tareas/${tareaId}/resolver`, {
    method: 'POST',
    body: JSON.stringify({ accion, observacion }),
  }),
  getResumen: () => apiCall('/crm/resumen'),
  vincularSede: (sedeId, accountId) => apiCall(`/crm/sedes/${sedeId}/vincular`, {
    method: 'PATCH',
    body: JSON.stringify({ accountId })
  }),
  desvincularSede: (sedeId) => apiCall(`/crm/sedes/${sedeId}/vincular`, {
    method: 'DELETE'
  }),
}

export const asignacionesAPI = {
  list: (params = {}) => {
    const qs = new URLSearchParams(params).toString()
    return apiCall(`/asignaciones${qs ? `?${qs}` : ''}`)
  },
  getById: (id) => apiCall(`/asignaciones/${id}`),
  crear: (data) => apiCall('/asignaciones', {
    method: 'POST',
    body: JSON.stringify(data)
  }),
  actualizar: (id, data) => apiCall(`/asignaciones/${id}`, {
    method: 'PUT',
    body: JSON.stringify(data)
  }),
  cerrar: (id, data = {}) => apiCall(`/asignaciones/${id}/cerrar`, {
    method: 'PATCH',
    body: JSON.stringify(data)
  }),
  trasladoPreview: (personalId, sedeId) =>
    apiCall(`/asignaciones/traslado-preview?${new URLSearchParams({ personal_id: personalId, sede_id: sedeId })}`),
}

export const novedadesPersonalAPI = {
  resumen: () => apiCall('/novedades-personal/resumen'),
  list: (estado = 'pendiente') => apiCall(`/novedades-personal?estado=${estado}`),
  confirmar: (id) => apiCall(`/novedades-personal/${id}/confirmar`, { method: 'POST' }),
  descartar: (id, observaciones) => apiCall(`/novedades-personal/${id}/descartar`, {
    method: 'POST',
    body: JSON.stringify({ observaciones })
  }),
}

// Catálogo de equipos aprobados (celulares y notebooks)
export const catalogoEquiposAPI = {
  list: (params = {}) => {
    const qs = new URLSearchParams(params).toString()
    return apiCall(`/catalogo-equipos${qs ? `?${qs}` : ''}`)
  },
  getById: (id) => apiCall(`/catalogo-equipos/${id}`),
  crear: (data) => apiCall('/catalogo-equipos', {
    method: 'POST',
    body: JSON.stringify(data)
  }),
  actualizar: (id, data) => apiCall(`/catalogo-equipos/${id}`, {
    method: 'PUT',
    body: JSON.stringify(data)
  }),
  eliminar: (id) => apiCall(`/catalogo-equipos/${id}`, { method: 'DELETE' })
}

// Solicitudes de compra de equipos
export const solicitudesCompraAPI = {
  list: (params = {}) => {
    const qs = new URLSearchParams(params).toString()
    return apiCall(`/solicitudes-compra${qs ? `?${qs}` : ''}`)
  },
  lookupPersonal: (params = {}) => {
    const qs = new URLSearchParams(params).toString()
    return apiCall(`/solicitudes-compra/lookups/personal${qs ? `?${qs}` : ''}`)
  },
  lookupSedes: (params = {}) => {
    const qs = new URLSearchParams(params).toString()
    return apiCall(`/solicitudes-compra/lookups/sedes${qs ? `?${qs}` : ''}`)
  },
  lookupInventarioAsignado: (params = {}) => {
    const qs = new URLSearchParams(params).toString()
    return apiCall(`/solicitudes-compra/lookups/inventario-asignado${qs ? `?${qs}` : ''}`)
  },
  stockEquipos: (params = {}) => {
    const qs = new URLSearchParams(params).toString()
    return apiCall(`/solicitudes-compra/stock-equipos${qs ? `?${qs}` : ''}`)
  },
  historialEquiposPersonal: (personalId) =>
    apiCall(`/solicitudes-compra/historial-equipos/personal/${personalId}`),
  historialEquiposSede: (sedeId) =>
    apiCall(`/solicitudes-compra/historial-equipos/sede/${sedeId}`),
  getById: (id) => apiCall(`/solicitudes-compra/${id}`),
  crear: (data) => apiCall('/solicitudes-compra', {
    method: 'POST',
    body: JSON.stringify(data)
  }),
  actualizar: (id, data) => apiCall(`/solicitudes-compra/${id}`, {
    method: 'PUT',
    body: JSON.stringify(data)
  }),
  aprobarInfra: (id, data) => apiCall(`/solicitudes-compra/${id}/aprobar-infra`, {
    method: 'POST',
    body: JSON.stringify(data)
  }),
  aprobarRrhh: (id, data = {}) => apiCall(`/solicitudes-compra/${id}/aprobar-rrhh`, {
    method: 'POST',
    body: JSON.stringify(data)
  }),
  registrarCompra: (id, data) => apiCall(`/solicitudes-compra/${id}/registrar-compra`, {
    method: 'POST',
    body: JSON.stringify(data)
  }),
  actualizarEstadoCompra: (id, data) => apiCall(`/solicitudes-compra/${id}/estado-compra`, {
    method: 'POST',
    body: JSON.stringify(data)
  }),
  finalizarSistemas: (id, data) => apiCall(`/solicitudes-compra/${id}/finalizar-sistemas`, {
    method: 'POST',
    body: JSON.stringify(data)
  }),
  subirAdjunto: (id, { tipo, archivo }) => {
    const formData = new FormData()
    formData.append('tipo', tipo)
    formData.append('archivo', archivo)
    return apiUpload(`/solicitudes-compra/${id}/adjuntos`, formData)
  },
  rechazar: (id, data) => apiCall(`/solicitudes-compra/${id}/rechazar`, {
    method: 'POST',
    body: JSON.stringify(data)
  }),
  cancelar: (id, data) => apiCall(`/solicitudes-compra/${id}/cancelar`, {
    method: 'POST',
    body: JSON.stringify(data)
  })
}

// Categorías de equipo (ABM para solicitudes de asignación)
export const categoriaEquiposAsignacionAPI = {
  list: (params = {}) => {
    const qs = new URLSearchParams(params).toString()
    return apiCall(`/categoria-equipos${qs ? `?${qs}` : ''}`)
  },
  getById: (id) => apiCall(`/categoria-equipos/${id}`),
  crear: (data) => apiCall('/categoria-equipos', { method: 'POST', body: JSON.stringify(data) }),
  actualizar: (id, data) => apiCall(`/categoria-equipos/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  eliminar: (id) => apiCall(`/categoria-equipos/${id}`, { method: 'DELETE' })
}

// Organigrama de puestos (RRHH)
export const puestosAPI = {
  list: (params = {}) => {
    const qs = toQueryString(params)
    return apiCall(`/puestos${qs ? `?${qs}` : ''}`)
  },
  arbol: () => apiCall('/puestos/arbol'),
  lookupPersonal: (params = {}) => {
    const qs = toQueryString(params)
    return apiCall(`/puestos/lookups/personal${qs ? `?${qs}` : ''}`)
  },
  lookupSedes: () => apiCall('/puestos/lookups/sedes'),
  crear: (data) => apiCall('/puestos', { method: 'POST', body: JSON.stringify(data) }),
  actualizar: (id, data) => apiCall(`/puestos/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  desactivar: (id) => apiCall(`/puestos/${id}`, { method: 'DELETE' }),
  asignarPersona: (personalId, puestoId) => apiCall(`/puestos/personal/${personalId}`, {
    method: 'PUT',
    body: JSON.stringify({ puesto_id: puestoId })
  })
}

// Solicitudes de asignación de equipos
export const solicitudesAsignacionAPI = {
  list: (params = {}) => {
    const qs = toQueryString(params)
    return apiCall(`/solicitudes-asignacion${qs ? `?${qs}` : ''}`)
  },
  getById: (id) => apiCall(`/solicitudes-asignacion/${id}`),
  // Conteos por estado y solicitudes que requieren acción (calculado en el backend)
  resumen: () => apiCall('/solicitudes-asignacion/resumen'),
  lookupPersonal: (params = {}) => {
    const qs = new URLSearchParams(params).toString()
    return apiCall(`/solicitudes-asignacion/lookups/personal${qs ? `?${qs}` : ''}`)
  },
  lookupInventarioDisponible: (params = {}) => {
    const qs = new URLSearchParams(params).toString()
    return apiCall(`/solicitudes-asignacion/lookups/inventario-disponible${qs ? `?${qs}` : ''}`)
  },
  crear: (data) => apiCall('/solicitudes-asignacion', { method: 'POST', body: JSON.stringify(data) }),
  editar: (id, data) => apiCall(`/solicitudes-asignacion/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  solicitarCompra: (id, data = {}) => apiCall(`/solicitudes-asignacion/${id}/solicitar-compra`, { method: 'POST', body: JSON.stringify(data) }),
  asignarEquipo: (id, data) => apiCall(`/solicitudes-asignacion/${id}/asignar-equipo`, { method: 'POST', body: JSON.stringify(data) }),
  aprobarInfra: (id, data = {}) => apiCall(`/solicitudes-asignacion/${id}/aprobar-infra`, { method: 'POST', body: JSON.stringify(data) }),
  aprobarRrhh: (id, data = {}) => apiCall(`/solicitudes-asignacion/${id}/aprobar-rrhh`, { method: 'POST', body: JSON.stringify(data) }),
  generarRemito: (id, body = {}) => apiCall(`/solicitudes-asignacion/${id}/generar-remito`, { method: 'POST', body: JSON.stringify(body) }),
  lookupSoporte: () => apiCall('/solicitudes-asignacion/lookups/soporte'),
  finalizar: (id, data = {}) => apiCall(`/solicitudes-asignacion/${id}/finalizar`, { method: 'POST', body: JSON.stringify(data) }),
  subirAdjunto: (id, { tipo, archivo }) => {
    const formData = new FormData()
    formData.append('tipo', tipo)
    formData.append('archivo', archivo)
    return apiUpload(`/solicitudes-asignacion/${id}/adjuntos`, formData)
  },
  rechazar: (id, data) => apiCall(`/solicitudes-asignacion/${id}/rechazar`, { method: 'POST', body: JSON.stringify(data) }),
  cancelar: (id, data) => apiCall(`/solicitudes-asignacion/${id}/cancelar`, { method: 'POST', body: JSON.stringify(data) }),
  reenviarAviso: (id) => apiCall(`/solicitudes-asignacion/${id}/reenviar-aviso`, { method: 'POST' })
}

export default apiCall
