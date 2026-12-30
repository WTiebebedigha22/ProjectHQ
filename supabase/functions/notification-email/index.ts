import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-projecthq-worker-secret",
  "Content-Type": "application/json",
};

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return new Response(JSON.stringify({ error: "Method not allowed" }), { status: 405, headers: cors });

  const secret = Deno.env.get("PROJECTHQ_WORKER_SECRET");
  const supplied = req.headers.get("x-projecthq-worker-secret");
  if (!secret || supplied !== secret) return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401, headers: cors });

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const resendKey = Deno.env.get("RESEND_API_KEY");
  const from = Deno.env.get("PROJECTHQ_FROM_EMAIL");
  if (!supabaseUrl || !serviceKey || !resendKey || !from) {
    return new Response(JSON.stringify({ error: "Email service is not fully configured." }), { status: 503, headers: cors });
  }

  const supabase = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: pending, error } = await supabase
    .from("notification_email_queue")
    .select("id,recipient_email,subject,body,attempts")
    .eq("status", "pending")
    .lt("attempts", 5)
    .order("created_at", { ascending: true })
    .limit(25);
  if (error) return new Response(JSON.stringify({ error: error.message }), { status: 500, headers: cors });

  let sent = 0;
  let failed = 0;
  for (const item of pending ?? []) {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${resendKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from,
        to: [item.recipient_email],
        subject: item.subject,
        text: item.body + "\n\nYou received this email because you have a registered ProjectHQ account.",
      }),
    });
    const payload = await response.json().catch(() => ({}));
    if (response.ok) {
      await supabase.from("notification_email_queue").update({ status: "sent", sent_at: new Date().toISOString(), attempts: item.attempts + 1, last_error: null }).eq("id", item.id);
      sent++;
    } else {
      await supabase.from("notification_email_queue").update({ status: "failed", attempts: item.attempts + 1, last_error: String(payload?.message ?? response.statusText).slice(0, 1000) }).eq("id", item.id);
      failed++;
    }
  }
  return new Response(JSON.stringify({ processed: (pending ?? []).length, sent, failed }), { status: 200, headers: cors });
});
