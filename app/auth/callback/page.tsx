"use client";

import { useEffect, useState, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { activateSurface } from "@/lib/auth-role";
import { consumePostLoginReturn, fetchActiveSession } from "@/lib/clientAuth";

function CallbackContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [status, setStatus] = useState("Verificando tu cuenta de Google...");

  useEffect(() => {
    let mounted = true;

    async function handleAuth() {
      try {
        const role = (searchParams.get("role") || localStorage.getItem("el_ganador_role") || "customer") as "customer" | "business";
        const isDirect = searchParams.get("direct") === "1";

        if (isDirect) {
          setStatus("¡Cuenta verificada con Google! Entrando a El Ganador...");
          localStorage.setItem("el_ganador_role", role);
          activateSurface(role === "business" ? "business" : "customer");
          await fetchActiveSession();
          const dest = role === "business" ? "/empresario" : consumePostLoginReturn("/");
          window.location.href = dest;
          return;
        }

        // Obtener la sesión activa de Supabase tras el retorno de Google
        const { data: { session }, error: sessionError } = await supabase.auth.getSession();

        if (sessionError) throw sessionError;

        if (session?.user) {
          const user = session.user;
          const email = user.email || "";
          const name = user.user_metadata?.full_name || user.user_metadata?.name || user.user_metadata?.given_name || email.split("@")[0];
          const avatarUrl = user.user_metadata?.avatar_url || user.user_metadata?.picture || "";

          setStatus("¡Cuenta verificada! Iniciando sesión en El Ganador...");

          // Sincronizar con el backend de El Ganador para emitir la cookie de sesión oficial
          const res = await fetch("/api/auth/google", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              role,
              email,
              name,
              businessName: name,
              avatarUrl,
            }),
          });

          const data = await res.json();
          if (!res.ok) throw new Error(data.error || "No se pudo sincronizar la sesión.");

          localStorage.setItem("el_ganador_role", role);
          window.location.href = role === "business" ? "/admin" : "/";
          return;
        }

        // Si la sesión aún no se ha consolidado en el storage, escuchar el cambio de estado de Supabase
        const { data: authListener } = supabase.auth.onAuthStateChange(async (event, session) => {
          if ((event === "SIGNED_IN" || event === "TOKEN_REFRESHED") && session?.user) {
            const user = session.user;
            const email = user.email || "";
            const name = user.user_metadata?.full_name || user.user_metadata?.name || user.user_metadata?.given_name || email.split("@")[0];
            const avatarUrl = user.user_metadata?.avatar_url || user.user_metadata?.picture || "";

            setStatus("¡Cuenta verificada! Iniciando sesión en El Ganador...");

            const res = await fetch("/api/auth/google", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                role,
                email,
                name,
                businessName: name,
                avatarUrl,
              }),
            });

            const data = await res.json();
            if (res.ok) {
              localStorage.setItem("el_ganador_role", role);
              window.location.href = role === "business" ? "/admin" : "/";
            }
          }
        });

        // Timeout de seguridad en caso de cancelación
        setTimeout(() => {
          if (mounted) {
            setStatus("Redirigiendo al inicio de sesión...");
            setTimeout(() => {
              window.location.href = "/ingreso";
            }, 1000);
          }
        }, 5000);

        return () => {
          authListener?.subscription?.unsubscribe();
        };
      } catch (err: any) {
        console.error("Error en callback de autenticación:", err);
        setStatus("Error al conectar con Google. Redirigiendo a ingreso...");
        setTimeout(() => {
          window.location.href = "/ingreso";
        }, 1200);
      }
    }

    handleAuth();

    return () => {
      mounted = false;
    };
  }, [router, searchParams]);

  return (
    <div style={{
      minHeight: "100vh",
      display: "flex",
      flexDirection: "column",
      alignItems: "center",
      justifyContent: "center",
      background: "radial-gradient(circle at 50% 30%, #0f7654 0%, #064e3b 50%, #02281a 100%)",
      color: "#ffffff",
      fontFamily: "'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, sans-serif",
      padding: "20px",
      textAlign: "center"
    }}>
      <div style={{
        width: "48px",
        height: "48px",
        border: "3.5px solid rgba(226, 176, 74, 0.25)",
        borderTopColor: "#f5b82e",
        borderRadius: "50%",
        animation: "spin 0.75s linear infinite",
        marginBottom: "20px"
      }} />
      <style>{`@keyframes spin { 0% { transform: rotate(0deg); } 100% { transform: rotate(360deg); } }`}</style>
      <h2 style={{ fontSize: "19px", fontWeight: "900", color: "#fde68a", marginBottom: "8px", letterSpacing: "0.2px" }}>
        Conectando con Google...
      </h2>
      <p style={{ fontSize: "13.5px", color: "#cbd5e1", maxWidth: "320px", lineHeight: "1.4" }}>
        {status}
      </p>
    </div>
  );
}

export default function AuthCallbackPage() {
  return (
    <Suspense fallback={
      <div style={{ minHeight: "100vh", background: "#02281a" }} />
    }>
      <CallbackContent />
    </Suspense>
  );
}
