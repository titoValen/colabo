import { useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router";
import { Tldraw, createShapeId, toRichText } from "tldraw";
import "tldraw/tldraw.css";
import { useAuth } from "@/hooks/useAuth";
import { apiFetch } from "@/services/api";
import Loading from "@components/shared/Loading";
import ArrowBackIcon from "@/assets/icons/arrowBackRounded.svg";
import "@/styles/groups/group-workspace.css";

const TOOLS = [
  { type: "event", label: "Juntada", description: "Fecha, lugar y asistentes", color: "red", icon: "●" },
  { type: "task", label: "Tareas", description: "Responsabilidades y vencimientos", color: "blue", icon: "✓" },
  { type: "poll", label: "Encuesta", description: "Decisiones del grupo", color: "violet", icon: "?" },
  { type: "agreement", label: "Acuerdo", description: "Reglas y compromisos", color: "orange", icon: "◆" },
  { type: "calendar", label: "Calendario", description: "Fechas importantes", color: "green", icon: "□" },
  { type: "note", label: "Nota", description: "Ideas y recordatorios", color: "yellow", icon: "–" },
];

const INITIAL_MODULES = [
  { tool: "task", x: 80, y: 90, text: "Lavar los platos\nResponsable: rotativo\nCada domingo" },
  { tool: "poll", x: 390, y: 110, text: "¿Qué día hacemos\nla limpieza general?" },
  { tool: "agreement", x: 700, y: 80, text: "Acuerdo de convivencia\nAvisar antes de invitar" },
  { tool: "calendar", x: 170, y: 370, text: "Próxima reunión\nViernes 20:00" },
  { tool: "note", x: 550, y: 350, text: "Ideas para organizarnos\nAgregar turnos y gastos" },
];

const EMPTY_EVENT = { title: "", description: "", date: "", time: "20:00" };

function getTool(type) {
  return TOOLS.find((tool) => tool.type === type) ?? TOOLS[0];
}

function formatEventDate(value) {
  if (!value) return "Fecha por definir";
  return new Intl.DateTimeFormat("es", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }).format(new Date(value));
}

function eventDraftFromEvent(event) {
  const date = new Date(event.starts_at);
  return {
    title: event.title ?? "",
    description: event.description ?? "",
    date: Number.isNaN(date.getTime()) ? "" : date.toISOString().slice(0, 10),
    time: Number.isNaN(date.getTime()) ? "20:00" : date.toTimeString().slice(0, 5),
  };
}

function eventShapeText(event) {
  return `JUNTADA\n${event.title}\n${formatEventDate(event.starts_at)}\n${event.description || "Toca editar para agregar detalles"}`;
}

function createModule(editor, type, x, y, text) {
  const tool = getTool(type);
  editor.createShape({
    id: createShapeId(),
    type: "geo",
    x,
    y,
    props: {
      geo: "rectangle",
      w: 240,
      h: 150,
      color: tool.color,
      fill: "solid",
      dash: "draw",
      size: "m",
      font: "sans",
      align: "start",
      verticalAlign: "start",
      richText: toRichText(`${tool.label}\n\n${text}`),
    },
  });
}

function createEventShape(editor, event, position = {}) {
  const shapeId = createShapeId();
  editor.createShape({
    id: shapeId,
    type: "geo",
    x: position.x ?? 850,
    y: position.y ?? 330,
    props: {
      geo: "rectangle",
      w: 280,
      h: 170,
      color: "red",
      fill: "solid",
      dash: "draw",
      size: "m",
      font: "sans",
      align: "start",
      verticalAlign: "start",
      richText: toRichText(eventShapeText(event)),
    },
    meta: { colaboType: "event", eventId: event.id },
  });
  return shapeId;
}

function updateEventShape(editor, shapeId, event) {
  if (!shapeId) return;
  editor.updateShape({
    id: shapeId,
    type: "geo",
    props: { richText: toRichText(eventShapeText(event)) },
  });
}

