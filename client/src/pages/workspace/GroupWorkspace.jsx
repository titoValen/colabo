import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router";
import {
  BaseBoxShapeUtil,
  HTMLContainer,
  Rectangle2d,
  T,
  Tldraw,
  createShapeId,
  toRichText,
} from "tldraw";
import "tldraw/tldraw.css";
import { useAuth } from "@/hooks/useAuth";
import { apiFetch } from "@/services/api";
import Loading from "@components/shared/Loading";
import ArrowBackIcon from "@/assets/icons/arrowBackRounded.svg";
import "@/styles/groups/group-workspace.css";

const TOOLS = [
  {
    type: "event",
    label: "Juntada",
    description: "Fecha, lugar y asistentes",
    color: "red",
    icon: "●",
  },
  {
    type: "task",
    label: "Tareas",
    description: "Responsabilidades y vencimientos",
    color: "blue",
    icon: "✓",
  },
  {
    type: "poll",
    label: "Encuesta",
    description: "Decisiones del grupo",
    color: "violet",
    icon: "?",
  },
  {
    type: "agreement",
    label: "Acuerdo",
    description: "Reglas y compromisos",
    color: "orange",
    icon: "◆",
  },
  {
    type: "calendar",
    label: "Calendario",
    description: "Fechas importantes",
    color: "green",
    icon: "□",
  },
  {
    type: "note",
    label: "Nota",
    description: "Ideas y recordatorios",
    color: "yellow",
    icon: "–",
  },
];

const EMPTY_EVENT = {
  title: "",
  description: "",
  date: "",
  time: "20:00",
};

const EMPTY_POLL = {
  title: "",
  description: "",
  options: ["", ""],
  closes_at: "",
};

const pollCardProps = {
  w: T.number,
  h: T.number,
  pollId: T.number,
  title: T.string,
  totalVotes: T.number,
  closed: T.boolean,
  options: T.arrayOf(
    T.object({
      id: T.number,
      label: T.string,
      percentage: T.number,
      votes: T.number,
    }),
  ),
};

class PollCardShapeUtil extends BaseBoxShapeUtil {
  static type = "poll-card";
  static props = pollCardProps;

  getDefaultProps() {
    return {
      w: 360,
      h: 260,
      pollId: 0,
      title: "Nueva encuesta",
      totalVotes: 0,
      closed: false,
      options: [],
    };
  }

  getGeometry(shape) {
    return new Rectangle2d({
      width: shape.props.w,
      height: shape.props.h,
      isFilled: true,
    });
  }

  component(shape) {
    const voteFromCanvas = (event, optionId) => {
      event.stopPropagation();
      window.dispatchEvent(
        new CustomEvent("colabo:poll-vote", {
          detail: {
            pollId: shape.props.pollId,
            optionId,
          },
        }),
      );
    };

    return (
      <HTMLContainer className="colabo-poll-shape">
        <div className="colabo-poll-shape__eyebrow">
          RESULTADOS DE ENCUESTA
        </div>
        <h3 className="colabo-poll-shape__title">{shape.props.title}</h3>

        <div className="colabo-poll-shape__options">
          {shape.props.options.map((option) => (
            <div className="colabo-poll-shape__option" key={option.label}>
              <button
                type="button"
                className="colabo-poll-shape__option-button"
                onPointerDown={(event) => event.stopPropagation()}
                onClick={(event) => voteFromCanvas(event, option.id)}
                disabled={shape.props.closed}
              >
                <div className="colabo-poll-shape__option-header">
                  <strong>{option.label}</strong>
                  <span>{option.percentage}%</span>
                </div>
                <div className="colabo-poll-shape__bar">
                  <span style={{ width: `${option.percentage}%` }} />
                </div>
              </button>
            </div>
          ))}
        </div>

        <div className="colabo-poll-shape__footer">
          <span>
            {shape.props.totalVotes} voto
            {shape.props.totalVotes === 1 ? "" : "s"}
          </span>
          <span>{shape.props.closed ? "Encuesta cerrada" : "Encuesta activa"}</span>
        </div>
      </HTMLContainer>
    );
  }

  getIndicatorPath(shape) {
    const path = new Path2D();
    path.roundRect(0, 0, shape.props.w, shape.props.h, 20);
    return path;
  }
}

