"use client";

import { useRef, useState, useEffect } from "react";
import type { DetectedPrice, OcrResult } from "@/types";
import { formatPrice, getCurrency } from "@/lib/currencies";

interface AROverlayProps {
  imageDataUrl: string;
  detectedPrices: DetectedPrice[];
  ocrResult: OcrResult | null;
  homeCurrency: string;
  onRetake: () => void;
}

export default function AROverlay({
  imageDataUrl,
  detectedPrices,
  ocrResult,
  homeCurrency,
  onRetake,
}: AROverlayProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [displaySize, setDisplaySize] = useState({ width: 0, height: 0 });
  const [showOriginal, setShowOriginal] = useState(false);
  const [selectedPrice, setSelectedPrice] = useState<DetectedPrice | null>(null);

  const homeCurrencyInfo = getCurrency(homeCurrency);

  // 이미지가 화면에 렌더링된 실제 크기 추적
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const img = entry.target.querySelector("img");
        if (img) {
          setDisplaySize({
            width: img.clientWidth,
            height: img.clientHeight,
          });
        }
      }
    });

    observer.observe(container);
    return () => observer.disconnect();
  }, []);

  const handleImageLoad = (e: React.SyntheticEvent<HTMLImageElement>) => {
    setDisplaySize({
      width: e.currentTarget.clientWidth,
      height: e.currentTarget.clientHeight,
    });
  };

  // 원본 이미지 좌표 → 화면 좌표 변환
  const scalePosition = (bbox: NonNullable<DetectedPrice["bbox"]>) => {
    if (!ocrResult || displaySize.width === 0) return null;

    const scaleX = displaySize.width / ocrResult.imageWidth;
    const scaleY = displaySize.height / ocrResult.imageHeight;

    return {
      left: bbox.x * scaleX,
      top: bbox.y * scaleY,
      width: bbox.width * scaleX,
      height: bbox.height * scaleY,
    };
  };

  return (
    <div className="space-y-3">
      {/* AR 이미지 뷰 */}
      <div
        ref={containerRef}
        className="relative w-full rounded-xl overflow-hidden border-2 border-blue-200 shadow-lg"
      >
        {/* 원본 이미지 */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={imageDataUrl}
          alt="촬영된 이미지"
          className="w-full h-auto block"
          onLoad={handleImageLoad}
        />

        {/* AR 오버레이: 변환된 가격 배지들 */}
        {!showOriginal && detectedPrices.map((price) => {
          if (!price.bbox) return null;
          const pos = scalePosition(price.bbox);
          if (!pos) return null;

          return (
            <div
              key={price.id}
              className="absolute pointer-events-auto cursor-pointer"
              style={{
                left: `${pos.left}px`,
                top: `${pos.top}px`,
                minWidth: `${pos.width}px`,
              }}
              onClick={() => setSelectedPrice(
                selectedPrice?.id === price.id ? null : price
              )}
            >
              {/* 원본 가격 위치에 하이라이트 */}
              <div
                className="absolute inset-0 bg-yellow-400/20 border border-yellow-400/50 rounded"
                style={{
                  width: `${pos.width}px`,
                  height: `${pos.height}px`,
                }}
              />

              {/* 변환 금액 배지 */}
              <div
                className="relative -top-1 left-0 animate-fadeIn"
                style={{ transform: "translateY(-100%)" }}
              >
                <div className="bg-blue-600 text-white px-2 py-1 rounded-lg shadow-lg
                                text-xs font-bold whitespace-nowrap
                                border border-blue-400/50 backdrop-blur-sm">
                  <span className="mr-0.5">{homeCurrencyInfo?.flag}</span>
                  {formatPrice(price.convertedAmount, price.targetCurrency)}
                </div>
                {/* 화살표 (아래 방향) */}
                <div className="absolute left-3 -bottom-1 w-2 h-2 bg-blue-600 rotate-45
                                border-r border-b border-blue-400/50" />
              </div>

              {/* 선택 시 상세 정보 표시 */}
              {selectedPrice?.id === price.id && (
                <div
                  className="absolute left-0 z-10 animate-fadeIn"
                  style={{ top: `${pos.height + 4}px` }}
                >
                  <div className="bg-gray-900/90 text-white px-3 py-2 rounded-lg shadow-xl
                                  text-xs backdrop-blur-sm min-w-[160px]">
                    <div className="flex justify-between items-center mb-1">
                      <span className="text-gray-400">원본</span>
                      <span className="font-medium">
                        {getCurrency(price.currency)?.flag}{" "}
                        {formatPrice(price.amount, price.currency)}
                      </span>
                    </div>
                    <div className="flex justify-between items-center mb-1">
                      <span className="text-gray-400">변환</span>
                      <span className="font-bold text-blue-300">
                        {homeCurrencyInfo?.flag}{" "}
                        {formatPrice(price.convertedAmount, price.targetCurrency)}
                      </span>
                    </div>
                    <div className="flex justify-between items-center">
                      <span className="text-gray-400">정확도</span>
                      <span className={`font-medium ${
                        price.confidence >= 0.8 ? "text-green-300" :
                        price.confidence >= 0.6 ? "text-yellow-300" : "text-red-300"
                      }`}>
                        {Math.round(price.confidence * 100)}%
                      </span>
                    </div>
                  </div>
                </div>
              )}
            </div>
          );
        })}

        {/* 감지 결과 요약 배지 */}
        <div className="absolute top-3 left-3 bg-black/60 text-white px-3 py-1.5
                        rounded-full text-xs font-medium backdrop-blur-sm">
          💱 {detectedPrices.length}개 가격 감지
        </div>
      </div>

      {/* 컨트롤 버튼 */}
      <div className="flex gap-2">
        <button
          onClick={onRetake}
          className="flex-1 py-3 px-4 bg-gray-600 text-white rounded-xl font-medium text-sm
                     hover:bg-gray-700 active:bg-gray-800 transition-colors
                     flex items-center justify-center gap-2"
        >
          📷 다시 촬영
        </button>
        <button
          onClick={() => setShowOriginal(!showOriginal)}
          className={`flex-1 py-3 px-4 rounded-xl font-medium text-sm transition-colors
                     flex items-center justify-center gap-2
                     ${showOriginal
                       ? "bg-blue-600 text-white hover:bg-blue-700"
                       : "bg-white text-gray-700 border border-gray-200 hover:bg-gray-50"
                     }`}
        >
          {showOriginal ? "💱 변환 보기" : "📄 원본 보기"}
        </button>
      </div>

      {/* 하단 가격 리스트 (간략) */}
      {detectedPrices.length > 0 && (
        <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
          <div className="px-4 py-2 bg-gray-50 border-b border-gray-100">
            <span className="text-xs font-medium text-gray-500">감지된 가격 목록</span>
          </div>
          <div className="divide-y divide-gray-100">
            {detectedPrices.map((price) => (
              <div
                key={price.id}
                className="flex items-center justify-between px-4 py-2.5"
              >
                <span className="text-sm text-gray-600">
                  {getCurrency(price.currency)?.flag}{" "}
                  {formatPrice(price.amount, price.currency)}
                </span>
                <span className="text-sm font-bold text-blue-600">
                  → {homeCurrencyInfo?.flag}{" "}
                  {formatPrice(price.convertedAmount, price.targetCurrency)}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
