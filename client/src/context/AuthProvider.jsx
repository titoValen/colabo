import { useEffect, useState, useRef, useCallback } from "react";
import { AuthContext } from "@/hooks/useAuth";
import { apiFetch, ensureCsrfCookie } from "@/services/api";

const MAX_RETRIES = 3;

export default function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [isCheckingSession, setIsCheckingSession] = useState(true);
  const [sessionError, setSessionError] = useState(null);
  const [sessionRetryTrigger, setSessionRetryTrigger] = useState(0);
  const [isSessionExpired, setIsSessionExpired] = useState(false);

  const retryTimer = useRef(null);
  const wasAuthenticated = useRef(false);

  const isAuthenticated = Boolean(user);

  const cancelRetry = useCallback(() => {
    if (retryTimer.current) {
      clearTimeout(retryTimer.current);
      retryTimer.current = null;
    }
  }, []);

  const register = async (data) => {
    await ensureCsrfCookie();
    const { user: created } = await apiFetch("/register", {
      method: "POST",
      body: data,
    });
    wasAuthenticated.current = true;
    setUser(created);
    setSessionError(null);
    setIsSessionExpired(false);
  };

  const login = async (data) => {
    await ensureCsrfCookie();
    const { user: loggedIn } = await apiFetch("/login", {
      method: "POST",
      body: data,
    });
    wasAuthenticated.current = true;
    setUser(loggedIn);
    setSessionError(null);
    setIsSessionExpired(false);
  };

  const updateOnboardingStatus = async (body) => {
    const response = await apiFetch("/onboarding", { method: "POST", body });
    setUser(response.user);
    return response;
  };

  const updateProfile = async (body) => {
    const response = await apiFetch("/profile", { method: "PATCH", body });
    setUser(response.user);
    return response;
  };

  const completeOnboarding = (data) => updateOnboardingStatus(data);

  const skipOnboarding = () => updateOnboardingStatus({ saltar: true });

  const logout = async () => {
    cancelRetry();
    try {
      await apiFetch("/logout", { method: "POST" });
    } finally {
      wasAuthenticated.current = false;
      setUser(null);
      setSessionError(null);
      setIsCheckingSession(false);
    }
  };

  const deleteAccount = async () => {
    await apiFetch("/account", { method: "DELETE" });
    cancelRetry();
    wasAuthenticated.current = false;
    setUser(null);
    setSessionError(null);
    setIsCheckingSession(false);
  };

  // Sesión vencida: estaba logueado y ahora /me responde 401 o 419.
  const expireSession = useCallback(() => {
    cancelRetry();
    wasAuthenticated.current = false;
    setUser(null);
    setSessionError(null);
    setIsCheckingSession(false);
    setIsSessionExpired(true);
  }, [cancelRetry]);

  const clearSessionExpiredNotice = useCallback(() => {
    setIsSessionExpired(false);
  }, []);

  // Verificación inicial y reintentos ante errores de red o 5xx.
  // Un 401 no es error: significa "no hay sesión".
  useEffect(() => {
    let isCancelled = false;
    let retryCount = 0;

    const verifySession = async () => {
      try {
        const { user: current } = await apiFetch("/me");
        if (isCancelled) return;

        wasAuthenticated.current = true;
        setUser(current);
        setSessionError(null);
        setIsCheckingSession(false);
      } catch (error) {
        if (isCancelled) return;

        if (error.status === 401 || error.status === 419) {
          if (wasAuthenticated.current) {
            expireSession();
          } else {
            setUser(null);
            setIsCheckingSession(false);
          }
          return;
        }

        setSessionError(error);

        if (retryCount < MAX_RETRIES) {
          const delay = 1000 * 2 ** retryCount;
          retryCount += 1;
          retryTimer.current = setTimeout(verifySession, delay);
        } else {
          setIsCheckingSession(false);
        }
      }
    };

    verifySession();

    return () => {
      isCancelled = true;
      cancelRetry();
    };
  }, [sessionRetryTrigger, expireSession, cancelRetry]);

  const retrySession = useCallback(() => {
    cancelRetry();
    setSessionError(null);
    setIsCheckingSession(true);
    setSessionRetryTrigger((count) => count + 1);
  }, [cancelRetry]);

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated,
        register,
        login,
        logout,
        deleteAccount,
        updateProfile,
        completeOnboarding,
        skipOnboarding,
        isCheckingSession,
        sessionError,
        retrySession,
        isSessionExpired,
        clearSessionExpiredNotice,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}
