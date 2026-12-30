"use client";

import { useEffect, useState } from "react";
import { createClient } from "@supabase/supabase-js";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

export default function AuthCallbackPage() {
  const [message, setMessage] = useState("Verifying your email address…");
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;

    async function completeVerification() {
      try {
        if (!supabaseUrl || !supabaseKey) {
          throw new Error("ProjectHQ authentication is not configured.");
        }

        const client = createClient(supabaseUrl, supabaseKey);
        const params = new URLSearchParams(window.location.search);
        const next = params.get("next") || "/dashboard";
        const destination = next.startsWith("/") && !next.startsWith("//") ? next : "/dashboard";
        const authError = params.get("error_description") || params.get("error");

        if (authError) {
          throw new Error(authError.replaceAll("+", " "));
        }

        const code = params.get("code");
        const tokenHash = params.get("token_hash");
        const type = params.get("type");

        if (code) {
          const { error } = await client.auth.exchangeCodeForSession(code);
          if (error) throw error;
        } else if (tokenHash && type) {
          const { error } = await client.auth.verifyOtp({
            token_hash: tokenHash,
            type: type as "signup" | "email",
          });
          if (error) throw error;
        }

        const { data, error } = await client.auth.getSession();
        if (error) throw error;
        if (!data.session) {
          throw new Error("The confirmation link could not establish a session. It may have expired or already been used. Request a new confirmation email and open its latest link.");
        }

        if (active) {
          setMessage("Email confirmed. Opening your ProjectHQ workspace…");
          window.location.replace(destination);
        }
      } catch (error) {
        if (!active) return;
        setFailed(true);
        setMessage(error instanceof Error ? error.message : "We could not verify this email address. Please request a new confirmation email.");
      }
    }

    void completeVerification();
    return () => {
      active = false;
    };
  }, []);

  return (
    <main style={{ minHeight: "100vh", display: "grid", placeItems: "center", padding: 24 }}>
      <section style={{ width: "min(100%, 520px)", padding: 32, border: "1px solid #e5e7eb", borderRadius: 20, background: "#fff", color: "#172033", boxShadow: "0 16px 48px rgba(20,30,60,.08)" }}>
        <div style={{ fontWeight: 800, fontSize: 22, letterSpacing: "-.04em" }}>Project<span style={{ color: "#3459d6" }}>HQ</span></div>
        <h1 style={{ fontSize: 25, margin: "24px 0 10px" }}>{failed ? "Email verification failed" : "Confirming your email"}</h1>
        <p role="status" style={{ color: failed ? "#b42318" : "#536078", lineHeight: 1.6 }}>{message}</p>
        {failed && <a href="/" style={{ display: "inline-block", marginTop: 18, color: "#3459d6", fontWeight: 700 }}>Return to ProjectHQ and resend confirmation</a>}
      </section>
    </main>
  );
}
