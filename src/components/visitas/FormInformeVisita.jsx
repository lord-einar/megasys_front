import React, { useState, useEffect, useRef } from 'react';
import { visitasAPI, categoriasProblemasAPI, visitaImagenesAPI, crmAPI } from '../../services/api';
import LoadingOverlay from '../LoadingOverlay';
import Swal from 'sweetalert2';
import { aFecha } from '../../utils/dateUtils'

const FormInformeVisita = ({ visita, onClose, onSave }) => {
    const [checklistItems, setChecklistItems] = useState([]);
    const [checklistExtra, setChecklistExtra] = useState([]);
    const [casosResueltos, setCasosResueltos] = useState([]);
    const [problemasResueltos, setProblemasResueltos] = useState([]);
    const [solicitudesResueltas, setSolicitudesResueltas] = useState([]);
    const [observaciones, setObservaciones] = useState('');
    const [imagenesStaged, setImagenesStaged] = useState([]);
    const [imagenesExistentes, setImagenesExistentes] = useState([]);
    const fileInputRef = useRef(null);

    const [loading, setLoading] = useState(false);
    const [error, setError] = useState(null);
    const [categoriasProblemas, setCategoriasProblemas] = useState([]);

    // Casos CRM vinculados a la visita (con sus tareas)
    const [casosCRM, setCasosCRM] = useState([]); // { numeroCaso, titulo, id, tareas: [...] }
    const [casosCRMLoading, setCasosCRMLoading] = useState(false);
    // Estado por tarea individual: { [tareaId]: { estado: 'pendiente'|'realizado'|'postergado'|'cancelada', observacion } }
    const [tareasEstado, setTareasEstado] = useState({});

    // Inputs temporales
    const [extraInput, setExtraInput] = useState('');
    const [casoInput, setCasoInput] = useState('');
    const [problemaInput, setProblemaInput] = useState({
        descripcion: '',
        categoria_id: '',
        causado_por_usuario: false
    });

    useEffect(() => {
        cargarDatosIniciales();
    }, []);

    const cargarDatosIniciales = async () => {
        try {
            // Cargar checklist y categorías en paralelo
            const [checklistRes, categoriasRes] = await Promise.all([
                visitasAPI.getChecklistItems(),
                categoriasProblemasAPI.list({ activo: true })
            ]);

            if (checklistRes.data) {
                // Si la visita ya tiene informe, pre-cargar el checklist con los valores existentes
                if (visita.informe?.checklist_items) {
                    const checklistConEstados = checklistRes.data.map(item => {
                        const itemGuardado = visita.informe.checklist_items.find(i => i.nombre === item.nombre);
                        return {
                            ...item,
                            completado: itemGuardado ? itemGuardado.completado : false
                        };
                    });
                    setChecklistItems(checklistConEstados);
                } else {
                    setChecklistItems(checklistRes.data.map(item => ({
                        ...item,
                        completado: false
                    })));
                }
            }

            if (categoriasRes.data) {
                setCategoriasProblemas(categoriasRes.data);
                // Establecer categoría por defecto (la primera ordenada o 'otro')
                const categoriaOtro = categoriasRes.data.find(c => c.codigo === 'otro');
                if (categoriaOtro) {
                    setProblemaInput(prev => ({ ...prev, categoria_id: categoriaOtro.id }));
                } else if (categoriasRes.data.length > 0) {
                    setProblemaInput(prev => ({ ...prev, categoria_id: categoriasRes.data[0].id }));
                }
            }

            // Cargar casos CRM vinculados a la visita (con detalle completo incluyendo tareas)
            if (visita.casos_tickets && visita.casos_tickets.length > 0) {
                setCasosCRMLoading(true);
                try {
                    const casosPromises = visita.casos_tickets.map(async (ticket) => {
                        try {
                            // Buscar el caso por ticketnumber
                            const res = await crmAPI.getCasos({ busqueda: ticket, limit: 1 });
                            const data = res?.data || res;
                            const casoBasico = data.casos?.[0];
                            if (!casoBasico) {
                                return { numeroCaso: ticket, titulo: 'Caso no encontrado en CRM', prioridad: null, tareas: [], estado: 'pendiente', observacion: '' };
                            }
                            // Traer detalle completo con tareas
                            const detalle = await crmAPI.getCaso(casoBasico.id);
                            const casoCompleto = detalle?.data || detalle;
                            const estadoPrevio = visita.informe?.casos_crm_estado?.find(c => c.numeroCaso === ticket);
                            return {
                                id: casoCompleto.id,
                                numeroCaso: ticket,
                                titulo: casoCompleto.titulo,
                                prioridad: casoCompleto.prioridad,
                                tareas: casoCompleto.tareas || [],
                                estado: estadoPrevio?.estado || 'pendiente',
                                observacion: estadoPrevio?.observacion || ''
                            };
                        } catch {
                            return { numeroCaso: ticket, titulo: 'Error al consultar CRM', prioridad: null, tareas: [], estado: 'pendiente', observacion: '' };
                        }
                    });
                    const casosResueltosCRM = await Promise.all(casosPromises);
                    setCasosCRM(casosResueltosCRM);
                    // Pre-cargar estado por tarea si hay informe previo
                    if (visita.informe?.casos_crm_estado) {
                        const estadosPrevios = {};
                        for (const c of visita.informe.casos_crm_estado) {
                            if (c.tareaId) {
                                estadosPrevios[c.tareaId] = { estado: c.estado, observacion: c.observacion || '' };
                            }
                        }
                        setTareasEstado(estadosPrevios);
                    }
                } catch (err) {
                    console.error('Error cargando casos CRM:', err);
                } finally {
                    setCasosCRMLoading(false);
                }
            }

            // Pre-cargar datos del informe existente si existe
            if (visita.informe) {
                console.log('📋 Pre-cargando informe existente:', visita.informe);

                if (visita.informe.checklist_extra) {
                    setChecklistExtra(visita.informe.checklist_extra);
                }
                if (visita.informe.casos_resueltos) {
                    setCasosResueltos(visita.informe.casos_resueltos);
                }

                // Verificar ambos nombres posibles (camelCase y snake_case)
                const problemasExistentes = visita.informe.problemasResueltos || visita.informe.problemas_resueltos;
                console.log('🔧 Problemas existentes:', problemasExistentes);

                if (problemasExistentes && problemasExistentes.length > 0) {
                    // Necesitamos agregar el nombre de la categoría desde categoriasRes
                    const problemasConCategoria = problemasExistentes.map((prob, idx) => {
                        const categoria = categoriasRes.data?.find(c => c.id === prob.categoria_id);
                        return {
                            _key: `loaded-${idx}-${prob.categoria_id}`,
                            descripcion: prob.descripcion,
                            categoria_id: prob.categoria_id,
                            causado_por_usuario: prob.causado_por_usuario || false,
                            categoria_nombre: categoria?.nombre || prob.categoriaProblema?.nombre || 'Sin categoría'
                        };
                    });
                    console.log('✅ Problemas pre-cargados:', problemasConCategoria);
                    setProblemasResueltos(problemasConCategoria);
                }

                if (visita.informe.solicitudes_resueltas) {
                    setSolicitudesResueltas(visita.informe.solicitudes_resueltas);
                }
                if (visita.informe.observaciones) {
                    setObservaciones(visita.informe.observaciones);
                }
                if (visita.informe.imagenes) {
                    setImagenesExistentes(visita.informe.imagenes);
                }
            }
        } catch (err) {
            console.error('Error cargando datos iniciales:', err);
        }
    };

    const handleChecklistChange = (index) => {
        const newItems = [...checklistItems];
        newItems[index].completado = !newItems[index].completado;
        setChecklistItems(newItems);
    };

    const handleAddExtra = () => {
        if (extraInput.trim()) {
            setChecklistExtra([...checklistExtra, { nombre: extraInput, completado: true }]);
            setExtraInput('');
        }
    };

    const handleAddCaso = () => {
        if (casoInput.trim()) {
            setCasosResueltos([...casosResueltos, casoInput.trim()]);
            setCasoInput('');
        }
    };

    const handleAddProblema = () => {
        if (problemaInput.descripcion.trim() && problemaInput.categoria_id) {
            // Encontrar la categoría para guardar también el nombre
            const categoria = categoriasProblemas.find(c => c.id === problemaInput.categoria_id);
            setProblemasResueltos([...problemasResueltos, {
                ...problemaInput,
                _key: `prob-${Date.now()}-${Math.random()}`,
                categoria_nombre: categoria?.nombre || 'Sin categoría'
            }]);
            // Resetear con la categoría "otro" por defecto
            const categoriaOtro = categoriasProblemas.find(c => c.codigo === 'otro');
            setProblemaInput({
                descripcion: '',
                categoria_id: categoriaOtro?.id || categoriasProblemas[0]?.id || '',
                causado_por_usuario: false
            });
        }
    };

    const handleAgregarImagen = (e) => {
        const files = Array.from(e.target.files || []);
        e.target.value = '';
        const nuevas = files.map(file => ({ file, previewUrl: URL.createObjectURL(file) }));
        setImagenesStaged(prev => [...prev, ...nuevas]);
    };

    const handleQuitarStagedImagen = (index) => {
        setImagenesStaged(prev => {
            URL.revokeObjectURL(prev[index].previewUrl);
            return prev.filter((_, i) => i !== index);
        });
    };

    const handleEliminarImagenExistente = async (imagenId) => {
        if (!window.confirm('¿Eliminar esta imagen?')) return;
        try {
            await visitaImagenesAPI.delete(visita.id, imagenId);
            setImagenesExistentes(prev => prev.filter(img => img.id !== imagenId));
        } catch (err) {
            alert('Error al eliminar la imagen: ' + (err.message || 'Error desconocido'));
        }
    };

    const handleSolicitudToggle = (id) => {
        if (solicitudesResueltas.includes(id)) {
            setSolicitudesResueltas(solicitudesResueltas.filter(sid => sid !== id));
        } else {
            setSolicitudesResueltas([...solicitudesResueltas, id]);
        }
    };

    const ACCION_POR_ESTADO = { realizado: 'completar', cancelada: 'cancelar', postergado: 'postergar' };

    /**
     * Envía a Dynamics los cambios de cada tarea. Solo actúa sobre tareas que
     * siguen abiertas en el CRM y que cambiaron respecto del informe anterior:
     * así editar un informe no repite comentarios ni intenta cerrar tareas ya
     * cerradas. Devuelve las tareas que fallaron para avisarle al usuario.
     */
    const sincronizarTareasCRM = async () => {
        const tareasAbiertas = new Map();
        for (const caso of casosCRM) {
            for (const tarea of caso.tareas || []) {
                if (tarea.estadoCodigo === 0) tareasAbiertas.set(tarea.id, { asunto: tarea.asunto, numeroCaso: caso.numeroCaso });
            }
        }
        const previos = new Map((visita.informe?.casos_crm_estado || []).map(c => [c.tareaId, c]));
        const fallos = [];

        for (const [tareaId, ts] of Object.entries(tareasEstado)) {
            const accion = ACCION_POR_ESTADO[ts.estado];
            const tarea = tareasAbiertas.get(tareaId);
            if (!accion || !tarea) continue;

            const previo = previos.get(tareaId);
            const observacion = (ts.observacion || '').trim();
            const sinCambios = previo && previo.estado === ts.estado && (previo.observacion || '').trim() === observacion;
            // Sin cambios: el comentario ya se envió. Si la tarea sigue abierta y
            // debía cerrarse, se reintenta solo el cambio de estado.
            if (sinCambios && accion === 'postergar') continue;

            try {
                await crmAPI.resolverTarea(tareaId, accion, sinCambios ? '' : observacion);
            } catch (e) {
                fallos.push({ ...tarea, mensaje: e.message || 'Error desconocido' });
            }
        }
        return fallos;
    };

    const handleSubmit = async (e) => {
        e.preventDefault();

        // Validar que al menos un item del checklist esté marcado
        if (!checklistItems.some(i => i.completado) && checklistExtra.length === 0) {
            setError('Debes marcar al menos un item del checklist.');
            return;
        }

        // Verificar si hay items sin completar
        const itemsSinCompletar = checklistItems.filter(i => !i.completado);

        if (itemsSinCompletar.length > 0) {
            // Mostrar advertencia de items sin completar
            const warningResult = await Swal.fire({
                title: '⚠️ Items sin completar',
                html: `
                    <p>Hay <strong>${itemsSinCompletar.length} item(s)</strong> del checklist sin marcar:</p>
                    <ul style="text-align: left; margin: 15px 0; padding-left: 20px;">
                        ${itemsSinCompletar.map(item => `<li>${item.nombre}</li>`).join('')}
                    </ul>
                    <p style="margin-top: 15px;">¿Deseas continuar de todas formas?</p>
                `,
                icon: 'warning',
                showCancelButton: true,
                confirmButtonColor: '#f59e0b',
                cancelButtonColor: '#6b7280',
                confirmButtonText: 'Sí, continuar',
                cancelButtonText: 'Cancelar',
                backdrop: true,
                allowOutsideClick: false
            });

            if (!warningResult.isConfirmed) {
                return;
            }
        }

        const esEdicion = !!visita.informe;
        const result = await Swal.fire({
            title: esEdicion ? '¿Actualizar informe?' : '¿Finalizar visita?',
            html: esEdicion
                ? 'Se actualizará el informe de la visita.<br/><br/>¿Confirmas los cambios?'
                : 'Se enviará la minuta a <strong>Infraestructura</strong> y a la <strong>Sede</strong>.<br/><br/>¿Confirmas que la visita está terminada?',
            icon: 'question',
            showCancelButton: true,
            confirmButtonColor: '#10b981',
            cancelButtonColor: '#6b7280',
            confirmButtonText: esEdicion ? 'Sí, actualizar' : 'Sí, finalizar',
            cancelButtonText: 'Cancelar',
            backdrop: true,
            allowOutsideClick: false
        });

        if (!result.isConfirmed) {
            return;
        }

        setLoading(true);
        setError(null);

        try {
            const payload = {
                checklist_items: checklistItems.map(i => ({ nombre: i.nombre, completado: i.completado })),
                checklist_extra: checklistExtra,
                casos_resueltos: casosResueltos,
                problemas_resueltos: problemasResueltos.map(p => ({
                    descripcion: p.descripcion,
                    categoria_id: p.categoria_id,
                    causado_por_usuario: p.causado_por_usuario
                })),
                solicitudes_resueltas: solicitudesResueltas,
                casos_crm_estado: Object.entries(tareasEstado)
                    .filter(([, ts]) => ts.estado !== 'pendiente')
                    .map(([tareaId, ts]) => {
                        // Buscar el caso y tarea para enriquecer el payload
                        let numeroCaso = '', titulo = '', tareaAsunto = '';
                        for (const caso of casosCRM) {
                            const tarea = (caso.tareas || []).find(t => t.id === tareaId);
                            if (tarea) {
                                numeroCaso = caso.numeroCaso;
                                titulo = caso.titulo;
                                tareaAsunto = tarea.asunto;
                                break;
                            }
                        }
                        return {
                            tareaId,
                            tareaAsunto,
                            numeroCaso,
                            titulo,
                            estado: ts.estado,
                            observacion: ts.observacion || null
                        };
                    }),
                observaciones
            };

            console.log('📤 Enviando payload:', payload);
            console.log('📤 Problemas en el estado:', problemasResueltos);

            await visitasAPI.marcarRealizada(visita.id, payload);

            // Acciones en Dynamics por tarea. El backend escribe primero el
            // comentario (con el autor de la sesión) y después completa o cancela.
            const fallosCRM = await sincronizarTareasCRM();

            // Subir imágenes staged
            for (const { file } of imagenesStaged) {
                await visitaImagenesAPI.upload(visita.id, file);
            }
            imagenesStaged.forEach(({ previewUrl }) => URL.revokeObjectURL(previewUrl));

            if (fallosCRM.length > 0) {
                const escapar = (t) => String(t ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
                await Swal.fire({
                    icon: 'warning',
                    title: 'El informe se guardó, pero el CRM no se actualizó del todo',
                    html: `<p>Estas tareas no se pudieron actualizar en Dynamics. Volvé a abrir el informe y guardalo para reintentar, o actualizalas desde Soporte CRM.</p>
                        <ul style="text-align:left;margin-top:12px">${fallosCRM.map(f =>
                            `<li style="margin-bottom:8px"><strong>${escapar(f.numeroCaso)}</strong>: ${escapar(f.asunto)}<br/><small>${escapar(f.mensaje)}</small></li>`).join('')}</ul>`,
                    confirmButtonText: 'Entendido'
                });
            }

            onSave();
            onClose();
        } catch (err) {
            setError(err.message || 'Error guardando el informe');
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm overflow-y-auto h-full w-full z-50 flex items-center justify-center">
            <div className="relative bg-white rounded-xl shadow-2xl max-w-4xl w-full m-4 max-h-[90vh] overflow-y-auto">
                {loading && <LoadingOverlay message={visita.informe ? "Actualizando informe..." : "Guardando informe y enviando minuta..."} />}

                <div className="flex justify-between items-center px-6 py-5 border-b border-slate-200 bg-emerald-50/50 rounded-t-xl">
                    <div>
                        <h3 className="text-xl font-bold text-emerald-800">
                            {visita.informe ? 'Editar Informe de Visita' : 'Completar Informe de Visita'}
                        </h3>
                        <p className="text-sm text-emerald-600">{visita.sedePrincipal?.nombre_sede} - {aFecha(visita.fecha).toLocaleDateString()}</p>
                    </div>
                    <button
                        onClick={onClose}
                        className="text-slate-400 hover:text-slate-600 transition-colors p-1 hover:bg-slate-100 rounded-full focus:outline-none focus:ring-2 focus:ring-blue-500"
                        aria-label="Cerrar formulario"
                    >
                        <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" />
                        </svg>
                    </button>
                </div>

                {/* Banner de advertencia para ediciones */}
                {visita.informe && (
                    <div className="mx-6 mt-4 bg-yellow-50 border-l-4 border-yellow-500 p-4 rounded-r-lg">
                        <div className="flex items-start gap-3">
                            <svg className="w-5 h-5 text-yellow-600 flex-shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                            </svg>
                            <div className="flex-1">
                                <h4 className="text-sm font-bold text-yellow-900 mb-1">
                                    ⚠️ Modo de Edición
                                </h4>
                                <p className="text-xs text-yellow-800">
                                    Está editando un informe existente. Todos los cambios realizados quedarán registrados en el historial de ediciones con su nombre y fecha.
                                </p>
                            </div>
                        </div>
                    </div>
                )}

                <form onSubmit={handleSubmit} className="p-6 space-y-8">
                    {error && (
                        <div className="bg-red-50 border-l-4 border-red-400 p-4 rounded">
                            <p className="text-red-700 font-medium">{error}</p>
                        </div>
                    )}

                    {/* 1. Checklist */}
                    <section>
                        <h4 className="text-lg font-semibold text-slate-900 border-b border-slate-200 pb-2 mb-4">1. Checklist de Control</h4>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            {checklistItems.map((item, index) => (
                                <label key={item.nombre} className="flex items-start space-x-3 p-3 border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer transition-colors">
                                    <input
                                        type="checkbox"
                                        checked={item.completado}
                                        onChange={() => handleChecklistChange(index)}
                                        className="h-5 w-5 text-emerald-600 rounded border-slate-300 focus:ring-2 focus:ring-emerald-500 mt-0.5"
                                    />
                                    <div>
                                        <span className="font-medium text-slate-900">{item.nombre}</span>
                                        {item.descripcion && <p className="text-xs text-slate-500">{item.descripcion}</p>}
                                    </div>
                                </label>
                            ))}
                        </div>

                        <div className="mt-4">
                            <label className="text-sm font-medium text-slate-700">Agregar item adicional</label>
                            <div className="flex gap-2 mt-1">
                                <input
                                    type="text"
                                    value={extraInput}
                                    onChange={(e) => setExtraInput(e.target.value)}
                                    placeholder="Ej: Revisión de cableado extra"
                                    className="input flex-1"
                                />
                                <button type="button" onClick={handleAddExtra} className="btn btn-secondary">Agregar</button>
                            </div>
                            <div className="mt-2 space-y-1">
                                {checklistExtra.map((item) => (
                                    <div key={item.nombre} className="flex items-center text-sm text-emerald-700 bg-emerald-50 border border-emerald-100 px-3 py-1.5 rounded-lg w-fit">
                                        <svg className="w-4 h-4 mr-1.5" fill="currentColor" viewBox="0 0 20 20">
                                            <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
                                        </svg>
                                        {item.nombre} <span className="text-emerald-600 ml-1">(Adicional)</span>
                                    </div>
                                ))}
                            </div>
                        </div>
                    </section>

                    {/* 2. Tareas CRM */}
                    {(casosCRM.length > 0 || casosCRMLoading) && (
                        <section>
                            <h4 className="text-lg font-semibold text-slate-900 border-b border-slate-200 pb-2 mb-4">2. Tareas CRM</h4>
                            {casosCRMLoading ? (
                                <div className="flex items-center gap-2 text-sm text-slate-500 py-4">
                                    <div className="w-4 h-4 rounded-full border-2 border-slate-300 border-t-blue-500 animate-spin"></div>
                                    Cargando tareas del CRM...
                                </div>
                            ) : (
                                <div className="space-y-4">
                                    {casosCRM.map(caso => {
                                        const tareasAbiertas = (caso.tareas || []).filter(t => t.estadoCodigo === 0);
                                        if (tareasAbiertas.length === 0) return null;
                                        return (
                                            <div key={caso.numeroCaso}>
                                                {/* Caso header compacto */}
                                                <div className="flex items-center gap-2 mb-2">
                                                    <span className="font-mono text-xs text-blue-600 font-bold bg-blue-50 px-2 py-0.5 rounded border border-blue-100">{caso.numeroCaso}</span>
                                                    <span className="text-sm text-slate-600 truncate">{caso.titulo}</span>
                                                </div>
                                                {/* Tareas individuales */}
                                                <div className="space-y-2">
                                                    {tareasAbiertas.map(tarea => {
                                                        const ts = tareasEstado[tarea.id] || { estado: 'pendiente', observacion: '' };
                                                        return (
                                                            <div key={tarea.id} className={`border rounded-lg p-3 transition-colors ${
                                                                ts.estado === 'realizado' ? 'bg-emerald-50 border-emerald-200' :
                                                                ts.estado === 'cancelada' ? 'bg-red-50 border-red-200' :
                                                                ts.estado === 'postergado' ? 'bg-amber-50 border-amber-200' :
                                                                'bg-white border-slate-200'
                                                            }`}>
                                                                <div className="flex items-start justify-between gap-3">
                                                                    <div className="min-w-0 flex-1">
                                                                        <p className="text-sm font-medium text-slate-800">{tarea.asunto}</p>
                                                                        <div className="flex gap-3 mt-1 text-[10px] text-slate-400">
                                                                            {tarea.asignadoA && <span>Asignado: {tarea.asignadoA}</span>}
                                                                            {tarea.vencimiento && (
                                                                                <span className={new Date(tarea.vencimiento) < new Date() ? 'text-rose-500 font-semibold' : ''}>
                                                                                    Vence: {new Date(tarea.vencimiento).toLocaleDateString('es-AR', { day: 'numeric', month: 'short' })}
                                                                                </span>
                                                                            )}
                                                                        </div>
                                                                    </div>
                                                                    <div className="flex gap-1.5 shrink-0">
                                                                        <button
                                                                            type="button"
                                                                            onClick={() => setTareasEstado(prev => ({ ...prev, [tarea.id]: { ...prev[tarea.id], estado: 'realizado' } }))}
                                                                            className={`px-2.5 py-1 rounded text-[11px] font-semibold transition-colors ${
                                                                                ts.estado === 'realizado'
                                                                                    ? 'bg-emerald-600 text-white'
                                                                                    : 'bg-slate-100 text-slate-600 hover:bg-emerald-100 hover:text-emerald-700'
                                                                            }`}
                                                                        >
                                                                            ✓ Realizado
                                                                        </button>
                                                                        <button
                                                                            type="button"
                                                                            onClick={() => setTareasEstado(prev => ({ ...prev, [tarea.id]: { ...prev[tarea.id], estado: 'postergado' } }))}
                                                                            className={`px-2.5 py-1 rounded text-[11px] font-semibold transition-colors ${
                                                                                ts.estado === 'postergado'
                                                                                    ? 'bg-amber-500 text-white'
                                                                                    : 'bg-slate-100 text-slate-600 hover:bg-amber-100 hover:text-amber-700'
                                                                            }`}
                                                                        >
                                                                            ⏳ Postergado
                                                                        </button>
                                                                        <button
                                                                            type="button"
                                                                            onClick={() => setTareasEstado(prev => ({ ...prev, [tarea.id]: { ...prev[tarea.id], estado: 'cancelada' } }))}
                                                                            className={`px-2.5 py-1 rounded text-[11px] font-semibold transition-colors ${
                                                                                ts.estado === 'cancelada'
                                                                                    ? 'bg-red-600 text-white'
                                                                                    : 'bg-slate-100 text-slate-600 hover:bg-red-100 hover:text-red-600'
                                                                            }`}
                                                                        >
                                                                            ✕ Cancelada
                                                                        </button>
                                                                    </div>
                                                                </div>
                                                                {/* Observación */}
                                                                {ts.estado !== 'pendiente' && (
                                                                    <div className="mt-2">
                                                                        <textarea
                                                                            value={ts.observacion || ''}
                                                                            onChange={(e) => setTareasEstado(prev => ({
                                                                                ...prev,
                                                                                [tarea.id]: { ...prev[tarea.id], observacion: e.target.value }
                                                                            }))}
                                                                            placeholder={
                                                                                ts.estado === 'realizado' ? 'Observaciones sobre la resolución...' :
                                                                                ts.estado === 'postergado' ? 'Motivo de la postergación...' :
                                                                                'Motivo de la cancelación...'
                                                                            }
                                                                            rows="2"
                                                                            className="textarea w-full text-sm"
                                                                        />
                                                                    </div>
                                                                )}
                                                                {/* Aviso */}
                                                                {ts.estado === 'realizado' && (
                                                                    <p className="mt-1.5 text-[11px] text-emerald-600 font-medium">Se completará esta tarea en el CRM al guardar</p>
                                                                )}
                                                                {ts.estado === 'cancelada' && (
                                                                    <p className="mt-1.5 text-[11px] text-red-600 font-medium">Se cancelará esta tarea en el CRM al guardar</p>
                                                                )}
                                                            </div>
                                                        );
                                                    })}
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            )}
                        </section>
                    )}

                    {/* 3. Problemas Resueltos */}
                    <section>
                        <h4 className="text-lg font-semibold text-slate-900 border-b border-slate-200 pb-2 mb-4">3. Problemas Resueltos</h4>
                        <div className="bg-slate-50 p-4 rounded-lg border border-slate-200 space-y-3">
                            <input
                                type="text"
                                value={problemaInput.descripcion}
                                onChange={(e) => setProblemaInput({ ...problemaInput, descripcion: e.target.value })}
                                placeholder="Descripción del problema resuelto"
                                className="input w-full"
                            />
                            <div className="flex gap-4">
                                <select
                                    value={problemaInput.categoria_id}
                                    onChange={(e) => setProblemaInput({ ...problemaInput, categoria_id: e.target.value })}
                                    className="select flex-1"
                                >
                                    <option value="">Seleccionar categoría...</option>
                                    {categoriasProblemas.map(cat => (
                                        <option key={cat.id} value={cat.id}>
                                            {cat.nombre}
                                        </option>
                                    ))}
                                </select>
                                <label className="flex items-center space-x-2">
                                    <input
                                        type="checkbox"
                                        checked={problemaInput.causado_por_usuario}
                                        onChange={(e) => setProblemaInput({ ...problemaInput, causado_por_usuario: e.target.checked })}
                                        className="h-4 w-4 text-blue-600 rounded border-slate-300 focus:ring-2 focus:ring-blue-500"
                                    />
                                    <span className="text-sm text-slate-700">Causado por usuario</span>
                                </label>
                                <button type="button" onClick={handleAddProblema} className="btn btn-primary">
                                    Agregar
                                </button>
                            </div>
                        </div>

                        <div className="mt-4 space-y-2">
                            {problemasResueltos.map((prob, i) => (
                                <div key={prob._key} className="flex justify-between items-center bg-white border border-slate-200 p-3 rounded-lg shadow-sm hover:shadow-md transition-shadow">
                                    <div>
                                        <p className="font-medium text-slate-900">{prob.descripcion}</p>
                                        <div className="flex gap-2 text-xs mt-1">
                                            <span className="badge badge-primary">{prob.categoria_nombre}</span>
                                            {prob.causado_por_usuario && <span className="badge badge-danger">Usuario</span>}
                                        </div>
                                    </div>
                                    <button
                                        type="button"
                                        onClick={() => setProblemasResueltos(problemasResueltos.filter((_, idx) => idx !== i))}
                                        className="text-red-500 hover:text-red-700 p-2 hover:bg-red-50 rounded-full transition-colors"
                                        aria-label="Eliminar problema"
                                    >
                                        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" />
                                        </svg>
                                    </button>
                                </div>
                            ))}
                        </div>
                    </section>

                    {/* 3. Solicitudes Pre-Visita */}
                    {visita.solicitudesPrevias && visita.solicitudesPrevias.length > 0 && (
                        <section>
                            <h4 className="text-lg font-medium text-gray-900 border-b pb-2 mb-4">4. Solicitudes Pre-Visita</h4>
                            <div className="space-y-2">
                                {visita.solicitudesPrevias.map(sol => (
                                    <label key={sol.id} className={`flex items-start space-x-3 p-3 border rounded cursor-pointer ${solicitudesResueltas.includes(sol.id) ? 'bg-green-50 border-green-200' : 'bg-white'}`}>
                                        <input
                                            type="checkbox"
                                            checked={solicitudesResueltas.includes(sol.id)}
                                            onChange={() => handleSolicitudToggle(sol.id)}
                                            className="h-5 w-5 text-green-600 mt-1"
                                        />
                                        <div className="flex-1">
                                            <div className="flex justify-between">
                                                <span className="font-medium">{sol.solicitante_nombre}</span>
                                                <span className="text-xs text-gray-500">{new Date(sol.fecha_solicitud).toLocaleDateString()}</span>
                                            </div>
                                            <p className="text-sm text-gray-600 mt-1">{sol.descripcion}</p>
                                        </div>
                                    </label>
                                ))}
                            </div>
                        </section>
                    )}

                    {/* 4. Casos Resueltos */}
                    <section>
                        <h4 className="text-lg font-medium text-gray-900 border-b pb-2 mb-4">5. Casos/Tickets Resueltos</h4>
                        <div className="flex gap-2">
                            <input
                                type="text"
                                value={casoInput}
                                onChange={(e) => setCasoInput(e.target.value)}
                                onKeyPress={(e) => {
                                    if (e.key === 'Enter') {
                                        e.preventDefault();
                                        handleAddCaso();
                                    }
                                }}
                                placeholder="Nro Ticket (ej: CRM-123) - Presiona Enter para agregar"
                                className="border p-2 rounded flex-1"
                            />
                            <button type="button" onClick={handleAddCaso} className="bg-gray-200 px-4 py-2 rounded">Agregar</button>
                        </div>
                        <div className="mt-2 flex flex-wrap gap-2">
                            {casosResueltos.map((caso, i) => (
                                <span key={caso} className="bg-purple-100 text-purple-800 px-3 py-1 rounded flex items-center gap-2">
                                    {caso}
                                    <button type="button" onClick={() => setCasosResueltos(casosResueltos.filter((_, idx) => idx !== i))}>&times;</button>
                                </span>
                            ))}
                        </div>
                    </section>

                    {/* 5. Observaciones */}
                    <section>
                        <h4 className="text-lg font-semibold text-slate-900 border-b border-slate-200 pb-2 mb-4">6. Observaciones Finales</h4>
                        <textarea
                            value={observaciones}
                            onChange={(e) => setObservaciones(e.target.value)}
                            rows="3"
                            className="textarea w-full"
                            placeholder="Comentarios generales sobre la visita..."
                        />
                    </section>

                    {/* 6. Imágenes */}
                    <section>
                        <h4 className="text-lg font-semibold text-slate-900 border-b border-slate-200 pb-2 mb-4">7. Imágenes</h4>
                        <p className="text-xs text-slate-500 mb-3">Adjuntá fotos del equipo, problemas encontrados o trabajo realizado.</p>

                        {/* Imágenes existentes (modo edición) */}
                        {imagenesExistentes.length > 0 && (
                            <div className="mb-3">
                                <p className="text-xs font-medium text-slate-600 mb-2">Imágenes guardadas ({imagenesExistentes.length}):</p>
                                <div className="grid grid-cols-4 gap-2">
                                    {imagenesExistentes.map(img => (
                                        <div key={img.id} className="relative group rounded-lg overflow-hidden border border-slate-200 aspect-square bg-slate-100">
                                            <img src={img.signed_url || img.url} alt={img.nombre_original || 'Imagen'} className="w-full h-full object-cover" />
                                            <button
                                                type="button"
                                                onClick={() => handleEliminarImagenExistente(img.id)}
                                                className="absolute top-1 right-1 w-6 h-6 bg-red-500 text-white rounded-full flex items-center justify-center text-xs font-bold opacity-0 group-hover:opacity-100 transition-opacity hover:bg-red-600"
                                            >×</button>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        )}

                        {/* Imágenes nuevas staged */}
                        {imagenesStaged.length > 0 && (
                            <div className="mb-3">
                                <p className="text-xs font-medium text-slate-600 mb-2">Nuevas imágenes a subir ({imagenesStaged.length}):</p>
                                <div className="grid grid-cols-4 gap-2">
                                    {imagenesStaged.map(({ previewUrl }, index) => (
                                        <div key={previewUrl} className="relative group rounded-lg overflow-hidden border border-blue-300 aspect-square bg-slate-100">
                                            <img src={previewUrl} alt="Nueva imagen" className="w-full h-full object-cover" />
                                            <button
                                                type="button"
                                                onClick={() => handleQuitarStagedImagen(index)}
                                                className="absolute top-1 right-1 w-6 h-6 bg-red-500 text-white rounded-full flex items-center justify-center text-xs font-bold opacity-0 group-hover:opacity-100 transition-opacity hover:bg-red-600"
                                            >×</button>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        )}

                        <button
                            type="button"
                            onClick={() => fileInputRef.current?.click()}
                            className="flex items-center gap-2 px-4 py-2 bg-slate-100 border border-slate-300 text-slate-700 rounded-lg text-sm font-medium hover:bg-slate-200 transition-colors"
                        >
                            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
                            </svg>
                            Agregar imagen
                        </button>
                        <input
                            ref={fileInputRef}
                            type="file"
                            accept="image/jpeg,image/png,image/webp,image/gif"
                            multiple
                            className="hidden"
                            onChange={handleAgregarImagen}
                        />
                    </section>

                    <div className="flex justify-end gap-3 pt-6 border-t border-slate-200">
                        <button
                            type="button"
                            onClick={onClose}
                            className="btn btn-secondary px-6"
                        >
                            Cancelar
                        </button>
                        <button
                            type="submit"
                            disabled={loading}
                            className="btn btn-success px-6 flex items-center gap-2"
                        >
                            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 13l4 4L19 7" />
                            </svg>
                            {loading
                                ? (visita.informe ? 'Guardando...' : 'Finalizando...')
                                : (visita.informe ? 'Actualizar Informe' : 'Finalizar Visita y Enviar Minuta')
                            }
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
};

export default FormInformeVisita;