function EventEditorPanel({ draft, event, saving, error, onChange, onClose, onSave }) {
  return (
    <aside className="workspace-event-panel" aria-label="Editor de juntada">
      <div className="workspace-event-panel-heading">
        <div>
          <span className="workspace-eyebrow">Módulo de grupo</span>
          <h2>{event ? "Editar juntada" : "Nueva juntada"}</h2>
        </div>
        <button type="button" className="workspace-panel-close" onClick={onClose} aria-label="Cerrar editor">×</button>
      </div>
      <p className="workspace-event-intro">Organiza una salida, reunión o actividad y deja claro quién participa.</p>
      <form className="workspace-event-form" onSubmit={onSave}>
        <label>Título<input required maxLength="255" value={draft.title} onChange={(e) => onChange("title", e.target.value)} placeholder="Ej. Asado del sábado" /></label>
        <label>Descripción<textarea rows="3" value={draft.description} onChange={(e) => onChange("description", e.target.value)} placeholder="¿Qué hay que llevar o preparar?" /></label>
        <div className="workspace-event-fields">
          <label>Fecha<input required type="date" value={draft.date} onChange={(e) => onChange("date", e.target.value)} /></label>
          <label>Hora<input required type="time" value={draft.time} onChange={(e) => onChange("time", e.target.value)} /></label>
        </div>
        <div className="workspace-event-preview">
          <span className="workspace-tool-icon workspace-tool-icon--red" aria-hidden="true">●</span>
          <span><strong>{draft.title || "Tu próxima juntada"}</strong><small>{draft.date ? `${draft.date} · ${draft.time}` : "Completa fecha y hora"}</small></span>
        </div>
        {error && <p className="workspace-form-error" role="alert">{error}</p>}
        <div className="workspace-event-actions">
          <button type="button" className="btn btn-secondary" onClick={onClose}>Cancelar</button>
          <button type="submit" className="btn btn-primary" disabled={saving}>{saving ? "Guardando…" : event ? "Guardar cambios" : "Crear juntada"}</button>
        </div>
      </form>
    </aside>
  );
}

function WorkspaceLibrary({ editor, events, onCreateEvent, onEditEvent }) {
  const [query, setQuery] = useState("");
  const visibleTools = TOOLS.filter((tool) => `${tool.label} ${tool.description}`.toLowerCase().includes(query.toLowerCase()));

  const addTool = (tool) => {
    if (tool.type === "event") {
      onCreateEvent();
      return;
    }
    const point = editor.screenToPage(editor.getViewportScreenCenter());
    createModule(editor, tool.type, point.x - 120, point.y - 75, tool.description);
  };

  return (
    <aside className="workspace-library" aria-label="Biblioteca de herramientas">
      <div className="workspace-library-heading"><div><span className="workspace-eyebrow">Espacio colaborativo</span><h2>Herramientas</h2></div><span className="workspace-library-count">{TOOLS.length}</span></div>
      <label className="workspace-search"><span aria-hidden="true">⌕</span><input type="search" placeholder="Buscar herramientas" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Buscar herramientas" /></label>
      <p className="workspace-library-help">Agrega módulos al canvas para organizar responsabilidades, acuerdos y decisiones.</p>
      <div className="workspace-tool-list">
        {visibleTools.map((tool) => <button type="button" className="workspace-tool" key={tool.type} onClick={() => addTool(tool)}><span className={`workspace-tool-icon workspace-tool-icon--${tool.color}`} aria-hidden="true">{tool.icon}</span><span><strong>{tool.label}</strong><small>{tool.description}</small></span><span className="workspace-tool-add" aria-hidden="true">+</span></button>)}
        {visibleTools.length === 0 && <p className="workspace-library-empty">No encontramos esa herramienta.</p>}
      </div>
      {events.length > 0 && <div className="workspace-events-list"><strong>Juntadas del grupo</strong>{events.slice(0, 3).map((event) => <button type="button" key={event.id} onClick={() => onEditEvent(event)}><span>{event.title}</span><small>{formatEventDate(event.starts_at)}</small></button>)}</div>}
      <div className="workspace-library-footer"><span className="workspace-live-dot" aria-hidden="true" /><span>Canvas local listo para colaborar</span></div>
    </aside>
  );
}

