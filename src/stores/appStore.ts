import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { AppSettings, ExchangeRate, CaptureResult } from "@/types";

interface AppState {
  // 설정
  settings: AppSettings;
  setHomeCurrency: (code: string) => void;
  setDetectCurrency: (code: string) => void;
  setAutoDetect: (value: boolean) => void;

  // 환율
  exchangeRates: ExchangeRate | null;
  setExchangeRates: (rates: ExchangeRate) => void;

  // 최근 촬영 결과
  lastCapture: CaptureResult | null;
  setLastCapture: (result: CaptureResult | null) => void;

  // 촬영 히스토리
  history: CaptureResult[];
  addToHistory: (result: CaptureResult) => void;
  clearHistory: () => void;
}

export const useAppStore = create<AppState>()(
  persist(
    (set) => ({
      settings: {
        homeCurrency: "KRW",
        detectCurrency: "USD",
        autoDetect: true,
      },
      setHomeCurrency: (code) =>
        set((state) => ({
          settings: { ...state.settings, homeCurrency: code },
        })),
      setDetectCurrency: (code) =>
        set((state) => ({
          settings: { ...state.settings, detectCurrency: code },
        })),
      setAutoDetect: (value) =>
        set((state) => ({
          settings: { ...state.settings, autoDetect: value },
        })),

      exchangeRates: null,
      setExchangeRates: (rates) => set({ exchangeRates: rates }),

      lastCapture: null,
      setLastCapture: (result) => set({ lastCapture: result }),

      history: [],
      addToHistory: (result) =>
        set((state) => ({
          history: [result, ...state.history].slice(0, 50), // 최대 50개 보유
        })),
      clearHistory: () => set({ history: [] }),
    }),
    {
      name: "menumoney-store",
      partialize: (state) => ({
        settings: state.settings,
        history: state.history,
      }),
    }
  )
);
