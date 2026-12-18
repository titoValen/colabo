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
import GetTogether from "@/assets/icons/get_together.svg";
import Tasks from "@/assets/icons/tasks-sidebar.svg";
import Poll from "@/assets/icons/poll.svg";
import Agreement from "@/assets/icons/agreements_workspace.svg";
import Calendar from "@/assets/icons/calendar_workspace.svg";
import "@/styles/groups/group-workspace.css";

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
    color: "orange",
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
    const visibleOptions = shape.props.options.slice(0, 3);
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
    const openPoll = (event) => {
      event.stopPropagation();
      window.dispatchEvent(
        new CustomEvent("colabo:poll-open", {
          detail: { pollId: shape.props.pollId },
        }),
      );
    };

    return (
      <HTMLContainer className="colabo-poll-shape">
        <div className="colabo-poll-shape__topline">
          <span className="colabo-poll-shape__icon" aria-hidden="true">
            <img src={Poll} alt="" />
          </span>
          <strong>Encuesta</strong>
          <span
            className={`colabo-poll-shape__status${
              shape.props.closed ? " colabo-poll-shape__status--closed" : ""
            }`}
          >
            {shape.props.closed ? "Cerrada" : "Activa"}
          </span>
        </div>
        <h3 className="colabo-poll-shape__title">{shape.props.title}</h3>

        <div className="colabo-poll-shape__options">
          {visibleOptions.map((option, index) => {
            const percentage = Math.min(100, Math.max(0, option.percentage));
            const isSelected = selectedOptionIds.includes(option.id);

            return (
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
                  aria-pressed={isSelected}
                  aria-label={`${isSelected ? "Quitar voto de" : "Votar por"} ${
                    option.label
                  }`}
                >
                  <span
                    className={`colabo-poll-shape__checkbox${
                      isSelected
                        ? " colabo-poll-shape__checkbox--checked"
                        : ""
                    }`}
                    aria-hidden="true"
                  >
                    {isSelected ? "✓" : ""}
                  </span>
                  <div className="colabo-poll-shape__option-header">
                    <strong>{option.label}</strong>
                    <span>{percentage}%</span>
                  </div>
                  <div className="colabo-poll-shape__bar">
                    <span style={{ width: `${percentage}%` }} />
                  </div>
                </button>
              </div>
            );
          })}
        </div>

        <div className="colabo-poll-shape__footer">
          <span>
            {shape.props.totalVotes} voto
            {shape.props.totalVotes === 1 ? "" : "s"}
            {shape.props.options.length > visibleOptions.length &&
              ` · +${shape.props.options.length - visibleOptions.length} opciones`}
          </span>
          <button
            type="button"
            className="colabo-poll-shape__open"
            onPointerDown={(event) => event.stopPropagation()}
            onClick={openPoll}
            aria-label={`Ver encuesta ${shape.props.title}`}
          >
            Ver encuesta
          </button>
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
              <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="1em" height="1em"><path fill="currentColor" fillRule="evenodd" d="M2 12C2 6.477 6.477 2 12 2s10 4.477 10 10s-4.477 10-10 10S2 17.523 2 12m11-5a1 1 0 1 0-2 0v3.764a3 3 0 0 0 1.658 2.683l2.895 1.447a1 1 0 1 0 .894-1.788l-2.894-1.448a1 1 0 0 1-.553-.894z" clipRule="evenodd"/></svg>
            </span>
            <span>
              <b>{shape.props.startsAt || "Fecha por definir"}</b>
              <small>Horario del encuentro</small>
            </span>
          </div>
          <div>
            <span className="colabo-event-shape__fact-icon">
              <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="1em" height="1em"><path fill="currentColor" d="M11.3 21.2q-.35-.125-.625-.375Q9.05 19.325 7.8 17.9t-2.087-2.762t-1.275-2.575T4 10.2q0-3.75 2.413-5.975T12 2t5.588 2.225T20 10.2q0 1.125-.437 2.363t-1.275 2.575T16.2 17.9t-2.875 2.925q-.275.25-.625.375t-.7.125t-.7-.125m2.113-9.787Q14 10.825 14 10t-.587-1.412T12 8t-1.412.588T10 10t.588 1.413T12 12t1.413-.587"/></svg>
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
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="1.3em" height="1.3em"><path fill="currentColor" d="M12 5.5A3.5 3.5 0 0 1 15.5 9a3.5 3.5 0 0 1-3.5 3.5A3.5 3.5 0 0 1 8.5 9A3.5 3.5 0 0 1 12 5.5M5 8c.56 0 1.08.15 1.53.42c-.15 1.43.27 2.85 1.13 3.96C7.16 13.34 6.16 14 5 14a3 3 0 0 1-3-3a3 3 0 0 1 3-3m14 0a3 3 0 0 1 3 3a3 3 0 0 1-3 3c-1.16 0-2.16-.66-2.66-1.62a5.54 5.54 0 0 0 1.13-3.96c.45-.27.97-.42 1.53-.42M5.5 18.25c0-2.07 2.91-3.75 6.5-3.75s6.5 1.68 6.5 3.75V20h-13zM0 20v-1.5c0-1.39 1.89-2.56 4.45-2.9c-.59.68-.95 1.62-.95 2.65V20zm24 0h-3.5v-1.75c0-1.03-.36-1.97-.95-2.65c2.56.34 4.45 1.51 4.45 2.9z"/></svg>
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

const TASK_STATUS_LABELS = {
  pending: "Pendiente",
  in_progress: "En progreso",
  completed: "Completada",
  cancelled: "Cancelada",
};

const taskCardProps = {
  w: T.number,
  h: T.number,
  taskId: T.number,
  title: T.string,
  description: T.string,
  dueAt: T.string,
  status: T.string,
  progress: T.number,
  completedSubtasks: T.number,
  totalSubtasks: T.number,
  assignees: T.arrayOf(T.string),
};

class TaskCardShapeUtil extends BaseBoxShapeUtil {
  static type = "task-card";
  static props = taskCardProps;

  getDefaultProps() {
    return {
      w: 350,
      h: 250,
      taskId: 0,
      title: "Nueva tarea",
      description: "",
      dueAt: "",
      status: "pending",
      progress: -1,
      completedSubtasks: 0,
      totalSubtasks: 0,
      assignees: [],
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
        new CustomEvent("colabo:task-open", {
          detail: { taskId: shape.props.taskId, mode },
        }),
      );
    };
    const hasSubtasks = shape.props.totalSubtasks > 0;
    const progress = hasSubtasks
      ? Math.min(100, Math.max(0, shape.props.progress))
      : null;
    const assignees = shape.props.assignees ?? [];

    return (
      <HTMLContainer className="colabo-task-shape">
        <div className="colabo-task-shape__topline">
          <span className="colabo-task-shape__icon" aria-hidden="true">
            <img src={Tasks} alt="" />
          </span>
          <strong>Tarea</strong>
          <span
            className={`colabo-task-shape__status colabo-task-shape__status--${shape.props.status}`}
          >
            {TASK_STATUS_LABELS[shape.props.status] ?? "Pendiente"}
          </span>
          <button
            type="button"
            className="colabo-task-shape__more"
            onPointerDown={(event) => event.stopPropagation()}
            onClick={open("detail")}
            aria-label="Ver tarea"
          >
            ⋯
          </button>
        </div>
        <h3>{shape.props.title}</h3>
        {shape.props.description && (
          <p className="colabo-task-shape__description">
            {shape.props.description}
          </p>
        )}
        {(shape.props.dueAt || assignees.length > 0) && (
          <div className="colabo-task-shape__meta">
            {shape.props.dueAt && (
              <span className="colabo-task-shape__due">
                <span aria-hidden="true">
                  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="1em" height="1em"><path fill="currentColor" fill-rule="evenodd" d="M2 12C2 6.477 6.477 2 12 2s10 4.477 10 10s-4.477 10-10 10S2 17.523 2 12m11-5a1 1 0 1 0-2 0v3.764a3 3 0 0 0 1.658 2.683l2.895 1.447a1 1 0 1 0 .894-1.788l-2.894-1.448a1 1 0 0 1-.553-.894z" clip-rule="evenodd"></path></svg>
                </span>
                {shape.props.dueAt}
              </span>
            )}
            {assignees.length > 0 && (
              <div
                className="colabo-task-shape__avatars"
                role="group"
                aria-label={`Responsables: ${assignees.join(", ")}`}
              >
                {assignees.slice(0, 4).map((assignee) => (
                  <span key={assignee} title={assignee}>
                    {assignee
                      .split(/\s+/)
                      .slice(0, 2)
                      .map((part) => part.charAt(0).toUpperCase())
                      .join("")}
                  </span>
                ))}
                {assignees.length > 4 && (
                  <span className="colabo-task-shape__extra">
                    +{assignees.length - 4}
                  </span>
                )}
              </div>
            )}
          </div>
        )}
        {hasSubtasks && (
          <div className="colabo-task-shape__progress">
            <div>
              <b>Progreso</b>
              <span>
                {shape.props.completedSubtasks}/{shape.props.totalSubtasks}
              </span>
            </div>
            <span className="colabo-task-shape__progress-track">
              <span style={{ width: `${progress}%` }} />
            </span>
          </div>
        )}
        <div className="colabo-task-shape__actions">
          <button
            type="button"
            onPointerDown={(event) => event.stopPropagation()}
            onClick={open("edit")}
          >
            ✎ Editar
          </button>
          <button
            type="button"
            onPointerDown={(event) => event.stopPropagation()}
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

function taskCardData(task) {
  const due = task.due_at ? new Date(task.due_at) : null;
  return {
    title: task.title || "Nueva tarea",
    description: task.description || "",
    dueAt:
      due && !Number.isNaN(due.getTime())
        ? new Intl.DateTimeFormat("es", {
            day: "numeric",
            month: "short",
          }).format(due)
        : "",
    status: task.status || "pending",
    progress: task.progress ?? -1,
    completedSubtasks: task.completed_subtasks ?? 0,
    totalSubtasks: task.total_subtasks ?? task.subtasks?.length ?? 0,
    assignees: (task.assignees ?? []).map((user) => user.name || "?"),
  };
}

function createTaskShape(editor, task, position = {}) {
  const shapeId = createShapeId();
  editor.createShape({
    id: shapeId,
    type: "task-card",
    x: task.position_x ?? position.x ?? 420,
    y: task.position_y ?? position.y ?? 90,
    props: { w: 350, h: 250, taskId: task.id, ...taskCardData(task) },
    meta: { colaboType: "task", taskId: task.id },
  });
  return shapeId;
}

function updateTaskShape(editor, shapeId, task) {
  if (!editor || !shapeId) return;
  const current = editor.getShape(shapeId);
  editor.updateShape({
    id: shapeId,
    type: "task-card",
    props: { ...current?.props, taskId: task.id, ...taskCardData(task) },
  });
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

function TaskAssigneePicker({ members, selected, onChange }) {
  return (
    <div className="workspace-task-assignees">
      {members.map((member) => {
        const active = selected.includes(member.id);
        return (
          <button
            type="button"
            key={member.id}
            className={active ? "is-selected" : ""}
            aria-pressed={active}
            onClick={() =>
              onChange(
                active
                  ? selected.filter((id) => id !== member.id)
                  : [...selected, member.id],
              )
            }
          >
            <span aria-hidden="true">
              {member.name?.charAt(0)?.toUpperCase() || "?"}
            </span>
            {member.name}
          </button>
        );
      })}
    </div>
  );
}

function TaskEditorPanel({
  draft,
  members,
  editing,
  saving,
  error,
  onChange,
  onClose,
  onSave,
}) {
  return (
    <aside
      className="workspace-event-panel workspace-task-panel"
      aria-label={editing ? "Editar tarea" : "Nueva tarea"}
    >
      <PanelHeader
        eyebrow="Herramienta Tareas"
        title={editing ? "Editar tarea" : "Nueva tarea"}
        onClose={onClose}
        closeLabel="Cerrar editor"
      />
      <p className="workspace-event-intro">
        Organiza responsabilidades y asígnalas a quienes participan.
      </p>
      <form className="workspace-event-form" onSubmit={onSave}>
        <label>
          Nombre de la tarea
          <input
            required
            maxLength="255"
            value={draft.title}
            onChange={(event) => onChange("title", event.target.value)}
            placeholder="Ej. Organizar el asado"
          />
        </label>
        <label>
          Descripción
          <textarea
            rows="3"
            value={draft.description}
            onChange={(event) => onChange("description", event.target.value)}
            placeholder="Agrega contexto o instrucciones"
          />
        </label>
        <div className="workspace-event-fields">
          <label>
            Fecha límite
            <input
              type="date"
              value={draft.due_date}
              onChange={(event) => onChange("due_date", event.target.value)}
            />
          </label>
          <label>
            Hora
            <input
              type="time"
              value={draft.due_time}
              onChange={(event) => onChange("due_time", event.target.value)}
            />
          </label>
        </div>
        <label>
          Estado
          <select
            value={draft.status}
            onChange={(event) => onChange("status", event.target.value)}
          >
            <option value="pending">Pendiente</option>
            <option value="in_progress">En progreso</option>
            <option value="completed">Completada</option>
            <option value="cancelled">Cancelada</option>
          </select>
        </label>
        <div>
          <strong className="workspace-task-label">Responsables</strong>
          <TaskAssigneePicker
            members={members}
            selected={draft.assignee_ids}
            onChange={(value) => onChange("assignee_ids", value)}
          />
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
              : editing
                ? "Guardar cambios"
                : "Crear tarea"}
          </button>
        </div>
      </form>
    </aside>
  );
}

function TaskDetailPanel({
  task,
  members,
  onClose,
  onEdit,
  onChangeStatus,
  onAddSubtask,
  onUpdateSubtask,
  onDeleteSubtask,
}) {
  const [subtaskDraft, setSubtaskDraft] = useState({
    title: "",
    description: "",
    due_at: "",
    status: "pending",
    assignee_ids: [],
  });
  const [adding, setAdding] = useState(false);
  const [subtaskError, setSubtaskError] = useState("");
  const submitSubtask = async (event) => {
    event.preventDefault();
    if (!subtaskDraft.title.trim()) return;
    setAdding(true);
    setSubtaskError("");
    try {
      await onAddSubtask(subtaskDraft);
      setSubtaskDraft({
        title: "",
        description: "",
        due_at: "",
        status: "pending",
        assignee_ids: [],
      });
    } catch (error) {
      setSubtaskError(error.message ?? "No pudimos crear la subtarea.");
    } finally {
      setAdding(false);
    }
  };
  const hasSubtasks = task.total_subtasks > 0;
  return (
    <aside
      className="workspace-event-panel workspace-task-panel workspace-task-detail"
      aria-label="Detalle de tarea"
    >
      <PanelHeader
        eyebrow="Tarea"
        title={task.title}
        onClose={onClose}
        closeLabel="Cerrar tarea"
      />
      <span
        className={`workspace-task-detail__status workspace-task-detail__status--${task.status}`}
      >
        {TASK_STATUS_LABELS[task.status]}
      </span>
      <p className="workspace-event-intro">
        {task.description || "Sin descripción."}
      </p>
      <div className="workspace-task-detail__facts">
        <span><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="1em" height="1em"><path fill="currentColor" fill-rule="evenodd" d="M2 12C2 6.477 6.477 2 12 2s10 4.477 10 10s-4.477 10-10 10S2 17.523 2 12m11-5a1 1 0 1 0-2 0v3.764a3 3 0 0 0 1.658 2.683l2.895 1.447a1 1 0 1 0 .894-1.788l-2.894-1.448a1 1 0 0 1-.553-.894z" clip-rule="evenodd"></path></svg></span>
        <b>
          {task.due_at
            ? new Intl.DateTimeFormat("es", {
                dateStyle: "medium",
                timeStyle: "short",
              }).format(new Date(task.due_at))
            : "Sin fecha límite"}
        </b>
      </div>
      <div className="workspace-task-detail__assignees">
        <strong>Responsables</strong>
        <div>
          {(task.assignees ?? []).map((member) => (
            <span key={member.id} title={member.name}>
              {member.name?.charAt(0)?.toUpperCase()}
            </span>
          ))}
          <small>
            {task.assignees?.length
              ? task.assignees.map((member) => member.name).join(", ")
              : "Sin asignar"}
          </small>
        </div>
      </div>
      {hasSubtasks && (
        <div className="workspace-task-progress">
          <div>
            <strong>Progreso</strong>
            <span>
              {task.completed_subtasks}/{task.total_subtasks} · {task.progress}%
            </span>
          </div>
          <span>
            <i style={{ width: `${task.progress}%` }} />
          </span>
        </div>
      )}
      {task.status !== "cancelled" && (
        <div className="workspace-task-detail__quick-status">
          <strong>Actualizar estado</strong>
          <div>
            <button
              type="button"
              className={task.status === "pending" ? "is-active" : ""}
              onClick={() => onChangeStatus("pending")}
            >
              Pendiente
            </button>
            <button
              type="button"
              className={task.status === "in_progress" ? "is-active" : ""}
              onClick={() => onChangeStatus("in_progress")}
            >
              En progreso
            </button>
            <button
              type="button"
              className={task.status === "completed" ? "is-active" : ""}
              onClick={() => onChangeStatus("completed")}
              disabled={hasSubtasks && task.progress < 100}
            >
              Completada
            </button>
          </div>
        </div>
      )}
      {hasSubtasks && (
        <section className="workspace-subtasks">
          <div className="workspace-subtasks__heading">
            <strong>Subtareas</strong>
            <span>{task.total_subtasks}</span>
          </div>
          {task.subtasks.map((subtask) => (
            <div className="workspace-subtask" key={subtask.id}>
              <button
                type="button"
                className={`workspace-subtask__check ${subtask.status === "completed" ? "is-complete" : ""}`}
                onClick={() =>
                  onUpdateSubtask(subtask, {
                    status:
                      subtask.status === "completed" ? "pending" : "completed",
                  })
                }
                aria-label="Cambiar estado"
              >
                {subtask.status === "completed" ? "✓" : ""}
              </button>
              <div>
                <b>{subtask.title}</b>
                <small>
                  {(subtask.assignees ?? [])
                    .map((member) => member.name)
                    .join(", ") || "Sin responsable"}
                </small>
              </div>
              <button
                type="button"
                className="workspace-subtask__delete"
                onClick={() => onDeleteSubtask(subtask)}
                aria-label="Eliminar subtarea"
              >
                ×
              </button>
            </div>
          ))}
        </section>
      )}
      <form className="workspace-subtask-form" onSubmit={submitSubtask}>
        <strong>Agregar subtarea</strong>
        <input
          required
          value={subtaskDraft.title}
          onChange={(event) =>
            setSubtaskDraft((current) => ({
              ...current,
              title: event.target.value,
            }))
          }
          placeholder="Ej. Comprar bebidas"
        />
        <TaskAssigneePicker
          members={members}
          selected={subtaskDraft.assignee_ids}
          onChange={(value) =>
            setSubtaskDraft((current) => ({ ...current, assignee_ids: value }))
          }
        />
        {subtaskError && <p className="workspace-form-error">{subtaskError}</p>}
        <button type="submit" className="btn btn-secondary" disabled={adding}>
          {adding ? "Agregando…" : "+ Agregar subtarea"}
        </button>
      </form>
      <div className="workspace-event-actions">
        <button type="button" className="btn btn-secondary" onClick={onEdit}>
          Editar
        </button>
        <button type="button" className="btn btn-primary" onClick={onClose}>
          Cerrar
        </button>
      </div>
    </aside>
  );
}

function WorkspaceLibrary({
  editor,
  events,
  polls,
  tasks,
  onCreateEvent,
  onEditEvent,
  onCreatePoll,
  onOpenPoll,
  onCreateTask,
  onOpenTask,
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

    if (tool.type === "task") {
      onCreateTask();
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

      {tasks.length > 0 && (
        <div className="workspace-events-list workspace-tasks-list">
          <strong>Tareas del grupo</strong>
          {tasks.slice(0, 3).map((task) => (
            <button
              type="button"
              key={task.id}
              onClick={() => onOpenTask(task)}
            >
              <span>{task.title}</span>
              <small>{TASK_STATUS_LABELS[task.status] ?? "Pendiente"}</small>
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
  const taskShapeIds = useRef(new Map());
  const taskPositionTimers = useRef(new Map());

  const [editor, setEditor] = useState(null);
  const [result, setResult] = useState({
    id: null,
    data: null,
    error: null,
  });
  const [events, setEvents] = useState([]);
  const [polls, setPolls] = useState([]);
  const [tasks, setTasks] = useState([]);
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
  const [taskEditor, setTaskEditor] = useState(undefined);
  const [taskViewer, setTaskViewer] = useState(null);
  const [taskDraft, setTaskDraft] = useState({
    title: "",
    description: "",
    due_date: "",
    due_time: "",
    status: "pending",
    assignee_ids: [],
  });
  const [taskSaving, setTaskSaving] = useState(false);
  const [taskError, setTaskError] = useState("");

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
        setTasks(data.work_tasks ?? []);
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

    apiFetch(`/groups/${groupId}/tasks`, { token })
      .then((data) => {
        if (!cancelled) setTasks(data.data ?? data ?? []);
      })
      .catch(() => {
        if (!cancelled) setTasks([]);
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

      if (shape.meta?.colaboType === "task" && shape.meta.taskId) {
        if (shape.type === "task-card") {
          taskShapeIds.current.set(shape.meta.taskId, shape.id);
        } else {
          mountedEditor.deleteShape(shape.id);
        }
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

  useEffect(() => {
    if (!editor || tasks.length === 0) return;

    tasks.forEach((task, index) => {
      const existingShapeId = taskShapeIds.current.get(task.id);

      if (!existingShapeId) {
        taskShapeIds.current.set(
          task.id,
          createTaskShape(editor, task, {
            x: 420,
            y: 90 + index * 280,
          }),
        );
        return;
      }

      updateTaskShape(editor, existingShapeId, task);
    });
  }, [editor, tasks]);

  useEffect(() => {
    if (!editor) return undefined;
    const timers = taskPositionTimers.current;

    const stopListening = editor.store.listen(
      (entry) => {
        Object.values(entry.changes.updated).forEach(([, next]) => {
          if (next.typeName !== "shape" || next.meta?.colaboType !== "task") {
            return;
          }

          const taskId = next.meta.taskId;
          const previousTimer = timers.get(taskId);
          if (previousTimer) clearTimeout(previousTimer);

          const timer = setTimeout(() => {
            apiFetch(`/tasks/${taskId}/position`, {
              method: "PATCH",
              body: { x: next.x, y: next.y },
              token,
            }).catch(() => {});
            timers.delete(taskId);
          }, 350);

          timers.set(taskId, timer);
        });
      },
      { source: "user", scope: "document" },
    );

    return () => {
      stopListening();
      timers.forEach((timer) => clearTimeout(timer));
      timers.clear();
    };
  }, [editor, token]);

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

  const openNewTask = () => {
    setTaskError("");
    setTaskDraft({
      title: "",
      description: "",
      due_date: "",
      due_time: "",
      status: "pending",
      assignee_ids: [],
    });
    setTaskEditor(null);
    setTaskViewer(null);
  };

  const openEditTask = (task) => {
    setTaskError("");
    const due = task.due_at ? new Date(task.due_at) : null;
    setTaskDraft({
      title: task.title ?? "",
      description: task.description ?? "",
      due_date:
        due && !Number.isNaN(due.getTime())
          ? due.toISOString().slice(0, 10)
          : "",
      due_time:
        due && !Number.isNaN(due.getTime())
          ? due.toTimeString().slice(0, 5)
          : "",
      status: task.status ?? "pending",
      assignee_ids: (task.assignees ?? []).map((member) => member.id),
    });
    setTaskEditor(task);
    setTaskViewer(null);
  };

  const saveTask = async (submitEvent) => {
    submitEvent.preventDefault();
    setTaskSaving(true);
    setTaskError("");
    try {
      const payload = {
        group_id: Number(groupId),
        title: taskDraft.title,
        description: taskDraft.description || null,
        due_at: taskDraft.due_date
          ? `${taskDraft.due_date} ${taskDraft.due_time || "23:59"}:00`
          : null,
        status: taskDraft.status,
        assignee_ids: taskDraft.assignee_ids,
      };
      const saved = await apiFetch(
        taskEditor ? `/tasks/${taskEditor.id}` : "/tasks",
        { method: taskEditor ? "PATCH" : "POST", body: payload, token },
      );
      setTasks((current) =>
        taskEditor
          ? current.map((item) => (item.id === saved.id ? saved : item))
          : [...current, saved],
      );
      const shapeId = taskShapeIds.current.get(saved.id);
      if (shapeId) updateTaskShape(editorRef.current, shapeId, saved);
      else
        taskShapeIds.current.set(
          saved.id,
          createTaskShape(editorRef.current, saved),
        );
      setTaskEditor(undefined);
      setTaskViewer(saved);
    } catch (error) {
      setTaskError(error.message ?? "No pudimos guardar la tarea.");
    } finally {
      setTaskSaving(false);
    }
  };

  const updateTaskInState = (updated) => {
    setTasks((current) =>
      current.map((task) => (task.id === updated.id ? updated : task)),
    );
    setTaskViewer(updated);
    updateTaskShape(
      editorRef.current,
      taskShapeIds.current.get(updated.id),
      updated,
    );
  };

  const updateTaskStatus = async (status) => {
    if (!taskViewer?.id) return;
    const updated = await apiFetch(`/tasks/${taskViewer.id}`, {
      method: "PATCH",
      body: { status },
      token,
    });
    updateTaskInState(updated);
  };

  const addSubtask = async (subtask) => {
    const response = await apiFetch(`/tasks/${taskViewer.id}/subtasks`, {
      method: "POST",
      body: subtask,
      token,
    });
    updateTaskInState(response.task ?? response);
  };

  const updateSubtask = async (subtask, changes) => {
    const response = await apiFetch(`/subtasks/${subtask.id}`, {
      method: "PATCH",
      body: changes,
      token,
    });
    updateTaskInState(response.task ?? response);
  };

  const deleteSubtask = async (subtask) => {
    const response = await apiFetch(`/subtasks/${subtask.id}`, {
      method: "DELETE",
      token,
    });
    updateTaskInState(response.task ?? response);
  };

  useEffect(() => {
    const handleCanvasVote = (event) => {
      const { pollId, optionId } = event.detail ?? {};

      if (pollId && optionId) {
        votePoll(pollId, optionId);
      }
    };
    const handleCanvasOpen = (event) => {
      const selectedPoll = polls.find(
        (poll) => poll.id === event.detail?.pollId,
      );
      if (!selectedPoll) return;
      setPollError("");
      setPollEditing(false);
      setPollEditor(selectedPoll);
    };

    window.addEventListener("colabo:poll-vote", handleCanvasVote);
    window.addEventListener("colabo:poll-open", handleCanvasOpen);

    return () => {
      window.removeEventListener("colabo:poll-vote", handleCanvasVote);
      window.removeEventListener("colabo:poll-open", handleCanvasOpen);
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

  useEffect(() => {
    const handleTaskOpen = ({ detail }) => {
      const selected = tasks.find((task) => task.id === detail?.taskId);
      if (!selected) return;
      if (detail.mode === "edit") openEditTask(selected);
      else setTaskViewer(selected);
    };
    window.addEventListener("colabo:task-open", handleTaskOpen);
    return () => window.removeEventListener("colabo:task-open", handleTaskOpen);
  }, [tasks]);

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
            tasks={tasks}
            onCreateEvent={openNewEvent}
            onEditEvent={openEditEvent}
            onCreatePoll={openNewPoll}
            onOpenPoll={openPoll}
            onCreateTask={openNewTask}
            onOpenTask={setTaskViewer}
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
            shapeUtils={[
              PollCardShapeUtil,
              EventCardShapeUtil,
              TaskCardShapeUtil,
            ]}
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
                <span><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="1em" height="1em"><path fill="currentColor" fill-rule="evenodd" d="M2 12C2 6.477 6.477 2 12 2s10 4.477 10 10s-4.477 10-10 10S2 17.523 2 12m11-5a1 1 0 1 0-2 0v3.764a3 3 0 0 0 1.658 2.683l2.895 1.447a1 1 0 1 0 .894-1.788l-2.894-1.448a1 1 0 0 1-.553-.894z" clip-rule="evenodd"></path></svg></span>
                <div>
                  <b>{formatEventDate(eventViewer.starts_at)}</b>
                  <small>Fecha y horario</small>
                </div>
                <span>
                  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="1em" height="1em"><path fill="currentColor" d="M11.3 21.2q-.35-.125-.625-.375Q9.05 19.325 7.8 17.9t-2.087-2.762t-1.275-2.575T4 10.2q0-3.75 2.413-5.975T12 2t5.588 2.225T20 10.2q0 1.125-.437 2.363t-1.275 2.575T16.2 17.9t-2.875 2.925q-.275.25-.625.375t-.7.125t-.7-.125m2.113-9.787Q14 10.825 14 10t-.587-1.412T12 8t-1.412.588T10 10t.588 1.413T12 12t1.413-.587"/></svg>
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

          {taskEditor !== undefined && (
            <TaskEditorPanel
              draft={taskDraft}
              members={members}
              editing={Boolean(taskEditor)}
              saving={taskSaving}
              error={taskError}
              onChange={(field, value) =>
                setTaskDraft((current) => ({ ...current, [field]: value }))
              }
              onClose={() => setTaskEditor(undefined)}
              onSave={saveTask}
            />
          )}

          {taskViewer && (
            <TaskDetailPanel
              task={taskViewer}
              members={members}
              onClose={() => setTaskViewer(null)}
              onEdit={() => openEditTask(taskViewer)}
              onChangeStatus={updateTaskStatus}
              onAddSubtask={addSubtask}
              onUpdateSubtask={updateSubtask}
              onDeleteSubtask={deleteSubtask}
            />
          )}
        </section>
      </div>
    </main>
  );
}