export default function GroupWorkspace() {
  const { groupId } = useParams();
  const { token } = useAuth();
  const editorRef = useRef(null);
  const eventShapeIds = useRef(new Map());
  const [editor, setEditor] = useState(null);
  const [result, setResult] = useState({ id: null, data: null, error: null });
  const [events, setEvents] = useState([]);
  const [eventEditor, setEventEditor] = useState(undefined);
  const [eventDraft, setEventDraft] = useState(EMPTY_EVENT);
  const [eventSaving, setEventSaving] = useState(false);
  const [eventError, setEventError] = useState("");

  useEffect(() => {
    let cancelled = false;
    apiFetch(`/groups/${groupId}`, { token }).then((data) => {
      if (!cancelled) { setResult({ id: groupId, data, error: null }); setEvents(data.events ?? []); }
    }).catch((error) => { if (!cancelled) setResult({ id: groupId, data: null, error }); });
    return () => { cancelled = true; };
  }, [groupId, token]);

  const handleMount = (mountedEditor) => {
    editorRef.current = mountedEditor;
    setEditor(mountedEditor);
    mountedEditor.getCurrentPageShapes().forEach((shape) => {
      if (shape.meta?.colaboType === "event" && shape.meta.eventId) {
        eventShapeIds.current.set(shape.meta.eventId, shape.id);
      }
    });
    if (mountedEditor.getCurrentPageShapes().length === 0) {
      INITIAL_MODULES.forEach(({ tool, x, y, text }) => createModule(mountedEditor, tool, x, y, text));
      mountedEditor.zoomToFit({ animation: { duration: 350 } });
    }
  };

  useEffect(() => {
    if (!editor || events.length === 0) return;
    events.forEach((event, index) => {
      if (!eventShapeIds.current.has(event.id)) eventShapeIds.current.set(event.id, createEventShape(editor, event, { x: 850, y: 90 + index * 210 }));
    });
  }, [editor, events]);

  const openNewEvent = () => { setEventError(""); setEventDraft(EMPTY_EVENT); setEventEditor(null); };
  const openEditEvent = (event) => { setEventError(""); setEventDraft(eventDraftFromEvent(event)); setEventEditor(event); };
  const closeEventEditor = () => { if (!eventSaving) { setEventEditor(undefined); setEventError(""); } };
  const updateDraft = (field, value) => setEventDraft((current) => ({ ...current, [field]: value }));

  const saveEvent = async (submitEvent) => {
    submitEvent.preventDefault();
    setEventSaving(true); setEventError("");
    try {
      const payload = { group_id: Number(groupId), title: eventDraft.title, description: eventDraft.description || null, starts_at: `${eventDraft.date} ${eventDraft.time}:00` };
      const saved = eventEditor
        ? await apiFetch(`/events/${eventEditor.id}`, { method: "PATCH", body: payload, token })
        : await apiFetch("/events", { method: "POST", body: payload, token });
      setEvents((current) => eventEditor ? current.map((item) => item.id === saved.id ? saved : item) : [...current, saved]);
      if (eventEditor) updateEventShape(editorRef.current, eventShapeIds.current.get(saved.id), saved);
      else eventShapeIds.current.set(saved.id, createEventShape(editorRef.current, saved));
      setEventEditor(undefined);
    } catch (error) {
      setEventError(error.message ?? "No pudimos guardar la juntada.");
    } finally { setEventSaving(false); }
  };

  if (result.id !== groupId) return <Loading status="Preparando el espacio colaborativo..." />;
  if (result.error) return <main className="workspace-error" role="alert"><h1>No pudimos cargar el espacio colaborativo</h1><p>{result.error.message}</p><Link to={`/grupos/${groupId}`} className="btn btn-primary">Volver al grupo</Link></main>;
  const { group, members } = result.data;

  return <main className="group-workspace">
    <header className="workspace-topbar"><div className="workspace-topbar-main"><Link to={`/grupos/${groupId}`} className="workspace-back" aria-label="Volver al detalle del grupo"><img src={ArrowBackIcon} alt="" /><span>Volver al grupo</span></Link><div className="workspace-title"><span className="workspace-title-kicker">Workspace de</span><h1>{group.name}</h1></div></div><div className="workspace-presence" aria-label={`${members.length} integrantes en el grupo`}><span className="workspace-presence-avatars" aria-hidden="true">{members.slice(0, 4).map((member) => <span key={member.id}>{member.name?.charAt(0)?.toUpperCase()}</span>)}</span><span>{members.length} integrante{members.length === 1 ? "" : "s"}</span></div></header>
    <div className="workspace-shell">
      {editor && <WorkspaceLibrary editor={editor} events={events} onCreateEvent={openNewEvent} onEditEvent={openEditEvent} />}
      <section className="workspace-canvas" aria-label="Pizarra infinita"><Tldraw persistenceKey={`colabo-group-workspace-${groupId}-v2`} onMount={handleMount} /><div className="workspace-canvas-hint">Arrastra los módulos para diseñar el espacio de tu grupo</div>{eventEditor !== undefined && <EventEditorPanel draft={eventDraft} event={eventEditor} saving={eventSaving} error={eventError} onChange={updateDraft} onClose={closeEventEditor} onSave={saveEvent} />}</section>
    </div>
  </main>;
}
