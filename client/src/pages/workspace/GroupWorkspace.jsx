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
import GetTogether from "@/assets/icons/get_together.svg";
import Tasks from "@/assets/icons/tasks-sidebar.svg";
import Poll from "@/assets/icons/poll.svg";
import Agreement from "@/assets/icons/agreements_workspace.svg";
import Calendar from "@/assets/icons/calendar_workspace.svg";

const TOOLS = [
  {
    type: "event",
    label: "Juntada",
    description: "Fecha, lugar y asistentes",
    color: "red",
    icon: <img src={GetTogether} alt="" />,
  },
  {
    type: "task",
    label: "Tareas",
    description: "Responsabilidades y vencimientos",
    color: "blue",
    icon: <img src={Tasks} alt="" />,
  },
  {
    type: "poll",
    label: "Encuesta",
    description: "Decisiones del grupo",
    color: "violet",
    icon: <img src={Poll} alt="" />,
  },
  {
    type: "agreement",
    label: "Acuerdo",
    description: "Reglas y compromisos",
    color: "blue_dark",
    icon: <img src={Agreement} alt="" />,
  },
  {
    type: "calendar",
    label: "Calendario",
    description: "Fechas importantes",
    color: "green",
    icon: <img src={Calendar} alt="" />,
  },
];

const EMPTY_EVENT = {
  title: "",
  description: "",
  date: "",
  time: "20:00",
  location_name: "",
  location_address: "",
  status: "organizing",
};

const EMPTY_POLL = {
  title: "",
  description: "",
  options: ["", ""],
  closes_at: "",
};

