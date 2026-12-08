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

  useEffect(() => {
    setMounted(true);
    setNowMs(Date.now());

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

  const state = getOfferState(nowMs, OFFER);
  return {
    mounted,
    offer: OFFER,
    ...state,
  };
}
