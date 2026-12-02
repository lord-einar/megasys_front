import { useState, useEffect } from 'react';
import { PieChart, Pie, Cell, ResponsiveContainer, Legend, Tooltip, BarChart, Bar, XAxis, YAxis, CartesianGrid } from 'recharts';
import axios from 'axios';
import { useAuth } from '../contexts/AuthContext';
import { usePermissions } from '../hooks/usePermissions';
import { useNavigate } from 'react-router-dom';
import ModalDetalleVisita from '../components/visitas/ModalDetalleVisita';
import FiltroMisSedes from '../components/visitas/FiltroMisSedes';
import { useAlcanceVisitas } from '../hooks/useAlcanceVisitas';
import { API_BASE_URL } from '../config/api';
import { BarChart3, CalendarDays, CheckCircle2, ClipboardList, Search, TicketCheck, Wrench } from 'lucide-react';
import { aFecha } from '../utils/dateUtils'

// Colores para los gráficos
const COLORS = ['#0088FE', '#00C49F', '#FFBB28', '#FF8042', '#8884D8', '#82CA9D', '#FFC658', '#FF6B9D'];

export default function ReportesVisitasPage() {
    const { user } = useAuth();
    const { hasPermission } = usePermissions();
    const navigate = useNavigate();
    const { sedesAsignadas, forzado, puedeFiltrar, soloMisSedes, setSoloMisSedes, restringido, cargado: alcanceCargado } = useAlcanceVisitas();
    const [loading, setLoading] = useState(true);
    const [data, setData] = useState(null);
    const [filtros, setFiltros] = useState({
        fecha_desde: '',
        fecha_hasta: '',
        tecnico_ids: '',
        sede_ids: '',
        estado: '',
        tipo: ''
    });

    const [sedes, setSedes] = useState([]);
    const [tecnicos, setTecnicos] = useState([]);

    // Pestaña activa
    const [vistaActual, setVistaActual] = useState('dashboard');

    // Modal de detalle
    const [showDetalleVisita, setShowDetalleVisita] = useState(false);
    const [selectedVisitaId, setSelectedVisitaId] = useState(null);

    // Modal de problemas causados por usuario
    const [showProblemasModal, setShowProblemasModal] = useState(false);

    // Verificar permisos (los técnicos ven solo sus sedes: lo filtra el backend)
    const tieneAccesoReportes = hasPermission('visitas', 'reportes');

    useEffect(() => {
        if (user) cargarOpciones();
    }, [user]);

    useEffect(() => {
        // Esperar el alcance para no pedir el dashboard dos veces (todas / mis sedes)
        if (user && alcanceCargado) cargarDatos();
    }, [user, alcanceCargado, soloMisSedes]);

    const cargarOpciones = async () => {
        try {
            const token = localStorage.getItem('authToken');

            // Cargar sedes y personal con límite alto para traer todos
            const sedesRes = await axios.get(`${API_BASE_URL}/sedes?limit=1000`, {
                headers: { Authorization: `Bearer ${token}` }
            });

            const personalRes = await axios.get(`${API_BASE_URL}/personal?limit=1000`, {
                headers: { Authorization: `Bearer ${token}` }
            });

            const allSedes = sedesRes.data.data.sedes || sedesRes.data.data;
            const allPersonal = personalRes.data.data.personal || personalRes.data.data;

            // Técnicos que hacen visitas: mismos roles que el formulario de visita
            const tecnicosSoporte = allPersonal.filter(p => {
                const rolNombre = p.rol?.nombre?.toLowerCase();
                return rolNombre === 'tecnico sede' || rolNombre === 'sistemas' ||
                    rolNombre === 'soporte técnico' || rolNombre === 'soporte tecnico';
            });

            setSedes(allSedes);
            setTecnicos(tecnicosSoporte);
        } catch (error) {
            // Error silenciado en producción
        }
    };

    const cargarDatos = async () => {
        try {
            setLoading(true);
            const token = localStorage.getItem('authToken');

            const params = new URLSearchParams();
            Object.keys(filtros).forEach(key => {
                if (filtros[key]) params.append(key, filtros[key]);
            });
            if (soloMisSedes) params.append('solo_mis_sedes', 'true');

            const response = await axios.get(`${API_BASE_URL}/visitas/reportes/dashboard?${params}`, {
                headers: { Authorization: `Bearer ${token}` }
            });

            setData(response.data.data);
        } catch (error) {
            // Error silenciado en producción
        } finally {
            setLoading(false);
        }
    };

    const handleFiltroChange = (key, value) => {
        setFiltros(prev => ({ ...prev, [key]: value }));
    };

    const aplicarFiltros = () => {
        cargarDatos();
    };

    const limpiarFiltros = () => {
        setFiltros({
            fecha_desde: '',
            fecha_hasta: '',
            tecnico_ids: '',
            sede_ids: '',
            estado: '',
            tipo: ''
        });
        setTimeout(() => cargarDatos(), 100);
    };

    const handleVerDetalle = (visitaId) => {
        setSelectedVisitaId(visitaId);
        setShowDetalleVisita(true);
    };

    const handleCloseDetalle = () => {
        setShowDetalleVisita(false);
        setSelectedVisitaId(null);
        cargarDatos(); // Recargar por si hubo cambios
    };

    if (loading) {
        return (
            <div className="flex items-center justify-center h-screen">
                <div className="text-center">
                    <div className="inline-block animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mb-4"></div>
                    <p className="text-slate-600">Cargando estadísticas...</p>
                </div>
            </div>
        );
    }

    // Verificar permisos de acceso a reportes
    if (!tieneAccesoReportes) {
        return (
            <div className="flex items-center justify-center h-screen bg-slate-50">
                <div className="text-center max-w-md p-8 bg-white rounded-xl shadow-lg">
                    <div className="mb-4">
                        <svg className="mx-auto h-16 w-16 text-red-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                        </svg>
                    </div>
                    <h2 className="text-2xl font-bold text-slate-900 mb-2">Acceso Denegado</h2>
                    <p className="text-slate-600 mb-6">
                        No tienes permisos para acceder a los reportes de visitas.
                    </p>
                    <button
                        onClick={() => navigate('/visitas')}
                        className="btn-primary"
                    >
                        Volver a Visitas
                    </button>
                </div>
            </div>
        );
    }

    // Filtrar visitas para mostrar solo realizadas o canceladas (excluir programadas)
    const visitasFiltradas = data?.visitas?.filter(v =>
        v.estado === 'realizada' || v.estado === 'cancelada'
    ) || [];

    return (
        <div className="page-shell space-y-6">
            {/* Header */}
            <div className="card-base p-6">
                <h1 className="page-title flex items-center gap-3">
                    <BarChart3 className="h-6 w-6 text-primary-600" />
                    Dashboard de Reportes de Visitas
                </h1>
                <p className="page-description">Estadísticas y análisis de minutas de visitas</p>
            </div>

            {/* Filtros */}
            <div className="card-base p-6">
                <div className="flex flex-col gap-2 mb-4 sm:flex-row sm:items-center sm:justify-between">
                    <h2 className="text-lg font-semibold text-slate-900 flex items-center gap-2">
                        <Search className="h-5 w-5 text-surface-500" />
                        Filtros
                    </h2>
                    <FiltroMisSedes
                        forzado={forzado}
                        puedeFiltrar={puedeFiltrar}
                        soloMisSedes={soloMisSedes}
                        onChange={setSoloMisSedes}
                        cantidadSedes={sedesAsignadas.length}
                    />
                </div>
                <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-6 gap-4">
                    <div>
                        <label className="block text-sm font-medium text-slate-700 mb-1">Desde</label>
                        <input
                            type="date"
                            value={filtros.fecha_desde}
                            onChange={(e) => handleFiltroChange('fecha_desde', e.target.value)}
                            className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
                        />
                    </div>
                    <div>
                        <label className="block text-sm font-medium text-slate-700 mb-1">Hasta</label>
                        <input
                            type="date"
                            value={filtros.fecha_hasta}
                            onChange={(e) => handleFiltroChange('fecha_hasta', e.target.value)}
                            className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
                        />
                    </div>
                    <div>
                        <label className="block text-sm font-medium text-slate-700 mb-1">Sede</label>
                        <select
                            value={filtros.sede_ids}
                            onChange={(e) => handleFiltroChange('sede_ids', e.target.value)}
                            className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
                        >
                            <option value="">Todas</option>
                            {(restringido ? sedesAsignadas : sedes).map(sede => (
                                <option key={sede.id} value={sede.id}>{sede.nombre_sede}</option>
                            ))}
                        </select>
                    </div>
                    <div>
                        <label className="block text-sm font-medium text-slate-700 mb-1">Técnico</label>
                        <select
                            value={filtros.tecnico_ids}
                            onChange={(e) => handleFiltroChange('tecnico_ids', e.target.value)}
                            className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
                        >
                            <option value="">Todos</option>
                            {tecnicos.map(tec => (
                                <option key={tec.id} value={tec.id}>{tec.nombre} {tec.apellido}</option>
                            ))}
                        </select>
                    </div>
                    <div>
                        <label className="block text-sm font-medium text-slate-700 mb-1">Estado</label>
                        <select
                            value={filtros.estado}
                            onChange={(e) => handleFiltroChange('estado', e.target.value)}
                            className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
                        >
                            <option value="">Todos</option>
                            <option value="programada">Programada</option>
                            <option value="realizada">Realizada</option>
                            <option value="cancelada">Cancelada</option>
                        </select>
                    </div>
                    <div>
                        <label className="block text-sm font-medium text-slate-700 mb-1">Tipo</label>
                        <select
                            value={filtros.tipo}
                            onChange={(e) => handleFiltroChange('tipo', e.target.value)}
                            className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
                        >
                            <option value="">Todos</option>
                            <option value="urgencia">Urgencia</option>
                            <option value="solicitud">Solicitud</option>
                            <option value="programada">Programada</option>
                        </select>
                    </div>
                </div>
                <div className="flex flex-col gap-3 mt-4 sm:flex-row">
                    <button
                        onClick={aplicarFiltros}
                        className="btn-accent"
                    >
                        Aplicar Filtros
                    </button>
                    <button
                        onClick={limpiarFiltros}
                        className="btn-secondary"
                    >
                        Limpiar
                    </button>
                </div>
            </div>

            {/* Pestañas */}
            <div className="card-base p-2">
                <div className="flex flex-col gap-2 sm:flex-row">
                    <button
                        onClick={() => setVistaActual('dashboard')}
                        className={`inline-flex items-center justify-center gap-2 px-6 py-3 rounded-lg font-medium transition-colors ${vistaActual === 'dashboard'
                                ? 'bg-blue-600 text-white shadow-md'
                                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                            }`}
                    >
                        <BarChart3 className="h-4 w-4" />
                        Dashboard
                    </button>
                    <button
                        onClick={() => setVistaActual('lista')}
                        className={`inline-flex items-center justify-center gap-2 px-6 py-3 rounded-lg font-medium transition-colors ${vistaActual === 'lista'
                                ? 'bg-blue-600 text-white shadow-md'
                                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                            }`}
                    >
                        <ClipboardList className="h-4 w-4" />
                        Lista de Visitas ({visitasFiltradas.length})
                    </button>
                </div>
            </div>

            {/* Vista Dashboard */}
            {vistaActual === 'dashboard' && (
                <>
                    {/* Métricas Generales */}
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                        <MetricCard
                            title="Total Visitas"
                            value={data?.metricas?.totalVisitas || 0}
                            icon={CalendarDays}
                            color="blue"
                        />
                        <MetricCard
                            title="Visitas Realizadas"
                            value={data?.metricas?.visitasRealizadas || 0}
                            icon={CheckCircle2}
                            color="green"
                        />
                        <MetricCard
                            title="Problemas Resueltos"
                            value={data?.metricas?.problemasResueltos || 0}
                            icon={Wrench}
                            color="purple"
                        />
                        <MetricCard
                            title="Casos Cerrados"
                            value={data?.metricas?.totalCasos || 0}
                            icon={TicketCheck}
                            color="orange"
                        />
                    </div>

                    {/* Gráficos */}
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                        <HorizontalBarChart
                            title="Visitas por Sede"
                            tooltipLabel="Visitas"
                            data={data?.graficos?.sedes}
                            showAll
                            footnote="* No se incluyen las sedes de Córdoba (3), Rosario (2), Neuquén (1), Uruguay (3), Central y Depósito por no ser cubiertas por el equipo técnico."
                        />
                        <HorizontalBarChart title="Casos Cerrados por Sede" tooltipLabel="Casos" data={data?.graficos?.casosPorSede} />
                        <ChartCard title="Visitas por Técnico" data={data?.graficos?.tecnicos} />
                        <ChartCard title="Problemas por Categoría" data={data?.graficos?.categorias} />
                        <ChartCard
                            title="Problemas Causados por Usuario"
                            data={data?.graficos?.problemasUsuario}
                            onSliceClick={(entry) => {
                                if (entry?.causado_por_usuario === true || entry?.name === 'Causado por Usuario') {
                                    setShowProblemasModal(true);
                                }
                            }}
                        />
                    </div>

                    {/* Tabla de Casos Cerrados */}
                    <CasosTable casos={data?.casos} />
                </>
            )}

            {/* Vista Lista de Visitas */}
            {vistaActual === 'lista' && (
                <VisitasTable visitas={visitasFiltradas} onVerDetalle={handleVerDetalle} />
            )}

            {/* Modal de Detalle */}
            {showDetalleVisita && (
                <ModalDetalleVisita
                    visitaId={selectedVisitaId}
                    onClose={handleCloseDetalle}
                />
            )}

            {/* Modal Problemas Causados por Usuario */}
            {showProblemasModal && (
                <ModalProblemasUsuario
                    problemas={data?.graficos?.problemasUsuarioDetalle || []}
                    onClose={() => setShowProblemasModal(false)}
                />
            )}
        </div>
    );
}