const POLL_OPTION_COLOR_COUNT = 5;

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
    const selectedOptionIds = shape.meta?.selectedOptionIds ?? [];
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
        <div className="colabo-poll-shape__eyebrow">RESULTADOS DE ENCUESTA</div>
        <h3 className="colabo-poll-shape__title">{shape.props.title}</h3>

        <div className="colabo-poll-shape__options">
          {shape.props.options.map((option, index) => (
            <div
              className={`colabo-poll-shape__option colabo-poll-shape__option--color-${
                index % POLL_OPTION_COLOR_COUNT
              }`}
              key={option.id}
            >
              <button
                type="button"
                className="colabo-poll-shape__option-button"
                onPointerDown={(event) => event.stopPropagation()}
                onClick={(event) => voteFromCanvas(event, option.id)}
                disabled={shape.props.closed}
                aria-pressed={selectedOptionIds.includes(option.id)}
                aria-label={`${
                  selectedOptionIds.includes(option.id)
                    ? "Quitar voto de"
                    : "Votar por"
                } ${option.label}`}
              >
                <span
                  className={`colabo-poll-shape__checkbox${
                    selectedOptionIds.includes(option.id)
                      ? " colabo-poll-shape__checkbox--checked"
                      : ""
                  }`}
                  aria-hidden="true"
                >
                  {selectedOptionIds.includes(option.id) ? "✓" : ""}
                </span>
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
          <span>
            {shape.props.closed ? "Encuesta cerrada" : "Encuesta activa"}
          </span>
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

const eventCardProps = {
  w: T.number,
  h: T.number,
  eventId: T.number,
  title: T.string,
  description: T.string,
  startsAt: T.string,
  location: T.string,
  confirmed: T.number,
  total: T.number,
  status: T.string,
  avatars: T.arrayOf(T.string),
};

const EVENT_STATUS_LABELS = {
  draft: "Borrador",
  organizing: "Organizando",
  confirmed: "Confirmada",
  finished: "Finalizada",
  cancelled: "Cancelada",
};

class EventCardShapeUtil extends BaseBoxShapeUtil {
  static type = "event-card";
  static props = eventCardProps;
  getDefaultProps() {
    return {
      w: 430,
      h: 350,
      eventId: 0,
      title: "Nueva juntada",
      description: "",
      startsAt: "",
      location: "",
      confirmed: 0,
      total: 0,
      status: "organizing",
      avatars: [],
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
    const open = (mode) => (event) => {
      event.stopPropagation();
      window.dispatchEvent(
        new CustomEvent("colabo:event-open", {
          detail: { eventId: shape.props.eventId, mode },
        }),
      );
    };
    return (
      <HTMLContainer className="colabo-event-shape">
        <div className="colabo-event-shape__topline">
          <span className="colabo-event-shape__calendar" aria-hidden="true">
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="1em" height="1em"><path fill="currentColor" d="M7.175 10.825Q6 9.65 6 8t1.175-2.825T10 4t2.825 1.175T14 8t-1.175 2.825T10 12t-2.825-1.175M4 20q-.825 0-1.412-.587T2 18v-.8q0-.825.425-1.55t1.175-1.1q1.275-.65 2.875-1.1T10 13h.663q.312 0 .637.05q.5.05.65.525t-.2.825l-.425.425q-.775.775-.875 1.825t.475 1.925q.3.475.087.95T10.3 20zm11.55-2.4l4.35-4.35q.275-.275.7-.275t.7.275t.275.7t-.275.7l-5.05 5.05q-.3.3-.7.3t-.7-.3l-2.05-2.05q-.275-.275-.275-.7t.275-.7t.7-.275t.7.275z"/></svg>
          </span>
          <strong>Juntada</strong>
          <span
            className={`colabo-event-shape__status colabo-event-shape__status--${shape.props.status}`}
          >
            {EVENT_STATUS_LABELS[shape.props.status] ?? "Organizando"}
          </span>
          <button
            type="button"
            className="colabo-event-shape__more"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={open("detail")}
            aria-label="Ver detalle"
          >
            ⋯
          </button>
        </div>
        <h3>{shape.props.title}</h3>
        <p className="colabo-event-shape__description">
          {shape.props.description || "Una noche para juntarnos y disfrutar."}
        </p>
        <div className="colabo-event-shape__rule" />
        <div className="colabo-event-shape__facts">
          <div>
            <span className="colabo-event-shape__fact-icon">
              <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="1em" height="1em"><path fill="currentColor" d="M5 22q-.825 0-1.412-.587T3 20V6q0-.825.588-1.412T5 4h1V2h2v2h8V2h2v2h1q.825 0 1.413.588T21 6v4.675q0 .425-.288.713t-.712.287t-.712-.288t-.288-.712V10H5v10h5.8q.425 0 .713.288T11.8 21t-.288.713T10.8 22zm9.463-.462Q13 20.075 13 18t1.463-3.537T18 13t3.538 1.463T23 18t-1.463 3.538T18 23t-3.537-1.463m5.212-1.162l.7-.7L18.5 17.8V15h-1v3.2z"/></svg>
            </span>
            <span>
              <b>{shape.props.startsAt || "Fecha por definir"}</b>
              <small>Horario del encuentro</small>
            </span>
          </div>
          <div>
            <span className="colabo-event-shape__fact-icon">
              <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="1em" height="1em"><path fill="currentColor" d="M13.413 11.413Q14 10.825 14 10t-.587-1.412T12 8t-1.412.588T10 10t.588 1.413T12 12t1.413-.587M12 22q-4.025-3.425-6.012-6.362T4 10.2q0-3.75 2.413-5.975T12 2t5.588 2.225T20 10.2q0 2.5-1.987 5.438T12 22"/></svg>
            </span>
            <span>
              <b>{shape.props.location || "Lugar por definir"}</b>
              <small>Ubicación</small>
            </span>
          </div>
        </div>
        <div className="colabo-event-shape__rule" />
        <div className="colabo-event-shape__people">
          <span className="colabo-event-shape__fact-icon">
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="1.3em" height="1.3em"><path fill="currentColor" d="M7.175 10.825Q6 9.65 6 8t1.175-2.825T10 4t2.825 1.175T14 8t-1.175 2.825T10 12t-2.825-1.175M4 20q-.825 0-1.412-.587T2 18v-.8q0-.825.425-1.55t1.175-1.1q1.275-.65 2.875-1.1T10 13h.663q.312 0 .637.05q.5.05.65.525t-.2.825l-.425.425q-.775.775-.875 1.825t.475 1.925q.3.475.087.95T10.3 20zm11.55-2.4l4.35-4.35q.275-.275.7-.275t.7.275t.275.7t-.275.7l-5.05 5.05q-.3.3-.7.3t-.7-.3l-2.05-2.05q-.275-.275-.275-.7t.275-.7t.7-.275t.7.275z"/></svg>
          </span>
          <b>
            {shape.props.confirmed} de {shape.props.total || 0} integrantes
          </b>
        </div>
        <div className="colabo-event-shape__avatars">
          {shape.props.avatars.slice(0, 6).map((avatar, index) => (
            <span key={`${avatar}-${index}`}>{avatar}</span>
          ))}
          {shape.props.total > 6 && (
            <span className="colabo-event-shape__extra">
              +{shape.props.total - 6}
            </span>
          )}
        </div>
        <div className="colabo-event-shape__actions">
          <button
            type="button"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={open("edit")}
          >
            ✎ Editar
          </button>
          <button
            type="button"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={open("detail")}
          >
            Ver detalle
          </button>
        </div>
      </HTMLContainer>
    );
  }
  getIndicatorPath(shape) {
    const path = new Path2D();
    path.roundRect(0, 0, shape.props.w, shape.props.h, 22);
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
    location_name: event.location_name ?? "",
    location_address: event.location_address ?? "",
    status: event.status ?? "organizing",
  };
}

function pollDraftFromPoll(poll) {
  return {
    title: poll.title ?? "",
    description: poll.description ?? "",
    options: poll.options.map((option) => option.label),
    closes_at: poll.closes_at
      ? new Date(poll.closes_at).toISOString().slice(0, 16)
      : "",
    multiple_choices: Boolean(poll.multiple_choices),
  };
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

function eventCardData(event) {
  const date = event.starts_at ? new Date(event.starts_at) : null;
  const validDate = date && !Number.isNaN(date.getTime());
  const attendees = event.attendances ?? [];
  return {
    title: event.title || "Nueva juntada",
    description: event.description || "",
    startsAt: validDate
      ? new Intl.DateTimeFormat("es", {
          weekday: "short",
          day: "numeric",
          month: "short",
          hour: "2-digit",
          minute: "2-digit",
        }).format(date)
      : "",
    location: event.location_name || "",
    confirmed:
      event.confirmed_count ??
      attendees.filter((item) => item.status === "confirmed").length,
    total: attendees.length || event.group?.users_count || 0,
    status: event.status || "organizing",
    avatars: attendees
      .filter((item) => item.status === "confirmed")
      .map((item) => item.user?.name?.charAt(0)?.toUpperCase() || "?"),
  };
}

function createEventShape(editor, event, position = {}) {
  const shapeId = createShapeId();
  const data = eventCardData(event);
  editor.createShape({
    id: shapeId,
    type: "event-card",
    x: event.position_x ?? position.x ?? 420,
    y: event.position_y ?? position.y ?? 90,
    props: { w: 430, h: 350, eventId: event.id, ...data },
    meta: { colaboType: "event", eventId: event.id },
  });
  return shapeId;
}

function updateEventShape(editor, shapeId, event) {
  if (!editor || !shapeId) return;
  const currentShape = editor.getShape(shapeId);
  editor.updateShape({
    id: shapeId,
    type: "event-card",
    props: {
      ...currentShape?.props,
      eventId: event.id,
      ...eventCardData(event),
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
      selectedOptionIds: poll.my_votes ?? [],
    },
  });

  return shapeId;
}

function updatePollShape(editor, shapeId, poll) {
  if (!editor || !shapeId) return;

  const currentShape = editor.getShape(shapeId);
  const width = currentShape?.props?.w ?? 360;
  const height = currentShape?.props?.h ?? 260;

  editor.updateShape({
    id: shapeId,
    type: "poll-card",
    props: {
      w: width,
      h: height,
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
      ...currentShape?.meta,
      selectedOptionIds: poll.my_votes ?? [],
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

        <div className="workspace-event-fields">
          <label>
            Lugar
            <input
              maxLength="255"
              value={draft.location_name}
              onChange={(event) =>
                onChange("location_name", event.target.value)
              }
              placeholder="Ej. Casa de Martina"
            />
          </label>
          <label>
            Estado
            <select
              value={draft.status}
              onChange={(event) => onChange("status", event.target.value)}
            >
              <option value="draft">Borrador</option>
              <option value="organizing">Organizando</option>
              <option value="confirmed">Confirmada</option>
              <option value="finished">Finalizada</option>
              <option value="cancelled">Cancelada</option>
            </select>
          </label>
        </div>

        <label>
          Dirección o referencia
          <input
            maxLength="255"
            value={draft.location_address}
            onChange={(event) =>
              onChange("location_address", event.target.value)
            }
            placeholder="Ej. Palermo, Buenos Aires"
          />
        </label>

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

function PollOptionResult({ poll, option, colorIndex, onVote }) {
  const hasVoted = poll.my_votes?.includes(option.id);

  return (
    <div
      className={`workspace-poll-option workspace-poll-option--color-${
        colorIndex % POLL_OPTION_COLOR_COUNT
      }`}
    >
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

function PollResultsPanel({
  poll,
  onClose,
  onEdit,
  onVote,
  onComplete,
  completing,
}) {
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
        {poll.options.map((option, index) => (
          <PollOptionResult
            key={option.id}
            poll={poll}
            option={option}
            colorIndex={index}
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

      <div className="workspace-poll-actions">
        <button type="button" className="btn btn-secondary" onClick={onEdit}>
          Editar encuesta
        </button>
        <button
          type="button"
          className="btn workspace-poll-complete"
          onClick={onComplete}
          disabled={completing || poll.completed}
        >
          {completing ? "Completando…" : "Marcar como completada"}
        </button>
      </div>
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
  editing,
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
      aria-label={editing ? "Editar encuesta" : "Nueva encuesta"}
    >
      <PanelHeader
        eyebrow="Módulo de grupo"
        title={editing ? "Editar encuesta" : "Nueva encuesta"}
        onClose={onClose}
        closeLabel="Cerrar editor"
      />

      <p className="workspace-event-intro">
        {editing
          ? "Actualiza la pregunta, las opciones o las reglas de votación."
          : "Tomen una decisión y dejen visibles las preferencias del grupo."}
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
            {saving
              ? "Guardando…"
              : editing
                ? "Guardar cambios"
                : "Crear encuesta"}
          </button>
        </div>
      </form>
    </aside>
  );
}

function PollPanel({ poll, editing, ...props }) {
  if (poll && !editing) {
    return <PollResultsPanel poll={poll} {...props} />;
  }

  return <NewPollPanel editing={editing} {...props} />;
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
    createModule(
      editor,
      tool.type,
      point.x - 120,
      point.y - 75,
      tool.description,
    );
  };

  return (
    <aside
      className="workspace-library"
      aria-label="Biblioteca de herramientas"
    >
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
  const [pollEditing, setPollEditing] = useState(false);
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
        if (shape.type === "event-card") {
          eventShapeIds.current.set(shape.meta.eventId, shape.id);
        } else {
          mountedEditor.deleteShape(shape.id);
        }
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
    setPollEditing(false);
    setPollDraft({
      ...EMPTY_POLL,
      multiple_choices: false,
    });
    setPollEditor(null);
  };

  const openPoll = (poll) => {
    setPollError("");
    setPollEditing(false);
    setPollEditor(poll);
  };

  const editPoll = () => {
    if (!pollEditor) return;

    setPollError("");
    setPollDraft(pollDraftFromPoll(pollEditor));
    setPollEditing(true);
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
      const editingExistingPoll = pollEditing && pollEditor?.id;
      const saved = await apiFetch(
        editingExistingPoll
          ? `/polls/${pollEditor.id}`
          : `/groups/${groupId}/polls`,
        {
          method: editingExistingPoll ? "PATCH" : "POST",
          body: {
            title: pollDraft.title,
            description: pollDraft.description || null,
            closes_at: pollDraft.closes_at || null,
            options: pollDraft.options.filter(Boolean),
            multiple_choices: pollDraft.multiple_choices,
          },
          token,
        },
      );

      setPolls((current) =>
        editingExistingPoll
          ? current.map((poll) => (poll.id === saved.id ? saved : poll))
          : [...current, saved],
      );

      if (editingExistingPoll) {
        updatePollShape(
          editorRef.current,
          pollShapeIds.current.get(saved.id),
          saved,
        );
      } else {
        pollShapeIds.current.set(
          saved.id,
          createPollShape(editorRef.current, saved),
        );
      }

      setPollEditor(saved);
      setPollEditing(false);
    } catch (error) {
      setPollError(
        error.message ??
          (pollEditing
            ? "No pudimos actualizar la encuesta."
            : "No pudimos crear la encuesta."),
      );
    } finally {
      setPollSaving(false);
    }
  };

  const votePoll = useCallback(
    async (pollId, optionId) => {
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
    },
    [polls, token],
  );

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

  const [eventViewer, setEventViewer] = useState(null);

  useEffect(() => {
    const handleEventOpen = ({ detail }) => {
      const selected = events.find((event) => event.id === detail?.eventId);
      if (!selected) return;
      if (detail.mode === "edit") openEditEvent(selected);
      else setEventViewer(selected);
    };
    window.addEventListener("colabo:event-open", handleEventOpen);
    return () =>
      window.removeEventListener("colabo:event-open", handleEventOpen);
  }, [events]);

  const saveEvent = async (submitEvent) => {
    submitEvent.preventDefault();
    setEventSaving(true);
    setEventError("");

    try {
      const payload = {
        group_id: Number(groupId),
        title: eventDraft.title,
        description: eventDraft.description || null,
        starts_at: eventDraft.date
          ? `${eventDraft.date} ${eventDraft.time || "20:00"}:00`
          : null,
        location_name: eventDraft.location_name || null,
        location_address: eventDraft.location_address || null,
        status: eventDraft.status,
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

  const updateAttendance = async (status) => {
    if (!eventViewer?.id) return;
    try {
      const updated = await apiFetch(`/events/${eventViewer.id}/attendance`, {
        method: "PATCH",
        body: { status },
        token,
      });
      setEvents((current) =>
        current.map((item) => (item.id === updated.id ? updated : item)),
      );
      setEventViewer(updated);
      updateEventShape(
        editorRef.current,
        eventShapeIds.current.get(updated.id),
        updated,
      );
    } catch (error) {
      setEventError(error.message ?? "No pudimos actualizar tu asistencia.");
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
            persistenceKey={`colabo-group-workspace-${groupId}-v4`}
            shapeUtils={[PollCardShapeUtil, EventCardShapeUtil]}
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

          {eventViewer && (
            <aside
              className="workspace-event-panel workspace-event-detail"
              aria-label="Detalle de juntada"
            >
              <PanelHeader
                eyebrow="Juntada"
                title={eventViewer.title}
                onClose={() => setEventViewer(null)}
                closeLabel="Cerrar detalle"
              />
              <p className="workspace-event-intro">
                {eventViewer.description ||
                  "Todavía no hay una descripción para esta juntada."}
              </p>
              <div className="workspace-detail-grid">
                <span>
                  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="1em" height="1em"><path fill="currentColor" d="M5 22q-.825 0-1.412-.587T3 20V6q0-.825.588-1.412T5 4h1V2h2v2h8V2h2v2h1q.825 0 1.413.588T21 6v4.675q0 .425-.288.713t-.712.287t-.712-.288t-.288-.712V10H5v10h5.8q.425 0 .713.288T11.8 21t-.288.713T10.8 22zm9.463-.462Q13 20.075 13 18t1.463-3.537T18 13t3.538 1.463T23 18t-1.463 3.538T18 23t-3.537-1.463m5.212-1.162l.7-.7L18.5 17.8V15h-1v3.2z"/></svg></span>
                <div>
                  <b>{formatEventDate(eventViewer.starts_at)}</b>
                  <small>Fecha y horario</small>
                </div>
                <span>
                  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="1em" height="1em"><path fill="currentColor" d="M13.413 11.413Q14 10.825 14 10t-.587-1.412T12 8t-1.412.588T10 10t.588 1.413T12 12t1.413-.587M12 22q-4.025-3.425-6.012-6.362T4 10.2q0-3.75 2.413-5.975T12 2t5.588 2.225T20 10.2q0 2.5-1.987 5.438T12 22"/></svg>
                </span>
                <div>
                  <b>{eventViewer.location_name || "Lugar por definir"}</b>
                  <small>
                    {eventViewer.location_address || "Sin dirección"}
                  </small>
                </div>
              </div>
              <div className="workspace-attendance-summary">
                <b>
                  {eventViewer.confirmed_count ??
                    eventViewer.attendances?.filter(
                      (attendance) => attendance.status === "confirmed",
                    ).length ??
                    0}{" "}
                  de {eventViewer.attendances?.length ?? 0} confirmados
                </b>
                <span>Tu respuesta</span>
              </div>
              <div className="workspace-attendance-actions">
                <button
                  type="button"
                  className={
                    eventViewer.my_attendance === "confirmed" ? "is-active" : ""
                  }
                  onClick={() => updateAttendance("confirmed")}
                >
                  Voy
                </button>
                <button
                  type="button"
                  className={
                    eventViewer.my_attendance === "pending" ? "is-active" : ""
                  }
                  onClick={() => updateAttendance("pending")}
                >
                  Pendiente
                </button>
                <button
                  type="button"
                  className={
                    eventViewer.my_attendance === "declined" ? "is-active" : ""
                  }
                  onClick={() => updateAttendance("declined")}
                >
                  No voy
                </button>
              </div>
              <div className="workspace-attendance-list">
                {(eventViewer.attendances ?? []).map((attendance) => (
                  <div key={attendance.user_id}>
                    <span className="workspace-attendance-avatar">
                      {attendance.user?.name?.charAt(0)?.toUpperCase()}
                    </span>
                    <b>{attendance.user?.name}</b>
                    <small>
                      {attendance.status === "confirmed"
                        ? "Confirmado"
                        : attendance.status === "declined"
                          ? "No asiste"
                          : "Pendiente"}
                    </small>
                  </div>
                ))}
              </div>
              <div className="workspace-event-actions">
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => {
                    setEventViewer(null);
                    openEditEvent(eventViewer);
                  }}
                >
                  Editar
                </button>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => setEventViewer(null)}
                >
                  Cerrar
                </button>
              </div>
            </aside>
          )}

          {pollEditor !== undefined && (
            <PollPanel
              poll={pollEditor}
              editing={pollEditing}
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
              onEdit={editPoll}
              onVote={(optionId) => votePoll(pollEditor.id, optionId)}
              onComplete={completePoll}
            />
          )}
        </section>
      </div>
    </main>
  );
}
