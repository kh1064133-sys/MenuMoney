"use client";

import { useState, useCallback } from "react";
import CameraView from "@/components/camera/CameraView";
import AROverlay from "@/components/camera/AROverlay";
import CurrencySelector from "@/components/currency/CurrencySelector";
import { useOcr } from "@/hooks/useOcr";
import { useExchangeRates } from "@/hooks/useExchangeRates";
import { useAppStore } from "@/stores/appStore";
import { extractPricesWithBbox } from "@/lib/priceExtractor";
import { extractMenuNames } from "@/lib/menuExtractor";
import { translateWithCache } from "@/services/translationService";
import { convertCurrency } from "@/lib/exchangeRate";
import { formatPrice, getCurrency } from "@/lib/currencies";
import type { DetectedPrice, CaptureResult, OcrResult } from "@/types";

type Tab = "camera" | "settings" | "history";

export default function HomePage() {
  const [activeTab, setActiveTab] = useState<Tab>("camera");
  const [capturedImage, setCapturedImage] = useState<string | null>(null);
  const [detectedPrices, setDetectedPrices] = useState<DetectedPrice[]>([]);
  const [ocrResult, setOcrResult] = useState<OcrResult | null>(null);
  const [showSettings, setShowSettings] = useState(false);
  const [isTranslating, setIsTranslating] = useState(false);

  const { recognize, isProcessing, progress, error: ocrError, ocrEngine } = useOcr();
  const { exchangeRates, refresh: refreshRates } = useExchangeRates();

  const settings = useAppStore((s) => s.settings);
  const setHomeCurrency = useAppStore((s) => s.setHomeCurrency);
  const setDetectCurrency = useAppStore((s) => s.setDetectCurrency);
  const addToHistory = useAppStore((s) => s.addToHistory);
  const history = useAppStore((s) => s.history);
  const clearHistory = useAppStore((s) => s.clearHistory);

  const handleCapture = useCallback(
    async (imageDataUrl: string) => {
      setCapturedImage(imageDataUrl);
      setDetectedPrices([]);
      setOcrResult(null);

      // OCR 실행 (선택된 현지 통화에 맞는 언어로 인식)
      const result = await recognize(imageDataUrl, settings.detectCurrency);
      if (!result) return;

      setOcrResult(result);

      // 환율 데이터를 store에서 직접 읽기 (closure 값이 아닌 최신값)
      let rates = useAppStore.getState().exchangeRates;
      if (!rates) {
        // store에도 없으면 API에서 직접 가져오기
        rates = await refreshRates();
      }

      // 라인별 가격 추출 + bbox 매칭
      const rawPrices = extractPricesWithBbox(result.lines, settings.detectCurrency);

      // 통화 변환
      const prices: DetectedPrice[] = rawPrices.map((p, i) => {
        let convertedAmount = 0;
        if (rates) {
          try {
            convertedAmount = convertCurrency(
              p.amount,
              p.currency,
              settings.homeCurrency,
              rates
            );
          } catch {
            convertedAmount = 0;
          }
        }
        return {
          ...p,
          id: `price-${Date.now()}-${i}`,
          convertedAmount,
          targetCurrency: settings.homeCurrency,
        };
      });

      // 메뉴 이름 추출 (가격 옆 텍스트)
      const pricesWithMenu = extractMenuNames(prices, result.lines);
      setDetectedPrices(pricesWithMenu);

      // 메뉴 이름 번역 (한국어가 아닌 경우에만)
      const menuNames = pricesWithMenu
        .map((p) => p.menuName)
        .filter((n): n is string => !!n && n.length > 0);

      if (menuNames.length > 0 && settings.homeCurrency === "KRW") {
        setIsTranslating(true);
        try {
          const translations = await translateWithCache(menuNames);
          const translationMap = new Map<string, string>();
          translations.forEach((t) => {
            if (t.success) translationMap.set(t.original, t.translated);
          });

          const translatedPrices = pricesWithMenu.map((p) => {
            if (p.menuName && translationMap.has(p.menuName)) {
              return { ...p, translatedName: translationMap.get(p.menuName)! };
            }
            return p;
          });
          setDetectedPrices(translatedPrices);

          // 히스토리에 번역 포함 저장
          const captureResult: CaptureResult = {
            imageDataUrl,
            detectedPrices: translatedPrices,
            ocrFullText: result.text,
            ocrResult: result,
            timestamp: Date.now(),
          };
          addToHistory(captureResult);
          setIsTranslating(false);
          return; // 번역 포함 저장 완료
        } catch (e) {
          console.error("[Translation] 번역 실패:", e);
          setIsTranslating(false);
        }
      }

      // 히스토리에 추가
      const captureResult: CaptureResult = {
        imageDataUrl,
        detectedPrices: prices,
        ocrFullText: result.text,
        ocrResult: result,
        timestamp: Date.now(),
      };
      addToHistory(captureResult);
    },
    [recognize, settings, refreshRates, addToHistory]
  );

  const handleRetake = () => {
    setCapturedImage(null);
    setDetectedPrices([]);
    setOcrResult(null);
  };

  const homeCurrencyInfo = getCurrency(settings.homeCurrency);
  const detectCurrencyInfo = getCurrency(settings.detectCurrency);

  return (
    <div className="max-w-md mx-auto min-h-screen flex flex-col bg-gray-50">
      {/* 헤더 */}
      <header className="bg-white border-b border-gray-200 px-4 py-3">
        <div className="flex items-center justify-between">
          <h1 className="text-xl font-bold text-gray-800">
            💱 MenuMoney
          </h1>
          <div className="flex items-center gap-2 text-sm text-gray-500">
            <span>{detectCurrencyInfo?.flag} {settings.detectCurrency}</span>
            <span>→</span>
            <span>{homeCurrencyInfo?.flag} {settings.homeCurrency}</span>
          </div>
        </div>
      </header>

      {/* 메인 콘텐츠 */}
      <main className="flex-1 overflow-y-auto p-4 space-y-4">
        {activeTab === "camera" && (
          <>
            {/* 통화 설정 토글 */}
            <button
              onClick={() => setShowSettings(!showSettings)}
              className="w-full flex items-center justify-between bg-white rounded-xl
                         border border-gray-200 px-4 py-3 text-sm"
            >
              <span className="text-gray-600">
                {detectCurrencyInfo?.flag} {detectCurrencyInfo?.name}
                {" → "}
                {homeCurrencyInfo?.flag} {homeCurrencyInfo?.name}
              </span>
              <svg
                xmlns="http://www.w3.org/2000/svg"
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                className={`text-gray-400 transition-transform ${showSettings ? "rotate-180" : ""}`}
              >
                <path d="m6 9 6 6 6-6" />
              </svg>
            </button>

            {showSettings && (
              <div className="bg-white rounded-xl border border-gray-200 p-4 space-y-4">
                <CurrencySelector
                  label="현지 통화 (촬영할 메뉴의 통화)"
                  value={settings.detectCurrency}
                  onChange={setDetectCurrency}
                />
                <CurrencySelector
                  label="내 통화 (변환할 통화)"
                  value={settings.homeCurrency}
                  onChange={setHomeCurrency}
                />
                {exchangeRates && (
                  <div className="flex items-center justify-between text-xs text-gray-400 pt-1">
                    <span>
                      환율: 1 {settings.detectCurrency} ={" "}
                      {exchangeRates.rates[settings.homeCurrency] &&
                      exchangeRates.rates[settings.detectCurrency]
                        ? formatPrice(
                            exchangeRates.rates[settings.homeCurrency] /
                              exchangeRates.rates[settings.detectCurrency],
                            settings.homeCurrency
                          )
                        : "N/A"}
                    </span>
                    <button
                      onClick={refreshRates}
                      className="text-blue-500 hover:text-blue-600"
                    >
                      환율 갱신
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* 카메라 / AR 오버레이 */}
            {capturedImage ? (
              <AROverlay
                imageDataUrl={capturedImage}
                detectedPrices={detectedPrices}
                ocrResult={ocrResult}
                homeCurrency={settings.homeCurrency}
                onRetake={handleRetake}
              />
            ) : (
              <CameraView onCapture={handleCapture} />
            )}

            {/* 처리 중 표시 */}
            {isProcessing && (
              <div className="bg-white rounded-xl border border-gray-200 p-4">
                <div className="flex items-center gap-3">
                  <div className="animate-spin h-5 w-5 border-2 border-blue-500 border-t-transparent rounded-full" />
                  <div className="flex-1">
                    <p className="text-sm font-medium text-gray-700">
                      가격 인식 중...
                    </p>
                    <div className="mt-1.5 h-2 bg-gray-100 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-blue-500 rounded-full transition-all duration-300"
                        style={{ width: `${progress}%` }}
                      />
                    </div>
                    <p className="text-xs text-gray-400 mt-1">{progress}%</p>
                  </div>
                </div>
              </div>
            )}

            {/* OCR 엔진 표시 */}
            {ocrEngine && !isProcessing && detectedPrices.length > 0 && (
              <div className="flex items-center gap-1.5 px-1 text-xs text-gray-400">
                <span>{ocrEngine === "vision" ? "🔍 Google Vision" : "📝 Tesseract"}</span>
                <span>· {detectedPrices.length}개 가격 감지</span>
                {isTranslating && (
                  <span className="text-blue-500 animate-pulse">· 번역 중...</span>
                )}
                {!isTranslating && detectedPrices.some(p => p.translatedName) && (
                  <span className="text-green-500">· 번역 완료</span>
                )}
              </div>
            )}

            {/* OCR 에러 */}
            {ocrError && (
              <div className="bg-red-50 border border-red-200 rounded-xl p-4 text-sm text-red-700">
                {ocrError}
              </div>
            )}
          </>
        )}

        {activeTab === "history" && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold text-gray-800">촬영 기록</h2>
              {history.length > 0 && (
                <button
                  onClick={clearHistory}
                  className="text-sm text-red-500 hover:text-red-600"
                >
                  전체 삭제
                </button>
              )}
            </div>
            {history.length === 0 ? (
              <div className="text-center py-12 text-gray-400">
                <p className="text-4xl mb-2">📋</p>
                <p>촬영 기록이 없습니다</p>
              </div>
            ) : (
              history.map((item, idx) => (
                <div
                  key={`${item.timestamp}-${idx}`}
                  className="bg-white rounded-xl border border-gray-200 p-4"
                >
                  <div className="flex items-center gap-3 mb-3">
                    <div className="w-16 h-16 bg-blue-50 rounded-lg flex items-center justify-center text-2xl">
                      💱
                    </div>
                    <div>
                      <p className="text-sm font-medium text-gray-700">
                        {item.detectedPrices.length}개 가격 감지
                      </p>
                      <p className="text-xs text-gray-400">
                        {new Date(item.timestamp).toLocaleString("ko-KR")}
                      </p>
                    </div>
                  </div>
                  {item.detectedPrices.slice(0, 3).map((price) => (
                    <div
                      key={price.id}
                      className="flex justify-between text-sm py-1 border-t border-gray-100"
                    >
                      <span className="text-gray-600">
                        {formatPrice(price.amount, price.currency)}
                      </span>
                      <span className="font-medium text-blue-600">
                        {formatPrice(price.convertedAmount, price.targetCurrency)}
                      </span>
                    </div>
                  ))}
                  {item.detectedPrices.length > 3 && (
                    <p className="text-xs text-gray-400 text-center mt-1">
                      +{item.detectedPrices.length - 3}개 더 보기
                    </p>
                  )}
                </div>
              ))
            )}
          </div>
        )}

        {activeTab === "settings" && (
          <div className="space-y-4">
            <h2 className="text-lg font-semibold text-gray-800">설정</h2>

            <div className="bg-white rounded-xl border border-gray-200 p-4 space-y-4">
              <CurrencySelector
                label="내 통화 (변환할 통화)"
                value={settings.homeCurrency}
                onChange={setHomeCurrency}
              />
              <CurrencySelector
                label="현지 통화 (감지할 기본 통화)"
                value={settings.detectCurrency}
                onChange={setDetectCurrency}
              />
            </div>

            <div className="bg-white rounded-xl border border-gray-200 p-4">
              <h3 className="text-sm font-medium text-gray-700 mb-2">환율 정보</h3>
              {exchangeRates ? (
                <div className="space-y-2 text-sm text-gray-600">
                  <p>기준: {exchangeRates.base}</p>
                  <p>업데이트: {exchangeRates.updatedAt}</p>
                  <button
                    onClick={refreshRates}
                    className="text-blue-500 hover:text-blue-600 text-sm"
                  >
                    환율 갱신
                  </button>
                </div>
              ) : (
                <p className="text-sm text-gray-400">환율 정보를 불러오는 중...</p>
              )}
            </div>

            <div className="bg-white rounded-xl border border-gray-200 p-4">
              <h3 className="text-sm font-medium text-gray-700 mb-2">앱 정보</h3>
              <div className="space-y-1 text-sm text-gray-500">
                <p>MenuMoney v0.1.0</p>
                <p>해외 메뉴판/가격표 통화 변환 앱</p>
                <p>OCR: Tesseract.js | 환율: Open Exchange Rate API</p>
              </div>
            </div>
          </div>
        )}
      </main>

      {/* 하단 탭 네비게이션 */}
      <nav className="bg-white border-t border-gray-200 px-2 pb-safe">
        <div className="flex">
          <TabButton
            active={activeTab === "camera"}
            onClick={() => setActiveTab("camera")}
            icon={
              <svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z" />
                <circle cx="12" cy="13" r="3" />
              </svg>
            }
            label="촬영"
          />
          <TabButton
            active={activeTab === "history"}
            onClick={() => setActiveTab("history")}
            icon={
              <svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="12" cy="12" r="10" />
                <polyline points="12 6 12 12 16 14" />
              </svg>
            }
            label="기록"
          />
          <TabButton
            active={activeTab === "settings"}
            onClick={() => setActiveTab("settings")}
            icon={
              <svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z" />
                <circle cx="12" cy="12" r="3" />
              </svg>
            }
            label="설정"
          />
        </div>
      </nav>
    </div>
  );
}

function TabButton({
  active,
  onClick,
  icon,
  label,
}: {
  active: boolean;
  onClick: () => void;
  icon: React.ReactNode;
  label: string;
}) {
  return (
    <button
      onClick={onClick}
      className={`flex-1 flex flex-col items-center gap-0.5 py-2.5 transition-colors ${
        active ? "text-blue-600" : "text-gray-400"
      }`}
    >
      {icon}
      <span className="text-xs font-medium">{label}</span>
    </button>
  );
}