// Componente de Métrica
function MetricCard({ title, value, icon: Icon, color }) {
    const colorClasses = {
        blue: 'bg-blue-50 text-blue-600 border-blue-200',
        green: 'bg-green-50 text-green-600 border-green-200',
        purple: 'bg-purple-50 text-purple-600 border-purple-200',
        orange: 'bg-orange-50 text-orange-600 border-orange-200'
    };

    return (
        <div className={`rounded-lg border-2 p-6 ${colorClasses[color]}`}>
            <div className="flex items-center justify-between">
                <div>
                    <p className="text-sm font-medium opacity-75">{title}</p>
                    <p className="text-3xl font-bold mt-2">{value}</p>
                </div>
                <Icon className="h-8 w-8" />
            </div>
        </div>
    );
}

// Bar chart horizontal genérico
// showAll: muestra todos los items en un contenedor scrollable
// sin showAll: muestra top 15
function HorizontalBarChart({ title, data, tooltipLabel = 'Cantidad', showAll = false, footnote = null }) {
    if (!data || data.length === 0) {
        return (
            <div className="bg-white rounded-lg shadow-sm p-6">
                <h3 className="text-lg font-semibold text-slate-900 mb-4">{title}</h3>
                <div className="h-64 flex items-center justify-center text-slate-400">
                    Sin datos disponibles
                </div>
            </div>
        );
    }

    const displayData = showAll ? data : data.slice(0, 15);
    const ROW_HEIGHT = 30;
    const chartHeight = Math.max(200, displayData.length * ROW_HEIGHT + 20);
    const MAX_VISIBLE = 480; // px antes de activar scroll

    const MIN_CHART_WIDTH = 480; // ancho mínimo para que las barras se vean bien

    const chart = (
        <BarChart
            data={displayData}
            layout="vertical"
            height={chartHeight}
            margin={{ top: 4, right: 44, left: 8, bottom: 4 }}
        >
            <CartesianGrid strokeDasharray="3 3" horizontal={false} />
            <XAxis type="number" tick={{ fontSize: 12 }} allowDecimals={false} />
            <YAxis
                type="category"
                dataKey="name"
                width={130}
                tick={{ fontSize: 11 }}
                tickLine={false}
            />
            <Tooltip formatter={(value) => [value, tooltipLabel]} />
            <Bar dataKey="value" radius={[0, 4, 4, 0]} label={{ position: 'right', fontSize: 11 }}>
                {displayData.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                ))}
            </Bar>
        </BarChart>
    );

    return (
        <div className="bg-white rounded-lg shadow-sm p-6">
            <div className="flex items-baseline justify-between mb-1">
                <h3 className="text-lg font-semibold text-slate-900">{title}</h3>
                {!showAll && data.length > 15 && (
                    <span className="text-xs text-slate-400">Top 15 de {data.length}</span>
                )}
                {showAll && (
                    <span className="text-xs text-slate-400">{data.length} sedes</span>
                )}
            </div>
            {showAll && chartHeight > MAX_VISIBLE ? (
                <div className="overflow-y-auto rounded" style={{ maxHeight: MAX_VISIBLE }}>
                    <div className="overflow-x-auto">
                        <div style={{ minWidth: MIN_CHART_WIDTH }}>
                            <ResponsiveContainer width="100%" height={chartHeight}>
                                {chart}
                            </ResponsiveContainer>
                        </div>
                    </div>
                </div>
            ) : (
                <div className="overflow-x-auto">
                    <div style={{ minWidth: MIN_CHART_WIDTH }}>
                        <ResponsiveContainer width="100%" height={chartHeight}>
                            {chart}
                        </ResponsiveContainer>
                    </div>
                </div>
            )}
            {footnote && (
                <p className="text-xs text-slate-400 mt-3 leading-relaxed">{footnote}</p>
            )}
        </div>
    );
}

