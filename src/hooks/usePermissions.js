import { useAuth } from '../contexts/AuthContext';

/**
 * Hook para verificar permisos del usuario
 * Basado en la configuración de roles del backend
 */

// Definición de permisos (debe coincidir con backend)
const PERMISSIONS = {
  sedes: {
    read: ['super_admin', 'helpdesk', 'support'],
    create: ['super_admin'],
    update: ['super_admin', 'helpdesk', 'support'],
    delete: ['super_admin']
  },
  personal: {
    read: ['super_admin', 'helpdesk', 'support'],
    create: ['super_admin', 'helpdesk', 'support'],
    update: ['super_admin', 'helpdesk', 'support'],
    delete: ['super_admin', 'helpdesk']
  },
  inventario: {
    read: ['super_admin', 'helpdesk', 'support'],
    create: ['super_admin', 'support', 'compras'],
    update: ['super_admin', 'support'],
    delete: ['super_admin', 'support']
  },
  remitos: {
    read: ['super_admin', 'helpdesk', 'support'],
    create: ['super_admin', 'support'],
    update: ['super_admin', 'support'],
    delete: ['super_admin', 'support']
  },
  proveedores: {
    read: ['super_admin', 'helpdesk', 'support'],
    create: ['super_admin', 'helpdesk'],
    update: ['super_admin', 'helpdesk'],
    delete: ['super_admin', 'helpdesk']
  },
  visitas: {
    read: ['super_admin', 'helpdesk', 'support'],
    create: ['super_admin', 'support'],
    update: ['super_admin', 'support'],
    delete: ['super_admin'],
    enviar_aviso: ['super_admin', 'support'],
    // Reportes: el backend limita a support/helpdesk con sedes asignadas a sus sedes
    reportes: ['super_admin', 'helpdesk', 'support'],
    // Cronograma de visitas programadas y ausencias de técnicos
    cronograma: ['super_admin'],
    completar_informe: ['super_admin', 'support'],
    config_checklist: ['super_admin'],
    config_categorias: ['super_admin']
  },
  admin: {
    system_settings: ['super_admin'],
    user_management: ['super_admin'],
    audit_logs: ['super_admin', 'helpdesk'],
    reports: ['super_admin']
  },
  solicitudes_compra: {
    read: ['super_admin', 'rrhh', 'compras'],
    create: ['super_admin', 'rrhh', 'compras'],
    update: ['super_admin', 'rrhh', 'compras'],
    cancelar: ['super_admin', 'rrhh', 'compras'],
    aprobar_infra: ['super_admin'],
    aprobar_rrhh: ['rrhh'],
    registrar_compra: ['compras'],
    rechazar: ['super_admin', 'rrhh'],
    dashboard: ['super_admin', 'rrhh', 'compras']
  },
  catalogo_equipos: {
    read: ['super_admin', 'helpdesk', 'support', 'rrhh', 'compras'],
    create: ['super_admin'],
    update: ['super_admin'],
    delete: ['super_admin']
  },
  // Organigrama de puestos (RRHH). Lo usa la autogestión para elegir aprobador.
  puestos: {
    read: ['super_admin', 'rrhh'],
    create: ['super_admin', 'rrhh'],
    update: ['super_admin', 'rrhh'],
    delete: ['super_admin', 'rrhh']
  },
  solicitudes_asignacion: {
    read: ['super_admin', 'rrhh', 'compras'],
    create: ['super_admin', 'rrhh', 'compras'],
    update: ['super_admin', 'rrhh', 'compras'],
    cancelar: ['super_admin', 'rrhh', 'compras'],
    rechazar: ['super_admin', 'rrhh'],
    dashboard: ['super_admin', 'rrhh', 'compras'],
    asignar_equipo: ['super_admin', 'compras'],
    aprobar_infra: ['super_admin'],
    aprobar_rrhh: ['super_admin', 'rrhh'],
    generar_remito: ['super_admin'],
    finalizar: ['super_admin', 'rrhh', 'compras'],
    reenviar_aviso: ['super_admin', 'rrhh', 'compras']
  }
};

export const usePermissions = () => {
  const { user } = useAuth();

  /**
   * Verifica si el usuario tiene permiso para una acción específica
   * @param {string} resource - Recurso (ej: 'sedes', 'personal', 'visitas')
   * @param {string} action - Acción (ej: 'create', 'update', 'delete')
   * @returns {boolean}
   */
  const hasPermission = (resource, action) => {
    if (!user || !user.role) return false;

    // Super admin tiene todos los permisos
    if (user.role === 'super_admin') return true;

    // Verificar si existe el recurso y la acción
    if (!PERMISSIONS[resource] || !PERMISSIONS[resource][action]) {
      console.warn(`Permiso no definido: ${resource}.${action}`);
      return false;
    }

    // Verificar si el rol del usuario está en la lista de roles permitidos
    return PERMISSIONS[resource][action].includes(user.role);
  };

  /**
   * Verifica si el usuario puede crear un recurso
   */
  const canCreate = (resource) => hasPermission(resource, 'create');

  /**
   * Verifica si el usuario puede editar un recurso
   */
  const canUpdate = (resource) => hasPermission(resource, 'update');

  /**
   * Verifica si el usuario puede eliminar un recurso
   */
  const canDelete = (resource) => hasPermission(resource, 'delete');

  /**
   * Verifica si el usuario puede leer un recurso
   */
  const canRead = (resource) => hasPermission(resource, 'read');

  /**
   * Obtiene el rol actual del usuario
   */
  const getUserRole = () => user?.role || 'user';

  /**
   * Verifica si el usuario tiene un rol específico o superior
   */
  const hasRole = (...roles) => {
    if (!user || !user.role) return false;
    return roles.includes(user.role);
  };

  // Pertenencia a grupos Azure (independiente del role jerárquico).
  // El backend expone esto en `user.groupAnalysis`.
  const ga = user?.groupAnalysis || {};
  const hasInfraestructura = !!ga.hasInfraestructura;
  const hasRRHH = !!ga.hasRRHH;
  const hasCompras = !!ga.hasCompras;
  const hasMesaAyuda = !!ga.hasMesaAyuda;
  const hasSoporte = !!ga.hasSoporte;

  // Atajos de visibilidad para módulos de solicitudes
  const canViewSolicitudesCompra = hasInfraestructura || hasRRHH || hasCompras;
  const canViewSolicitudesAsignacion = hasInfraestructura || hasRRHH || hasCompras;

  // Acceso a módulos legacy (todos menos Solicitudes de Compra y catálogo).
  // Los miembros que solo están en RRHH o Compras quedan bloqueados por backend.
  const hasLegacyAccess = hasInfraestructura || hasMesaAyuda || hasSoporte;

  return {
    hasPermission,
    canCreate,
    canUpdate,
    canDelete,
    canRead,
    getUserRole,
    hasRole,
    isSuperAdmin: user?.role === 'super_admin',
    isSupport: user?.role === 'support',
    isHelpdesk: user?.role === 'helpdesk',
    isRRHH: user?.role === 'rrhh',
    isCompras: user?.role === 'compras',
    hasInfraestructura,
    hasRRHH,
    hasCompras,
    hasMesaAyuda,
    hasSoporte,
    canViewSolicitudesCompra,
    canViewSolicitudesAsignacion,
    hasLegacyAccess
  };
};
