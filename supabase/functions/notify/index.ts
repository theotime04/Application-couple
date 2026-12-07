// Fonction Edge « notify » : envoie les notifications Web Push au partenaire.
// GET  -> clé publique à utiliser pour s'abonner
// POST -> { token, kind: "message" | "match", key } ; les règles (qui, quand, à quelle fréquence)
//         sont décidées par la fonction SQL push_targets.
import webpush from "npm:web-push@3.6.7";
import { createClient } from "npm:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

// Les clés VAPID sont créées au premier appel et gardées dans une table fermée.
async function vapid() {
  const read = async () => {
    const { data, error } = await db.from("app_secrets").select("name,value").in("name", ["vapid_public", "vapid_private"]);
    if (error) throw error;
    const m = Object.fromEntries((data ?? []).map((r) => [r.name, r.value]));
    return m.vapid_public && m.vapid_private ? { pub: m.vapid_public as string, priv: m.vapid_private as string } : null;
  };
  let k = await read();
  if (!k) {
    const g = webpush.generateVAPIDKeys();
    await db.from("app_secrets").upsert(
      [{ name: "vapid_public", value: g.publicKey }, { name: "vapid_private", value: g.privateKey }],
      { onConflict: "name", ignoreDuplicates: true },
    );
    k = await read();
  }
  if (!k) throw new Error("Clés de notification indisponibles");
  return k;
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const k = await vapid();
    if (req.method === "GET") return json({ publicKey: k.pub });

    const { token, kind, key } = await req.json();
    const { data, error } = await db.rpc("push_targets", { p_token: token, p_kind: kind, p_key: key });
    if (error) throw error;
    if (!data || !data.subs?.length) return json({ sent: 0 });

    webpush.setVapidDetails("https://theotime04.github.io/Application-couple/", k.pub, k.priv);
    const payload = JSON.stringify({ title: data.title, body: data.body, tag: data.tag });
    let sent = 0;
    for (const s of data.subs) {
      try {
        await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, { TTL: 3600 });
        sent++;
      } catch (e) {
        // Abonnement expiré ou révoqué : on l'oublie.
        if (e?.statusCode === 404 || e?.statusCode === 410) await db.from("push_subs").delete().eq("endpoint", s.endpoint);
      }
    }
    return json({ sent });
  } catch (e) {
    return json({ error: String(e?.message ?? e) }, 500);
  }
});