// Componente de Gráfico
function ChartCard({ title, data, onSliceClick }) {
    if (!data || data.length === 0) {
        return (
            <div className="bg-white rounded-lg shadow-sm p-6">
                <h3 className="text-lg font-semibold text-slate-900 mb-4">{title}</h3>
                <div className="h-64 flex items-center justify-center text-slate-400">
                    Sin datos disponibles
                </div>
            </div>
        );
    }

    return (
        <div className="bg-white rounded-lg shadow-sm p-6">
            <h3 className="text-lg font-semibold text-slate-900 mb-4">{title}</h3>
            {onSliceClick && (
                <p className="text-xs text-slate-400 mb-2">Hacé clic en un sector para ver el detalle</p>
            )}
            <ResponsiveContainer width="100%" height={300}>
                <PieChart>
                    <Pie
                        data={data}
                        cx="50%"
                        cy="50%"
                        labelLine={false}
                        label={({ name, percent }) => `${name}: ${(percent * 100).toFixed(0)}%`}
                        outerRadius={80}
                        fill="#8884d8"
                        dataKey="value"
                        onClick={onSliceClick ? (sliceData) => onSliceClick(sliceData) : undefined}
                        style={onSliceClick ? { cursor: 'pointer' } : undefined}
                    >
                        {data.map((entry, index) => (
                            <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                        ))}
                    </Pie>
                    <Tooltip />
                    <Legend />
                </PieChart>
            </ResponsiveContainer>
        </div>
    );
}

