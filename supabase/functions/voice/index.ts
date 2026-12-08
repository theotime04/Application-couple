// Fonction Edge « voice » : transforme une étape d'histoire guidée en voix réaliste (ElevenLabs),
// et garde le fichier audio pour ne le produire qu'une seule fois.
// POST { token, text } -> { url } ou { error } ; l'appli se rabat alors sur la voix du téléphone.
// Secret à définir : ELEVENLABS_API_KEY. La voix se choisit dans la table app_secrets (ligne « voice_id »).
import { createClient } from "npm:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

const base = Deno.env.get("SUPABASE_URL")!;
const db = createClient(base, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
const DEFAULT_VOICE = "EXAVITQu4vr4xnSDxMaL";
const MODEL = "eleven_multilingual_v2";

async function sha256(text: string) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const key = Deno.env.get("ELEVENLABS_API_KEY");
    if (!key) return json({ error: "no_key" });
    const { token, text } = await req.json();
    if (typeof text !== "string" || !text.trim() || text.length > 700) return json({ error: "text" });

    const { data: row } = await db.from("app_secrets").select("value").eq("name", "voice_id").maybeSingle();
    const voice = (row?.value || DEFAULT_VOICE).replace(/[^A-Za-z0-9]/g, "");
    const path = (await sha256(`${voice}|${MODEL}|${text}`)) + ".mp3";
    const url = `${base}/storage/v1/object/public/voices/${path}`;

    // Déjà produit ? On renvoie le fichier existant.
    const head = await fetch(url, { method: "HEAD" });
    if (head.ok) return json({ url });

    // Sinon : session valide et quota mensuel du couple, puis production.
    const gate = await db.rpc("voice_gate", { p_token: token, p_chars: text.length });
    if (gate.error || !gate.data) return json({ error: "quota" });

    const r = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${voice}?output_format=mp3_44100_128`, {
      method: "POST",
      headers: { "xi-api-key": key, "Content-Type": "application/json" },
      body: JSON.stringify({ text, model_id: MODEL, voice_settings: { stability: 0.45, similarity_boost: 0.8, style: 0.3, speed: 0.9 } }),
    });
    if (!r.ok) return json({ error: "tts", status: r.status, detail: (await r.text()).slice(0, 300) });

    const audio = new Uint8Array(await r.arrayBuffer());
    const up = await db.storage.from("voices").upload(path, audio, { contentType: "audio/mpeg", upsert: true });
    if (up.error) return json({ error: "storage", detail: up.error.message });
    return json({ url });
  } catch (e) {
    return json({ error: "server", detail: String(e?.message ?? e) }, 500);
  }
});
