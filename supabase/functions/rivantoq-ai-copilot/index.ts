import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json",
};

function json(status: number, body: Record<string, unknown>) {
  return new Response(JSON.stringify(body), { status, headers: corsHeaders });
}

const taskInstructions: Record<string, string> = {
  promo: "Write promotional copy and a social caption. Never invent discounts, dates, terms, availability, prices, guarantees, or customer testimonials. Use only facts supplied by the user. Mark missing facts with clear placeholders.",
  menu: "Write a concise menu description from supplied facts only. Do not invent ingredients, cooking methods, origin claims, allergen status, dietary suitability, or health benefits. If important details are missing, ask for them instead of guessing.",
  review: "Draft a calm, respectful, professional response to a guest review. Do not admit legal liability, promise refunds, expose private information, or argue with the guest. Do not repeat identifying data.",
  operations: "Give practical, prioritised operating suggestions. Separate facts from assumptions. Do not invent metrics, guarantee revenue, or present estimates as certainty."
};

Deno.serve(async (request: Request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (request.method !== "POST") return json(405, { error: "Method not allowed." });

  const authorization = request.headers.get("Authorization");
  if (!authorization?.startsWith("Bearer ")) return json(401, { error: "Sign-in is required." });

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const supabaseKey = Deno.env.get("SUPABASE_ANON_KEY") ?? Deno.env.get("SUPABASE_PUBLISHABLE_KEY");
  if (!supabaseUrl || !supabaseKey) return json(503, { error: "The server authentication environment is not configured." });

  const supabase = createClient(supabaseUrl, supabaseKey, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: authorization } },
  });

  const { data: userResult, error: userError } = await supabase.auth.getUser();
  if (userError || !userResult.user) return json(401, { error: "Your session is invalid or expired. Sign in again." });

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return json(400, { error: "A valid JSON request is required." });
  }

  const cafeId = typeof body.cafe_id === "string" ? body.cafe_id : "";
  const branchId = typeof body.branch_id === "string" && body.branch_id ? body.branch_id : null;
  const task = typeof body.task === "string" ? body.task : "";
  const cafeName = typeof body.cafe_name === "string" ? body.cafe_name.slice(0, 100) : "the café";
  const context = typeof body.context === "string" ? body.context.trim() : "";

  if (!cafeId || !(task in taskInstructions) || context.length < 8 || context.length > 3000) {
    return json(400, { error: "Choose a valid task and provide 8–3,000 characters of context." });
  }

  const { data: membership, error: membershipError } = await supabase
    .from("cafe_memberships")
    .select("role")
    .eq("cafe_id", cafeId)
    .eq("user_id", userResult.user.id)
    .eq("active", true)
    .maybeSingle();

  if (membershipError || !membership || !["owner", "manager"].includes(membership.role)) {
    return json(403, { error: "Only an active café owner or manager can use this assistant." });
  }

  if (branchId) {
    const { data: branch, error: branchError } = await supabase
      .from("branches")
      .select("id")
      .eq("id", branchId)
      .eq("cafe_id", cafeId)
      .eq("active", true)
      .maybeSingle();
    if (branchError || !branch) return json(400, { error: "The selected branch does not belong to this café." });
  }

  const apiKey = Deno.env.get("OPENAI_API_KEY");
  if (!apiKey) {
    return json(503, {
      error: "AI is deployed but not connected yet. The café business owner must add OPENAI_API_KEY in Supabase Edge Function secrets before using it."
    });
  }

  const model = Deno.env.get("RIVANTOQ_AI_MODEL") || "gpt-4o-mini";
  const system = [
    "You are Rivantoq's business writing and operations assistant for a restaurant or café.",
    "The café name is: " + cafeName + ".",
    taskInstructions[task],
    "Be clear, useful, concise and honest. Do not claim to have performed any action in the restaurant system.",
    "Never request passwords, payment credentials, card data, API keys, or customer personal information.",
    "Return plain text only. Keep the answer under 450 words."
  ].join(" ");

  let providerResponse: Response;
  try {
    providerResponse = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        "Authorization": "Bearer " + apiKey,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model,
        temperature: 0.5,
        max_tokens: 700,
        messages: [
          { role: "system", content: system },
          { role: "user", content: context },
        ],
      }),
    });
  } catch {
    return json(502, { error: "The AI provider could not be reached. Try again later." });
  }

  if (!providerResponse.ok) {
    return json(502, { error: "The AI provider rejected the request. Check the server-side key and model configuration." });
  }

  const result = await providerResponse.json();
  const text = result?.choices?.[0]?.message?.content;
  if (typeof text !== "string" || !text.trim()) return json(502, { error: "The AI provider returned no draft. Please try again." });

  return json(200, { text: text.trim(), model });
});