// Componente de Tabla de Casos
function CasosTable({ casos }) {
    const [pagina, setPagina] = useState(1);
    const POR_PAGINA = 20;

    if (!casos || casos.length === 0) {
        return (
            <div className="bg-white rounded-lg shadow-sm p-6">
                <h3 className="text-lg font-semibold text-slate-900 mb-4 flex items-center gap-2">
                    <ClipboardList className="h-5 w-5 text-surface-500" />
                    Casos/Tickets Cerrados
                </h3>
                <div className="text-slate-400 text-center py-8">
                    No hay casos cerrados para mostrar
                </div>
            </div>
        );
    }

    const totalPaginas = Math.ceil(casos.length / POR_PAGINA);
    const casosPagina = casos.slice((pagina - 1) * POR_PAGINA, pagina * POR_PAGINA);

    return (
        <div className="bg-white rounded-lg shadow-sm p-6">
            <div className="flex items-center justify-between mb-4">
                <h3 className="text-lg font-semibold text-slate-900 flex items-center gap-2">
                    <ClipboardList className="h-5 w-5 text-surface-500" />
                    Casos/Tickets Cerrados ({casos.length})
                </h3>
                <span className="text-sm text-slate-500">
                    Página {pagina} de {totalPaginas}
                </span>
            </div>
            <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-slate-200">
                    <thead className="bg-slate-50">
                        <tr>
                            <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">
                                Fecha
                            </th>
                            <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">
                                Caso/Ticket
                            </th>
                            <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">
                                Técnico
                            </th>
                            <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">
                                Sede
                            </th>
                        </tr>
                    </thead>
                    <tbody className="bg-white divide-y divide-slate-200">
                        {casosPagina.map((item) => (
                            <tr key={item.caso} className="hover:bg-slate-50">
                                <td className="px-6 py-4 whitespace-nowrap text-sm text-slate-900">
                                    {new Date(item.fecha_visita).toLocaleDateString('es-AR')}
                                </td>
                                <td className="px-6 py-4 text-sm text-slate-900">
                                    {item.caso}
                                </td>
                                <td className="px-6 py-4 whitespace-nowrap text-sm text-slate-900">
                                    {item.tecnico}
                                </td>
                                <td className="px-6 py-4 whitespace-nowrap text-sm text-slate-900">
                                    {item.sede}
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
            {totalPaginas > 1 && (
                <div className="flex items-center justify-between mt-4 pt-4 border-t border-slate-200">
                    <button
                        onClick={() => setPagina(p => Math.max(1, p - 1))}
                        disabled={pagina === 1}
                        className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                    >
                        ← Anterior
                    </button>
                    <div className="flex gap-1">
                        {Array.from({ length: Math.min(totalPaginas, 7) }, (_, i) => {
                            let pageNum;
                            if (totalPaginas <= 7) {
                                pageNum = i + 1;
                            } else if (pagina <= 4) {
                                pageNum = i + 1;
                            } else if (pagina >= totalPaginas - 3) {
                                pageNum = totalPaginas - 6 + i;
                            } else {
                                pageNum = pagina - 3 + i;
                            }
                            return (
                                <button
                                    key={pageNum}
                                    onClick={() => setPagina(pageNum)}
                                    className={`w-9 h-9 text-sm font-medium rounded-lg transition-colors ${pagina === pageNum
                                        ? 'bg-blue-600 text-white'
                                        : 'text-slate-600 hover:bg-slate-100'
                                    }`}
                                >
                                    {pageNum}
                                </button>
                            );
                        })}
                    </div>
                    <button
                        onClick={() => setPagina(p => Math.min(totalPaginas, p + 1))}
                        disabled={pagina === totalPaginas}
                        className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                    >
                        Siguiente →
                    </button>
                </div>
            )}
        </div>
    );
}

// Componente de Tabla de Visitas
function VisitasTable({ visitas, onVerDetalle }) {
    if (!visitas || visitas.length === 0) {
        return (
            <div className="bg-white rounded-lg shadow-sm p-6">
                <h3 className="text-lg font-semibold text-slate-900 mb-4">📅 Lista de Visitas</h3>
                <div className="text-slate-400 text-center py-8">
                    No hay visitas para mostrar con los filtros seleccionados
                </div>
            </div>
        );
    }

    const getEstadoBadge = (estado) => {
        const styles = {
            programada: 'bg-blue-100 text-blue-800 border-blue-200',
            realizada: 'bg-green-100 text-green-800 border-green-200',
            cancelada: 'bg-slate-100 text-slate-800 border-slate-200',
        };
        const labels = {
            programada: 'Programada',
            realizada: 'Realizada',
            cancelada: 'Cancelada',
        };
        return (
            <span className={`px-2 py-1 rounded-full text-xs font-medium border ${styles[estado] || 'bg-gray-100 text-gray-800'}`}>
                {labels[estado] || estado}
            </span>
        );
    };

    const getTipoBadge = (tipo) => {
        const styles = {
            urgencia: 'bg-red-100 text-red-800',
            solicitud: 'bg-yellow-100 text-yellow-800',
            programada: 'bg-blue-100 text-blue-800',
        };
        const labels = {
            urgencia: 'Urgencia',
            solicitud: 'Solicitud',
            programada: 'Programada',
        };
        return (
            <span className={`px-2 py-1 rounded-full text-xs font-medium ${styles[tipo] || 'bg-gray-100 text-gray-800'}`}>
                {labels[tipo] || tipo}
            </span>
        );
    };

    return (
        <div className="bg-white rounded-lg shadow-sm p-6">
            <h3 className="text-lg font-semibold text-slate-900 mb-4">
                📅 Lista de Visitas ({visitas.length})
            </h3>
            <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-slate-200">
                    <thead className="bg-slate-50">
                        <tr>
                            <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">
                                Fecha
                            </th>
                            <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">
                                Sede
                            </th>
                            <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">
                                Técnico
                            </th>
                            <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">
                                Tipo
                            </th>
                            <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">
                                Estado
                            </th>
                            <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">
                                Informe
                            </th>
                            <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">
                                Acciones
                            </th>
                        </tr>
                    </thead>
                    <tbody className="bg-white divide-y divide-slate-200">
                        {visitas.map((visita) => (
                            <tr key={visita.id} className="hover:bg-slate-50">
                                <td className="px-6 py-4 whitespace-nowrap text-sm text-slate-900">
                                    {aFecha(visita.fecha).toLocaleDateString('es-AR')}
                                </td>
                                <td className="px-6 py-4 text-sm text-slate-900">
                                    {visita.sede}
                                </td>
                                <td className="px-6 py-4 whitespace-nowrap text-sm text-slate-900">
                                    {visita.tecnico}
                                </td>
                                <td className="px-6 py-4 whitespace-nowrap text-sm">
                                    {getTipoBadge(visita.tipo)}
                                </td>
                                <td className="px-6 py-4 whitespace-nowrap text-sm">
                                    {getEstadoBadge(visita.estado)}
                                </td>
                                <td className="px-6 py-4 whitespace-nowrap text-sm text-center">
                                    {visita.tiene_informe ? (
                                        <span className="text-green-600">✓</span>
                                    ) : (
                                        <span className="text-slate-300">-</span>
                                    )}
                                </td>
                                <td className="px-6 py-4 whitespace-nowrap text-sm">
                                    <button
                                        onClick={() => onVerDetalle(visita.id)}
                                        className="text-blue-600 hover:text-blue-800 font-medium"
                                    >
                                        Ver Detalle
                                    </button>
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
        </div>
    );
}

// Modal de problemas causados por usuario
function ModalProblemasUsuario({ problemas, onClose }) {
    const [pagina, setPagina] = useState(1);
    const POR_PAGINA = 15;
    const totalPaginas = Math.ceil(problemas.length / POR_PAGINA);
    const items = problemas.slice((pagina - 1) * POR_PAGINA, pagina * POR_PAGINA);

    return (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
            <div className="bg-white rounded-xl shadow-2xl w-full max-w-3xl max-h-[85vh] flex flex-col">
                <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
                    <div>
                        <h2 className="text-lg font-semibold text-slate-900">Problemas causados por usuarios</h2>
                        <p className="text-sm text-slate-500 mt-0.5">{problemas.length} registro{problemas.length !== 1 ? 's' : ''}</p>
                    </div>
                    <button
                        onClick={onClose}
                        className="p-2 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors"
                    >
                        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                        </svg>
                    </button>
                </div>

                {problemas.length === 0 ? (
                    <div className="flex-1 flex items-center justify-center text-slate-400 py-12">
                        Sin registros disponibles
                    </div>
                ) : (
                    <>
                        <div className="flex-1 overflow-y-auto">
                            <table className="min-w-full divide-y divide-slate-200">
                                <thead className="bg-slate-50 sticky top-0">
                                    <tr>
                                        <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider w-28">Fecha</th>
                                        <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider w-36">Sede</th>
                                        <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">Descripción del problema</th>
                                    </tr>
                                </thead>
                                <tbody className="bg-white divide-y divide-slate-200">
                                    {items.map((item) => (
                                        <tr key={`${item.fecha}-${item.sede}-${item.descripcion}`} className="hover:bg-slate-50">
                                            <td className="px-6 py-4 whitespace-nowrap text-sm text-slate-900">
                                                {item.fecha ? new Date(item.fecha).toLocaleDateString('es-AR') : '-'}
                                            </td>
                                            <td className="px-6 py-4 text-sm text-slate-900">
                                                {item.sede}
                                            </td>
                                            <td className="px-6 py-4 text-sm text-slate-700">
                                                {item.descripcion}
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>

                        {totalPaginas > 1 && (
                            <div className="flex items-center justify-between px-6 py-3 border-t border-slate-200">
                                <button
                                    onClick={() => setPagina(p => Math.max(1, p - 1))}
                                    disabled={pagina === 1}
                                    className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed"
                                >
                                    ← Anterior
                                </button>
                                <span className="text-sm text-slate-500">
                                    Página {pagina} de {totalPaginas}
                                </span>
                                <button
                                    onClick={() => setPagina(p => Math.min(totalPaginas, p + 1))}
                                    disabled={pagina === totalPaginas}
                                    className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed"
                                >
                                    Siguiente →
                                </button>
                            </div>
                        )}
                    </>
                )}
            </div>
        </div>
    );
}
