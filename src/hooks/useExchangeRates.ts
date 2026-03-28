"use client";

import { useEffect, useCallback } from "react";
import { useAppStore } from "@/stores/appStore";
import { fetchExchangeRates } from "@/lib/exchangeRate";

export function useExchangeRates() {
  const exchangeRates = useAppStore((s) => s.exchangeRates);
  const setExchangeRates = useAppStore((s) => s.setExchangeRates);

  const refresh = useCallback(async () => {
    try {
      const rates = await fetchExchangeRates("USD");
      setExchangeRates(rates);
      return rates;
    } catch (err) {
      console.error("환율 갱신 실패:", err);
      return null;
    }
  }, [setExchangeRates]);

  useEffect(() => {
    if (!exchangeRates) {
      refresh();
    }
  }, [exchangeRates, refresh]);

  return { exchangeRates, refresh };
}