function getTool(type) {
  return TOOLS.find((tool) => tool.type === type) ?? TOOLS[0];
}

function formatEventDate(value) {
  if (!value) return "Fecha por definir";

  return new Intl.DateTimeFormat("es", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(value));
}

function eventDraftFromEvent(event) {
  const date = new Date(event.starts_at);

  return {
    title: event.title ?? "",
    description: event.description ?? "",
    date: Number.isNaN(date.getTime()) ? "" : date.toISOString().slice(0, 10),
    time: Number.isNaN(date.getTime())
      ? "20:00"
      : date.toTimeString().slice(0, 5),
  };
}

function eventShapeText(event) {
  return [
    "JUNTADA",
    event.title,
    formatEventDate(event.starts_at),
    event.description || "Toca editar para agregar detalles",
  ].join("\n");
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
    meta: {
      colaboType: "event",
      eventId: event.id,
    },
  });

  return shapeId;
}

function updateEventShape(editor, shapeId, event) {
  if (!shapeId) return;

  editor.updateShape({
    id: shapeId,
    type: "geo",
    props: {
      richText: toRichText(eventShapeText(event)),
    },
  });
}

function createPollShape(editor, poll, position = {}) {
  const shapeId = createShapeId();

  editor.createShape({
    id: shapeId,
    type: "poll-card",
    x: position.x ?? 520,
    y: position.y ?? 90,
    props: {
      w: 360,
      h: 260,
      pollId: poll.id,
      title: poll.title,
      totalVotes: poll.total_votes,
      closed: poll.closed,
      options: poll.options.map((option) => ({
        id: option.id,
        label: option.label,
        percentage: option.percentage,
        votes: option.votes_count,
      })),
    },
    meta: {
      colaboType: "poll",
      pollId: poll.id,
    },
  });

  return shapeId;
}

function updatePollShape(editor, shapeId, poll) {
  if (!editor || !shapeId) return;

  editor.updateShape({
    id: shapeId,
    type: "poll-card",
    props: {
      w: 360,
      h: 260,
      pollId: poll.id,
      title: poll.title,
      totalVotes: poll.total_votes,
      closed: poll.closed,
      options: poll.options.map((option) => ({
        id: option.id,
        label: option.label,
        percentage: option.percentage,
        votes: option.votes_count,
      })),
    },
  });
}

function PanelHeader({ eyebrow, title, onClose, closeLabel }) {
  return (
    <div className="workspace-event-panel-heading">
      <div>
        <span className="workspace-eyebrow">{eyebrow}</span>
        <h2>{title}</h2>
      </div>
      <button
        type="button"
        className="workspace-panel-close"
        onClick={onClose}
        aria-label={closeLabel}
      >
        ×
      </button>
    </div>
  );
}

function EventEditorPanel({
  draft,
  event,
  saving,
  error,
  onChange,
  onClose,
  onSave,
}) {
  return (
    <aside className="workspace-event-panel" aria-label="Editor de juntada">
      <PanelHeader
        eyebrow="Módulo de grupo"
        title={event ? "Editar juntada" : "Nueva juntada"}
        onClose={onClose}
        closeLabel="Cerrar editor"
      />

      <p className="workspace-event-intro">
        Organiza una salida, reunión o actividad y deja claro quién participa.
      </p>

      <form className="workspace-event-form" onSubmit={onSave}>
        <label>
          Título
          <input
            required
            maxLength="255"
            value={draft.title}
            onChange={(event) => onChange("title", event.target.value)}
            placeholder="Ej. Asado del sábado"
          />
        </label>

        <label>
          Descripción
          <textarea
            rows="3"
            value={draft.description}
            onChange={(event) => onChange("description", event.target.value)}
            placeholder="¿Qué hay que llevar o preparar?"
          />
        </label>

        <div className="workspace-event-fields">
          <label>
            Fecha
            <input
              required
              type="date"
              value={draft.date}
              onChange={(event) => onChange("date", event.target.value)}
            />
          </label>

          <label>
            Hora
            <input
              required
              type="time"
              value={draft.time}
              onChange={(event) => onChange("time", event.target.value)}
            />
          </label>
        </div>

        <div className="workspace-event-preview">
          <span
            className="workspace-tool-icon workspace-tool-icon--red"
            aria-hidden="true"
          >
            ●
          </span>
          <span>
            <strong>{draft.title || "Tu próxima juntada"}</strong>
            <small>
              {draft.date
                ? `${draft.date} · ${draft.time}`
                : "Completa fecha y hora"}
            </small>
          </span>
        </div>

        {error && (
          <p className="workspace-form-error" role="alert">
            {error}
          </p>
        )}

        <div className="workspace-event-actions">
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            Cancelar
          </button>
          <button type="submit" className="btn btn-primary" disabled={saving}>
            {saving
              ? "Guardando…"
              : event
                ? "Guardar cambios"
                : "Crear juntada"}
          </button>
        </div>
      </form>
    </aside>
  );
}

