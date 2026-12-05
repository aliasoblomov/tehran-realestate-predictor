import { NextResponse } from "next/server";

export const runtime = "nodejs";

// Cache response on Vercel Edge CDN for 5 minutes (prevents any upstream rate-limiting)
const CACHE_HEADERS = {
  "Cache-Control": "public, s-maxage=300, stale-while-revalidate=600",
};

const TGJU_MIRRORS = [
  "https://call3.tgju.org/ajax.json",
  "https://call1.tgju.org/ajax.json",
  "https://call2.tgju.org/ajax.json",
];

function parseNumericPrice(raw: unknown): number | null {
  if (typeof raw === "number" && Number.isFinite(raw)) return raw;
  if (typeof raw === "string") {
    const cleaned = raw.replace(/,/g, "").trim();
    const num = Number(cleaned);
    if (Number.isFinite(num)) return num;
  }
  return null;
}

async function fetchFromTgju(): Promise<{ rate: number; source: string; updated_at: string | null } | null> {
  for (const url of TGJU_MIRRORS) {
    try {
      const res = await fetch(url, {
        signal: AbortSignal.timeout(5000),
        headers: { "User-Agent": "AjorAI/2.0" },
        next: { revalidate: 300 },
      });
      if (!res.ok) continue;

      const data = await res.json();
      const dollarObj = data?.current?.price_dollar_rl;
      const rialPrice = parseNumericPrice(dollarObj?.p);

      // price_dollar_rl is in Rials; convert to Toman (÷ 10) and sanity-check (> 10,000 Toman)
      if (rialPrice && rialPrice > 100_000) {
        return {
          rate: Math.round(rialPrice / 10),
          source: "tgju",
          updated_at: typeof dollarObj?.ts === "string" ? dollarObj.ts : null,
        };
      }
    } catch {
      // Try next TGJU mirror
    }
  }
  return null;
}

async function fetchFromNobitex(): Promise<{ rate: number; source: string; updated_at: string | null } | null> {
  try {
    const res = await fetch(
      "https://apiv2.nobitex.ir/market/stats?srcCurrency=usdt&dstCurrency=rls",
      {
        signal: AbortSignal.timeout(5000),
        headers: { "User-Agent": "AjorAI/2.0" },
        next: { revalidate: 300 },
      }
    );
    if (!res.ok) return null;

    const data = await res.json();
    const stats = data?.stats?.["usdt-rls"];
    const rialPrice = parseNumericPrice(stats?.latest ?? stats?.mark ?? stats?.bestSell);

    if (rialPrice && rialPrice > 100_000) {
      return {
        rate: Math.round(rialPrice / 10),
        source: "nobitex",
        updated_at: new Date().toISOString(),
      };
    }
  } catch {
    // Fall through to next fallback
  }
  return null;
}

async function fetchFromWallex(): Promise<{ rate: number; source: string; updated_at: string | null } | null> {
  try {
    const res = await fetch("https://api.wallex.ir/v1/markets", {
      signal: AbortSignal.timeout(5000),
      headers: { "User-Agent": "AjorAI/2.0" },
      next: { revalidate: 300 },
    });
    if (!res.ok) return null;

    const data = await res.json();
    const stats = data?.result?.symbols?.USDTTMN?.stats;
    const tomanPrice = parseNumericPrice(stats?.lastPrice ?? stats?.askPrice);

    if (tomanPrice && tomanPrice > 10_000) {
      return {
        rate: Math.round(tomanPrice),
        source: "wallex",
        updated_at: new Date().toISOString(),
      };
    }
  } catch {
    // All fallbacks exhausted
  }
  return null;
}

export async function GET() {
  // Priority 1: Free-market USD (TGJU — real cash USD rate, no Tether chart halts)
  // Priority 2 & 3: Tether fallbacks (Nobitex, then Wallex) if TGJU is unreachable
  const result =
    (await fetchFromTgju()) ||
    (await fetchFromNobitex()) ||
    (await fetchFromWallex());

  if (!result) {
    return NextResponse.json(
      { error: "Unable to fetch live USD rate from upstream sources" },
      { status: 502 }
    );
  }

  return NextResponse.json(result, { headers: CACHE_HEADERS });
}
