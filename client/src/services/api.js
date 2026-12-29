const API_URL = import.meta.env.VITE_API_URL ?? "http://localhost:8000/api";
const API_ROOT = API_URL.replace(/\/api\/?$/, "");
const MUTATING_METHODS = ["POST", "PUT", "PATCH", "DELETE"];

export class ApiError extends Error {
  constructor(message, { status = 0, code = "unknown", errors = {} } = {}) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.errors = errors;
  }
}

const MESSAGES_BY_STATUS = {
  400: "Revisa los datos enviados e intenta de nuevo.",
  401: "Tu sesión venció. Vuelve a iniciar sesión.",
  403: "No tienes permiso para hacer esto.",
  404: "No encontramos lo que buscabas.",
  419: "Tu sesión venció. Vuelve a iniciar sesión.",
  422: "Revisa los datos ingresados.",
  429: "Hiciste demasiados intentos. Espera un momento.",
};

const SERVER_ERROR_MESSAGE =
  "Tenemos un problema en el servidor. Intenta más tarde.";

function readCookie(name) {
  const escaped = name.replace(/[$()*+.?[\\\]^{|}]/g, "\\$&");
  const match = document.cookie.match(new RegExp(`(?:^|; )${escaped}=([^;]*)`));

  return match ? decodeURIComponent(match[1]) : null;
}

export async function ensureCsrfCookie() {
  if (readCookie("XSRF-TOKEN")) return;

  await fetch(`${API_ROOT}/sanctum/csrf-cookie`, { credentials: "include" });
}

export async function apiFetch(path, { method = "GET", body } = {}) {
  const isFormData = body instanceof FormData;
  const isMutating = MUTATING_METHODS.includes(method);

  if (isMutating) await ensureCsrfCookie();

  let res;

  try {
    res = await fetch(`${API_URL}${path}`, {
      method,
      credentials: "include",
      headers: {
        Accept: "application/json",
        ...(!isFormData && { "Content-Type": "application/json" }),
        ...(isMutating && { "X-XSRF-TOKEN": readCookie("XSRF-TOKEN") ?? "" }),
      },
      body: isFormData ? body : body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError(
      "No pudimos conectarnos con Colabo. Revisa tu conexión e intenta de nuevo.",
      { code: "network" },
    );
  }

  const data = res.status === 204 ? null : await res.json().catch(() => null);

  if (!res.ok) {
    const isServer = res.status >= 500;

    throw new ApiError(
      isServer
        ? SERVER_ERROR_MESSAGE
        : (MESSAGES_BY_STATUS[res.status] ?? "Error en la solicitud."),
      {
        status: res.status,
        code: data?.code ?? (isServer ? "server_error" : "request_error"),
        errors: data?.errors ?? {},
      },
    );
  }

  return data;
}
