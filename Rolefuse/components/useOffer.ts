"use client";

import { useEffect, useState } from "react";
import {
  OFFER,
  OfferState,
  fetchServerTimeOffset,
  getOfferState,
} from "@/lib/offer";

export interface UseOfferResult extends OfferState {
  mounted: boolean;
  offer: typeof OFFER;
}

export function useOffer(): UseOfferResult {
  const [mounted, setMounted] = useState(false);
  const [offsetMs, setOffsetMs] = useState(0);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [localPreviewStatus, setLocalPreviewStatus] = useState<"active" | "upcoming" | null>(null);

  useEffect(() => {
    setMounted(true);
    setNowMs(Date.now());

    // Localhost-only preview: show active offer locally so you can inspect changes anytime
    // (Production domains like rolefuse.in strictly follow Dec 25 – Jan 1 dates)
    if (typeof window !== "undefined") {
      const host = window.location.hostname;
      if (host === "localhost" || host === "127.0.0.1") {
        const param = new URLSearchParams(window.location.search).get("previewOffer");
        if (param === "off") {
          sessionStorage.setItem("rolefuse_preview_offer", "off");
          setLocalPreviewStatus(null);
        } else if (param === "upcoming") {
          sessionStorage.setItem("rolefuse_preview_offer", "upcoming");
          setLocalPreviewStatus("upcoming");
        } else if (param === "active") {
          sessionStorage.setItem("rolefuse_preview_offer", "active");
          setLocalPreviewStatus("active");
        } else {
          const saved = sessionStorage.getItem("rolefuse_preview_offer");
          if (saved === "active") {
            setLocalPreviewStatus("active");
          } else if (saved === "upcoming") {
            setLocalPreviewStatus("upcoming");
          } else {
            setLocalPreviewStatus(null);
          }
        }
      }
    }

    let active = true;
    fetchServerTimeOffset().then((offset) => {
      if (active && offset !== 0) {
        setOffsetMs(offset);
        setNowMs(Date.now() + offset);
      }
    });

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!mounted) return;
    const interval = setInterval(() => {
      setNowMs(Date.now() + offsetMs);
    }, 1000);
    return () => clearInterval(interval);
  }, [mounted, offsetMs]);

  const rawState = getOfferState(nowMs, OFFER);
  const state: OfferState = localPreviewStatus
    ? {
        ...rawState,
        status: localPreviewStatus,
        msLeft:
          localPreviewStatus === "active"
            ? Math.max(0, rawState.endMs - nowMs)
            : Math.max(0, rawState.startMs - nowMs),
      }
    : rawState;
  return {
    mounted,
    offer: OFFER,
    ...state,
  };
}