function PollOptionResult({ poll, option, onVote }) {
  const hasVoted = poll.my_votes?.includes(option.id);

  return (
    <div className="workspace-poll-option">
      <button
        type="button"
        className={`workspace-poll-option-card${
          hasVoted ? " workspace-poll-option-card--selected" : ""
        }`}
        onClick={() => onVote(option.id)}
        disabled={poll.closed}
      >
        <span
          className="workspace-poll-option-fill"
          style={{ width: `${option.percentage}%` }}
        />
        <span className="workspace-poll-option-percentage">
          {option.percentage}%
        </span>
        <strong>{option.label}</strong>
      </button>

      <span className="workspace-poll-option-votes">
        {option.votes_count} voto{option.votes_count === 1 ? "" : "s"}
        {hasVoted ? " · Tu elección" : ""}
      </span>
    </div>
  );
}

function PollResultsPanel({ poll, onClose, onVote, onComplete, completing }) {
  return (
    <aside
      className="workspace-event-panel workspace-poll-panel"
      aria-label="Resultados de encuesta"
    >
      <PanelHeader
        eyebrow="Resultados de encuesta"
        title={poll.title}
        onClose={onClose}
        closeLabel="Cerrar encuesta"
      />

      {poll.description && (
        <p className="workspace-event-intro">{poll.description}</p>
      )}

      <div className="workspace-poll-options">
        {poll.options.map((option) => (
          <PollOptionResult
            key={option.id}
            poll={poll}
            option={option}
            onVote={onVote}
          />
        ))}
      </div>

      <div className="workspace-poll-footer">
        <span>
          {poll.total_votes} voto{poll.total_votes === 1 ? "" : "s"}
        </span>
        <span>{poll.closed ? "Encuesta cerrada" : "Votá una opción"}</span>
      </div>

      <button
        type="button"
        className="workspace-poll-complete"
        onClick={onComplete}
        disabled={completing || poll.completed}
      >
        {completing ? "Completando…" : "Marcar como completada"}
      </button>
    </aside>
  );
}

function PollOptionInput({ value, index, canRemove, onChange, onRemove }) {
  return (
    <div className="workspace-poll-input">
      <input
        required
        maxLength="255"
        value={value}
        onChange={(event) => onChange("option", event.target.value, index)}
        placeholder={`Opción ${index + 1}`}
      />
      {canRemove && (
        <button
          type="button"
          onClick={() => onRemove(index)}
          aria-label={`Quitar opción ${index + 1}`}
        >
          ×
        </button>
      )}
    </div>
  );
}

