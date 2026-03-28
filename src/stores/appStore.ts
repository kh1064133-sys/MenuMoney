import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { AppSettings, ExchangeRate, CaptureResult, HistoryItem } from "@/types";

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

  // 촬영 히스토리 (이미지 제외, 텍스트만 저장)
  history: HistoryItem[];
  addToHistory: (result: CaptureResult) => void;
  clearHistory: () => void;
}

// CaptureResult → HistoryItem 변환 (이미지 데이터 제거)
function toHistoryItem(result: CaptureResult): HistoryItem {
  return {
    detectedPrices: result.detectedPrices.map(({ id, originalText, amount, currency, convertedAmount, targetCurrency, confidence }) => ({
      id, originalText, amount, currency, convertedAmount, targetCurrency, confidence,
      // bbox 제외 — 히스토리에서는 AR 오버레이를 사용하지 않음
    })),
    ocrFullText: result.ocrFullText,
    timestamp: result.timestamp,
  };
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
        set((state) => {
          const newItem = toHistoryItem(result);
          const newHistory = [newItem, ...state.history].slice(0, 20); // 최대 20개

          // 저장 실패 대비: 용량 초과 시 오래된 기록 삭제 후 재시도
          try {
            const testData = JSON.stringify({ settings: state.settings, history: newHistory });
            // 저장 가능 여부 사전 체크 (약 5MB 제한)
            if (testData.length > 4 * 1024 * 1024) {
              // 4MB 초과 시 절반만 유지
              return { history: newHistory.slice(0, 10) };
            }
          } catch {
            // JSON 직렬화 실패 시 최소한만 유지
            return { history: newHistory.slice(0, 5) };
          }

          return { history: newHistory };
        }),
      clearHistory: () => set({ history: [] }),
    }),
    {
      name: "menumoney-store",
      partialize: (state) => ({
        settings: state.settings,
        history: state.history,
      }),
      // localStorage 저장 실패 시 오래된 히스토리 자동 정리
      onRehydrateStorage: () => (state, error) => {
        if (error) {
          console.error("스토어 복원 실패, 히스토리 초기화:", error);
          try {
            localStorage.removeItem("menumoney-store");
          } catch {
            // 무시
          }
        }
      },
    }
  )
);
