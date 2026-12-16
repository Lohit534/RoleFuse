export interface OfferConfig {
  id: string;
  title: string;
  discountPercent: number;
  start: string;
  end: string;
}

export const OFFER: OfferConfig = {
  id: "christmas-newyear-2026",
  title: "Christmas & New Year Offer",
  discountPercent: 0,
  start: "2026-12-25T00:00:00+05:30",
  end: "2027-01-01T23:59:59+05:30",
};

export type OfferStatus = "upcoming" | "active" | "ended";

export interface OfferState {
  status: OfferStatus;
  msLeft: number;
  startMs: number;
  endMs: number;
}

/**
 * Pure helper returning whether the offer is upcoming, active, or ended,
 * along with milliseconds remaining until the end (or until start if upcoming).
 */
export function getOfferState(nowMs: number, offer: OfferConfig = OFFER): OfferState {
  const startMs = Date.parse(offer.start);
  const endMs = Date.parse(offer.end);

  if (Number.isNaN(startMs) || Number.isNaN(endMs) || nowMs >= endMs) {
    return { status: "ended", msLeft: 0, startMs, endMs };
  }

  if (nowMs < startMs) {
    return { status: "upcoming", msLeft: Math.max(0, startMs - nowMs), startMs, endMs };
  }

  return { status: "active", msLeft: Math.max(0, endMs - nowMs), startMs, endMs };
}

export function formatCountdownParts(msLeft: number): {
  days: string;
  hours: string;
  minutes: string;
  seconds: string;
} {
  const totalSeconds = Math.max(0, Math.floor(msLeft / 1000));
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  return {
    days: String(days).padStart(2, "0"),
    hours: String(hours).padStart(2, "0"),
    minutes: String(minutes).padStart(2, "0"),
    seconds: String(seconds).padStart(2, "0"),
  };
}

export function formatCompactCountdown(msLeft: number): string {
  const { days, hours, minutes } = formatCountdownParts(msLeft);
  return `${days}d ${hours}h ${minutes}m`;
}

export function applyOfferDiscount(
  price: number,
  status: OfferStatus,
  discountPercent: number = OFFER.discountPercent
): number {
  if (status !== "active" || price <= 0) return price;
  return Math.max(0, Math.round(price * (1 - discountPercent / 100)));
}

/**
 * Clock-skew protection: reads the server Date header from a lightweight
 * request to our own origin and returns (serverTimeMs - Date.now()).
 */
export async function fetchServerTimeOffset(): Promise<number> {
  if (typeof window === "undefined") return 0;
  try {
    const res = await fetch(window.location.origin + "/api/stats", {
      method: "HEAD",
      cache: "no-store",
    }).catch(() =>
      fetch(window.location.origin + "/", { method: "HEAD", cache: "no-store" })
    );
    const dateHeader = res?.headers?.get("date");
    if (!dateHeader) return 0;
    const serverMs = Date.parse(dateHeader);
    if (Number.isNaN(serverMs)) return 0;
    return serverMs - Date.now();
  } catch {
    return 0;
  }
}