function NewPollPanel({
  draft,
  saving,
  error,
  onChange,
  onAddOption,
  onRemoveOption,
  onClose,
  onSave,
}) {
  return (
    <aside
      className="workspace-event-panel workspace-poll-panel"
      aria-label="Nueva encuesta"
    >
      <PanelHeader
        eyebrow="Módulo de grupo"
        title="Nueva encuesta"
        onClose={onClose}
        closeLabel="Cerrar editor"
      />

      <p className="workspace-event-intro">
        Tomen una decisión y dejen visibles las preferencias del grupo.
      </p>

      <form className="workspace-event-form" onSubmit={onSave}>
        <label>
          Título
          <input
            required
            maxLength="255"
            value={draft.title}
            onChange={(event) => onChange("title", event.target.value)}
            placeholder="Ej. ¿Qué hacemos el sábado?"
          />
        </label>

        <label>
          Descripción
          <textarea
            rows="3"
            value={draft.description}
            onChange={(event) => onChange("description", event.target.value)}
            placeholder="Agrega contexto para votar"
          />
        </label>

        <label>
          Fecha de cierre (opcional)
          <input
            type="datetime-local"
            value={draft.closes_at}
            onChange={(event) => onChange("closes_at", event.target.value)}
          />
        </label>

        <div className="workspace-poll-choice-heading">
          <strong>Opciones</strong>
          <small>Entre 2 y 10</small>
        </div>

        {draft.options.map((option, index) => (
          <PollOptionInput
            key={index}
            value={option}
            index={index}
            canRemove={draft.options.length > 2}
            onChange={onChange}
            onRemove={onRemoveOption}
          />
        ))}

        {draft.options.length < 10 && (
          <button
            type="button"
            className="workspace-add-option"
            onClick={onAddOption}
          >
            + Agregar opción
          </button>
        )}

        <label className="workspace-poll-check">
          <input
            type="checkbox"
            checked={draft.multiple_choices}
            onChange={(event) =>
              onChange("multiple_choices", event.target.checked)
            }
          />
          Permitir elegir varias opciones
        </label>

        {error && (
          <p className="workspace-form-error" role="alert">
            {error}
          </p>
        )}

        <div className="workspace-event-actions">
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            Cancelar
          </button>
          <button type="submit" className="btn btn-primary" disabled={saving}>
            {saving ? "Guardando…" : "Crear encuesta"}
          </button>
        </div>
      </form>
    </aside>
  );
}

function PollPanel({ poll, ...props }) {
  if (poll) {
    return <PollResultsPanel poll={poll} {...props} />;
  }

  return <NewPollPanel {...props} />;
}

function WorkspaceLibrary({
  editor,
  events,
  polls,
  onCreateEvent,
  onEditEvent,
  onCreatePoll,
  onOpenPoll,
}) {
  const [query, setQuery] = useState("");
  const normalizedQuery = query.toLowerCase();
  const visibleTools = TOOLS.filter((tool) =>
    `${tool.label} ${tool.description}`.toLowerCase().includes(normalizedQuery),
  );

  const addTool = (tool) => {
    if (tool.type === "event") {
      onCreateEvent();
      return;
    }

    if (tool.type === "poll") {
      onCreatePoll();
      return;
    }

    const point = editor.screenToPage(editor.getViewportScreenCenter());
    createModule(editor, tool.type, point.x - 120, point.y - 75, tool.description);
  };

  return (
    <aside className="workspace-library" aria-label="Biblioteca de herramientas">
      <div className="workspace-library-heading">
        <div>
          <span className="workspace-eyebrow">Espacio colaborativo</span>
          <h2>Herramientas</h2>
        </div>
        <span className="workspace-library-count">{TOOLS.length}</span>
      </div>

      <label className="workspace-search">
        <span aria-hidden="true">⌕</span>
        <input
          type="search"
          placeholder="Buscar herramientas"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          aria-label="Buscar herramientas"
        />
      </label>

      <p className="workspace-library-help">
        Agrega módulos al canvas para organizar responsabilidades, acuerdos y
        decisiones.
      </p>

      <div className="workspace-tool-list">
        {visibleTools.map((tool) => (
          <button
            type="button"
            className="workspace-tool"
            key={tool.type}
            onClick={() => addTool(tool)}
          >
            <span
              className={`workspace-tool-icon workspace-tool-icon--${tool.color}`}
              aria-hidden="true"
            >
              {tool.icon}
            </span>
            <span>
              <strong>{tool.label}</strong>
              <small>{tool.description}</small>
            </span>
            <span className="workspace-tool-add" aria-hidden="true">
              +
            </span>
          </button>
        ))}

        {visibleTools.length === 0 && (
          <p className="workspace-library-empty">
            No encontramos esa herramienta.
          </p>
        )}
      </div>

      {events.length > 0 && (
        <div className="workspace-events-list">
          <strong>Juntadas del grupo</strong>
          {events.slice(0, 3).map((event) => (
            <button
              type="button"
              key={event.id}
              onClick={() => onEditEvent(event)}
            >
              <span>{event.title}</span>
              <small>{formatEventDate(event.starts_at)}</small>
            </button>
          ))}
        </div>
      )}

      {polls.length > 0 && (
        <div className="workspace-events-list workspace-polls-list">
          <strong>Encuestas del grupo</strong>
          {polls.slice(0, 3).map((poll) => (
            <button
              type="button"
              key={poll.id}
              onClick={() => onOpenPoll(poll)}
            >
              <span>{poll.title}</span>
              <small>
                {poll.total_votes} voto{poll.total_votes === 1 ? "" : "s"}
              </small>
            </button>
          ))}
        </div>
      )}

      <div className="workspace-library-footer">
        <span className="workspace-live-dot" aria-hidden="true" />
        <span>Canvas local listo para colaborar</span>
      </div>
    </aside>
  );
}

