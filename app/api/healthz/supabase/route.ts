import { NextResponse } from "next/server";
import { SUPABASE_FALLBACK_CONFIG } from "../../../../config/constants";

const HEALTH_CHECK_TIMEOUT_MS = 5_000;

type SupabaseHealthState = "ONLINE" | "ALERTA" | "OFFLINE";

function createHealthResponse(
  status: SupabaseHealthState,
  latencyMs: number,
  detail: string,
  endpoint: string
) {
  return NextResponse.json(
    { status, latencyMs, detail, endpoint },
    { headers: { "Cache-Control": "no-store" } }
  );
}

export async function GET() {
  const projectUrl =
    process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() ||
    SUPABASE_FALLBACK_CONFIG.URL;
  const apiKey =
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() ||
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim() ||
    SUPABASE_FALLBACK_CONFIG.PUBLISHABLE_KEY;

  let endpoint: URL;
  try {
    endpoint = new URL("rest/v1/users", `${projectUrl.replace(/\/+$/, "")}/`);
    endpoint.searchParams.set("select", "id");
    endpoint.searchParams.set("limit", "1");
  } catch {
    return createHealthResponse(
      "ALERTA",
      0,
      "A URL configurada para o Supabase é inválida.",
      "Supabase REST / PostgREST"
    );
  }

  const startedAt = performance.now();
  try {
    const response = await fetch(endpoint, {
      method: "GET",
      headers: {
        apikey: apiKey,
        Authorization: `Bearer ${apiKey}`,
        Accept: "application/json",
      },
      cache: "no-store",
      signal: AbortSignal.timeout(HEALTH_CHECK_TIMEOUT_MS),
    });
    const latencyMs = Math.round(performance.now() - startedAt);

    if (response.ok) {
      return createHealthResponse(
        "ONLINE",
        latencyMs,
        "PostgreSQL + tabela users acessíveis via PostgREST.",
        `${endpoint.origin}/rest/v1`
      );
    }

    return createHealthResponse(
      response.status >= 500 ? "OFFLINE" : "ALERTA",
      latencyMs,
      `Supabase respondeu com HTTP ${response.status}.`,
      `${endpoint.origin}/rest/v1`
    );
  } catch (error) {
    const timedOut =
      error instanceof Error &&
      (error.name === "TimeoutError" || error.name === "AbortError");

    return createHealthResponse(
      "OFFLINE",
      Math.round(performance.now() - startedAt),
      timedOut
        ? "Tempo limite excedido ao conectar ao Supabase."
        : "Falha de rede ao conectar ao Supabase.",
      `${endpoint.origin}/rest/v1`
    );
  }
}