export default function GroupWorkspace() {
  const { groupId } = useParams();
  const { token } = useAuth();
  const editorRef = useRef(null);
  const eventShapeIds = useRef(new Map());
  const pollShapeIds = useRef(new Map());

  const [editor, setEditor] = useState(null);
  const [result, setResult] = useState({
    id: null,
    data: null,
    error: null,
  });
  const [events, setEvents] = useState([]);
  const [polls, setPolls] = useState([]);
  const [eventEditor, setEventEditor] = useState(undefined);
  const [eventDraft, setEventDraft] = useState(EMPTY_EVENT);
  const [eventSaving, setEventSaving] = useState(false);
  const [eventError, setEventError] = useState("");
  const [pollEditor, setPollEditor] = useState(undefined);
  const [pollDraft, setPollDraft] = useState({
    ...EMPTY_POLL,
    multiple_choices: false,
  });
  const [pollSaving, setPollSaving] = useState(false);
  const [pollError, setPollError] = useState("");
  const [pollCompleting, setPollCompleting] = useState(false);
  const [stylePanelVisible, setStylePanelVisible] = useState(false);

  useEffect(() => {
    let cancelled = false;

    apiFetch(`/groups/${groupId}`, { token })
      .then((data) => {
        if (cancelled) return;

        setResult({
          id: groupId,
          data,
          error: null,
        });
        setEvents(data.events ?? []);
      })
      .catch((error) => {
        if (!cancelled) {
          setResult({
            id: groupId,
            data: null,
            error,
          });
        }
      });

    apiFetch(`/groups/${groupId}/polls`, { token })
      .then((data) => {
        if (!cancelled) {
          setPolls(data.data ?? data ?? []);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setPolls([]);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [groupId, token]);

  const handleMount = (mountedEditor) => {
    editorRef.current = mountedEditor;
    setEditor(mountedEditor);

    mountedEditor.getCurrentPageShapes().forEach((shape) => {
      if (shape.meta?.colaboType === "event" && shape.meta.eventId) {
        eventShapeIds.current.set(shape.meta.eventId, shape.id);
      }

      if (shape.meta?.colaboType === "poll" && shape.meta.pollId) {
        pollShapeIds.current.set(shape.meta.pollId, shape.id);
      }
    });
  };

  useEffect(() => {
    if (!editor || events.length === 0) return;

    events.forEach((event, index) => {
      if (!eventShapeIds.current.has(event.id)) {
        eventShapeIds.current.set(
          event.id,
          createEventShape(editor, event, {
            x: 850,
            y: 90 + index * 210,
          }),
        );
      }
    });
  }, [editor, events]);

  useEffect(() => {
    if (!editor || polls.length === 0) return;

    polls.forEach((poll, index) => {
      if (!pollShapeIds.current.has(poll.id)) {
        pollShapeIds.current.set(
          poll.id,
          createPollShape(editor, poll, {
            x: 520,
            y: 90 + index * 210,
          }),
        );
      } else {
        const currentShapeId = pollShapeIds.current.get(poll.id);
        const currentShape = editor.getShape(currentShapeId);

        if (currentShape?.type !== "poll-card") {
          const position = currentShape
            ? { x: currentShape.x, y: currentShape.y }
            : { x: 520, y: 90 + index * 210 };

          editor.deleteShape(currentShapeId);
          pollShapeIds.current.set(
            poll.id,
            createPollShape(editor, poll, position),
          );
        } else {
          updatePollShape(editor, currentShapeId, poll);
        }
      }
    });
  }, [editor, polls]);

  const openNewEvent = () => {
    setEventError("");
    setEventDraft(EMPTY_EVENT);
    setEventEditor(null);
  };

  const openEditEvent = (event) => {
    setEventError("");
    setEventDraft(eventDraftFromEvent(event));
    setEventEditor(event);
  };

  const closeEventEditor = () => {
    if (!eventSaving) {
      setEventEditor(undefined);
      setEventError("");
    }
  };

  const updateEventDraft = (field, value) => {
    setEventDraft((current) => ({
      ...current,
      [field]: value,
    }));
  };

  const openNewPoll = () => {
    setPollError("");
    setPollDraft({
      ...EMPTY_POLL,
      multiple_choices: false,
    });
    setPollEditor(null);
  };

  const openPoll = (poll) => {
    setPollError("");
    setPollEditor(poll);
  };

  const updatePollDraft = (field, value, index) => {
    setPollDraft((current) => {
      if (field === "option") {
        return {
          ...current,
          options: current.options.map((option, optionIndex) =>
            optionIndex === index ? value : option,
          ),
        };
      }

      return {
        ...current,
        [field]: value,
      };
    });
  };

  const savePoll = async (submitEvent) => {
    submitEvent.preventDefault();
    setPollSaving(true);
    setPollError("");

    try {
      const saved = await apiFetch(`/groups/${groupId}/polls`, {
        method: "POST",
        body: {
          title: pollDraft.title,
          description: pollDraft.description || null,
          closes_at: pollDraft.closes_at || null,
          options: pollDraft.options.filter(Boolean),
          multiple_choices: pollDraft.multiple_choices,
        },
        token,
      });

      setPolls((current) => [...current, saved]);
      pollShapeIds.current.set(
        saved.id,
        createPollShape(editorRef.current, saved),
      );
      setPollEditor(saved);
    } catch (error) {
      setPollError(error.message ?? "No pudimos crear la encuesta.");
    } finally {
      setPollSaving(false);
    }
  };

  const votePoll = useCallback(async (pollId, optionId) => {
    try {
      const selectedPoll = polls.find((poll) => poll.id === pollId);
      const selected = selectedPoll?.my_votes?.includes(optionId);
      const method = selected ? "DELETE" : "POST";

      const updated = await apiFetch(`/polls/${pollId}/votes`, {
        method,
        body: {
          option_id: optionId,
        },
        token,
      });

      setPolls((current) =>
        current.map((poll) => (poll.id === updated.id ? updated : poll)),
      );
      setPollEditor(updated);
      updatePollShape(
        editorRef.current,
        pollShapeIds.current.get(updated.id),
        updated,
      );
    } catch (error) {
      setPollError(error.message ?? "No pudimos registrar tu voto.");
    }
  }, [polls, token]);

  const completePoll = async () => {
    if (!pollEditor?.id) return;

    setPollCompleting(true);
    setPollError("");

    try {
      await apiFetch(`/polls/${pollEditor.id}/complete`, {
        method: "PATCH",
        token,
      });

      const shapeId = pollShapeIds.current.get(pollEditor.id);

      if (shapeId) {
        editorRef.current?.deleteShape(shapeId);
        pollShapeIds.current.delete(pollEditor.id);
      }

      setPolls((current) =>
        current.filter((poll) => poll.id !== pollEditor.id),
      );
      setPollEditor(undefined);
    } catch (error) {
      setPollError(error.message ?? "No pudimos completar la encuesta.");
    } finally {
      setPollCompleting(false);
    }
  };

  useEffect(() => {
    const handleCanvasVote = (event) => {
      const { pollId, optionId } = event.detail ?? {};

      if (pollId && optionId) {
        votePoll(pollId, optionId);
      }
    };

    window.addEventListener("colabo:poll-vote", handleCanvasVote);

    return () => {
      window.removeEventListener("colabo:poll-vote", handleCanvasVote);
    };
  }, [polls, votePoll]);

  const saveEvent = async (submitEvent) => {
    submitEvent.preventDefault();
    setEventSaving(true);
    setEventError("");

    try {
      const payload = {
        group_id: Number(groupId),
        title: eventDraft.title,
        description: eventDraft.description || null,
        starts_at: `${eventDraft.date} ${eventDraft.time}:00`,
      };

      const saved = eventEditor
        ? await apiFetch(`/events/${eventEditor.id}`, {
            method: "PATCH",
            body: payload,
            token,
          })
        : await apiFetch("/events", {
            method: "POST",
            body: payload,
            token,
          });

      setEvents((current) =>
        eventEditor
          ? current.map((item) => (item.id === saved.id ? saved : item))
          : [...current, saved],
      );

      if (eventEditor) {
        updateEventShape(
          editorRef.current,
          eventShapeIds.current.get(saved.id),
          saved,
        );
      } else {
        eventShapeIds.current.set(
          saved.id,
          createEventShape(editorRef.current, saved),
        );
      }

      setEventEditor(undefined);
    } catch (error) {
      setEventError(error.message ?? "No pudimos guardar la juntada.");
    } finally {
      setEventSaving(false);
    }
  };

  if (result.id !== groupId) {
    return <Loading status="Preparando el espacio colaborativo..." />;
  }

  if (result.error) {
    return (
      <main className="workspace-error" role="alert">
        <h1>No pudimos cargar el espacio colaborativo</h1>
        <p>{result.error.message}</p>
        <Link to={`/grupos/${groupId}`} className="btn btn-primary">
          Volver al grupo
        </Link>
      </main>
    );
  }

  const { group, members } = result.data;

  return (
    <main className="group-workspace">
      <header className="workspace-topbar">
        <div className="workspace-topbar-main">
          <Link
            to={`/grupos/${groupId}`}
            className="workspace-back"
            aria-label="Volver al detalle del grupo"
          >
            <img src={ArrowBackIcon} alt="" />
            <span>Volver al grupo</span>
          </Link>

          <div className="workspace-title">
            <span className="workspace-title-kicker">Workspace de</span>
            <h1>{group.name}</h1>
          </div>
        </div>

        <div className="workspace-topbar-actions">
          <button
            type="button"
            className="workspace-style-toggle"
            onClick={() => setStylePanelVisible((visible) => !visible)}
            aria-pressed={stylePanelVisible}
            aria-label={
              stylePanelVisible
                ? "Ocultar estilos del canvas"
                : "Mostrar estilos del canvas"
            }
          >
            {stylePanelVisible ? "Ocultar estilos" : "Mostrar estilos"}
          </button>

          <div
            className="workspace-presence"
            aria-label={`${members.length} integrantes en el grupo`}
          >
            <span className="workspace-presence-avatars" aria-hidden="true">
              {members.slice(0, 4).map((member) => (
                <span key={member.id}>
                  {member.name?.charAt(0)?.toUpperCase()}
                </span>
              ))}
            </span>
            <span>
              {members.length} integrante{members.length === 1 ? "" : "s"}
            </span>
          </div>
        </div>
      </header>

      <div className="workspace-shell">
        {editor && (
          <WorkspaceLibrary
            editor={editor}
            events={events}
            polls={polls}
            onCreateEvent={openNewEvent}
            onEditEvent={openEditEvent}
            onCreatePoll={openNewPoll}
            onOpenPoll={openPoll}
          />
        )}

        <section
          className={`workspace-canvas${
            stylePanelVisible ? "" : " workspace-canvas--style-panel-hidden"
          }`}
          aria-label="Pizarra infinita"
        >
          <Tldraw
            persistenceKey={`colabo-group-workspace-${groupId}-v3`}
            shapeUtils={[PollCardShapeUtil]}
            onMount={handleMount}
          />

          <div className="workspace-canvas-hint">
            Agrega una herramienta para empezar a diseñar el espacio de tu grupo
          </div>

          {eventEditor !== undefined && (
            <EventEditorPanel
              draft={eventDraft}
              event={eventEditor}
              saving={eventSaving}
              error={eventError}
              onChange={updateEventDraft}
              onClose={closeEventEditor}
              onSave={saveEvent}
            />
          )}

          {pollEditor !== undefined && (
            <PollPanel
              poll={pollEditor}
              draft={pollDraft}
              saving={pollSaving}
              completing={pollCompleting}
              error={pollError}
              onChange={updatePollDraft}
              onAddOption={() =>
                setPollDraft((current) => ({
                  ...current,
                  options: [...current.options, ""],
                }))
              }
              onRemoveOption={(index) =>
                setPollDraft((current) => ({
                  ...current,
                  options: current.options.filter(
                    (_, optionIndex) => optionIndex !== index,
                  ),
                }))
              }
              onClose={() => setPollEditor(undefined)}
              onSave={savePoll}
              onVote={(optionId) => votePoll(pollEditor.id, optionId)}
              onComplete={completePoll}
            />
          )}
        </section>
      </div>
    </main>
  );
}
