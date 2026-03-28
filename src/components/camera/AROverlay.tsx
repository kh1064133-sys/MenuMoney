"use client";

import { useRef, useState, useEffect, useMemo, useCallback } from "react";
import { TransformWrapper, TransformComponent, useControls } from "react-zoom-pan-pinch";
import type { DetectedPrice, OcrResult } from "@/types";
import { formatPrice, getCurrency } from "@/lib/currencies";

interface AROverlayProps {
  imageDataUrl: string;
  detectedPrices: DetectedPrice[];
  ocrResult: OcrResult | null;
  homeCurrency: string;
  onRetake: () => void;
}

// 배지/팝업 예상 크기 상수
const BADGE_EST_W = 100;
const BADGE_EST_H = 26;
const POPUP_EST_W = 200;
const POPUP_EST_H = 130;
const GAP = 4;

interface AdjustedPos {
  // 원본 하이라이트 영역
  left: number; top: number; width: number; height: number;
  // 보정된 배지 위치
  bLeft: number; bTop: number; bAbove: boolean;
  // 보정된 팝업 위치
  pLeft: number; pTop: number; pAbove: boolean;
}

function ZoomIndicator({ scale }: { scale: number }) {
  const { resetTransform } = useControls();
  if (scale <= 1.05) return null;
  return (
    <button
      onClick={() => resetTransform()}
      className="absolute bottom-3 right-3 bg-black/60 text-white px-2.5 py-1
                 rounded-full text-xs font-medium backdrop-blur-sm z-30
                 active:bg-black/80 transition-colors"
    >
      {scale.toFixed(1)}x 🔍
    </button>
  );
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
  const [zoomScale, setZoomScale] = useState(1);
  const [isPanning, setIsPanning] = useState(false);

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

  const handleBadgeClick = useCallback((price: DetectedPrice) => {
    if (isPanning) return;
    setSelectedPrice((prev) => prev?.id === price.id ? null : price);
  }, [isPanning]);

  // 경계 보정 + 겹침 방지된 위치 계산
  const adjustedPositions = useMemo(() => {
    const map = new Map<string, AdjustedPos>();
    if (!ocrResult || displaySize.width === 0) return map;

    const cW = displaySize.width;
    const cH = displaySize.height;
    const scaleX = cW / ocrResult.imageWidth;
    const scaleY = cH / ocrResult.imageHeight;

    // 1단계: 기본 위치 + 경계 보정
    const items: { id: string; pos: AdjustedPos }[] = [];

    for (const price of detectedPrices) {
      if (!price.bbox) continue;
      const left = price.bbox.x * scaleX;
      const top = price.bbox.y * scaleY;
      const width = price.bbox.width * scaleX;
      const height = price.bbox.height * scaleY;

      // --- 배지 경계 보정 ---
      let bLeft = left;
      let bTop = top - BADGE_EST_H - GAP;
      let bAbove = true;
      // 오른쪽 넘침 → 왼쪽으로
      if (bLeft + BADGE_EST_W > cW) bLeft = cW - BADGE_EST_W - GAP;
      if (bLeft < GAP) bLeft = GAP;
      // 위쪽 넘침 → 아래에 표시
      if (bTop < GAP) { bTop = top + height + GAP; bAbove = false; }

      // --- 팝업 경계 보정 ---
      let pLeft = left;
      let pTop = top + height + GAP;
      let pAbove = false;
      if (pLeft + POPUP_EST_W > cW) pLeft = cW - POPUP_EST_W - GAP;
      if (pLeft < GAP) pLeft = GAP;
      // 아래 넘침 → 위에 표시
      if (pTop + POPUP_EST_H > cH) { pTop = top - POPUP_EST_H - GAP; pAbove = true; }
      if (pTop < GAP) pTop = GAP;

      items.push({ id: price.id, pos: { left, top, width, height, bLeft, bTop, bAbove, pLeft, pTop, pAbove } });
    }

    // 2단계: 배지 겹침 방지 — top 정렬 후 겹치면 밀어내기
    items.sort((a, b) => a.pos.bTop - b.pos.bTop);
    for (let i = 1; i < items.length; i++) {
      for (let j = 0; j < i; j++) {
        const prev = items[j].pos;
        const curr = items[i].pos;
        const hOverlap = curr.bLeft < prev.bLeft + BADGE_EST_W + GAP
                       && curr.bLeft + BADGE_EST_W + GAP > prev.bLeft;
        const vOverlap = curr.bTop < prev.bTop + BADGE_EST_H + GAP
                       && curr.bTop + BADGE_EST_H + GAP > prev.bTop;
        if (hOverlap && vOverlap) {
          curr.bTop = prev.bTop + BADGE_EST_H + GAP;
          if (curr.bTop + BADGE_EST_H > cH) curr.bTop = cH - BADGE_EST_H - GAP;
        }
      }
    }

    for (const item of items) map.set(item.id, item.pos);
    return map;
  }, [detectedPrices, ocrResult, displaySize]);

  return (
    <div className="space-y-3">
      {/* AR 이미지 뷰 (핀치 줌 + 드래그) */}
      <div className="relative rounded-xl overflow-hidden border-2 border-blue-200 shadow-lg">
        <TransformWrapper
          initialScale={1}
          minScale={0.5}
          maxScale={4}
          doubleClick={{ mode: "toggle", step: 2 }}
          panning={{ disabled: false, velocityDisabled: false }}
          onTransformed={(_ref, state) => setZoomScale(state.scale)}
          onPanning={() => { if (!isPanning) setIsPanning(true); }}
          onPanningStop={() => setTimeout(() => setIsPanning(false), 100)}
          limitToBounds={true}
          centerOnInit={true}
        >
          <TransformComponent
            wrapperStyle={{ width: "100%", maxHeight: "70vh", touchAction: "none" }}
            contentStyle={{ width: "100%" }}
          >
            <div ref={containerRef} className="relative w-full" onClick={() => { if (!isPanning) setSelectedPrice(null); }}>
              {/* 원본 이미지 */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={imageDataUrl}
                alt="촬영된 이미지"
                className="w-full h-auto block"
                onLoad={handleImageLoad}
                draggable={false}
              />

              {/* AR 오버레이: 변환된 가격 배지들 (이미지와 함께 확대/이동) */}
              {!showOriginal && detectedPrices.map((price) => {
                if (!price.bbox) return null;
                const adj = adjustedPositions.get(price.id);
                if (!adj) return null;

                const isSelected = selectedPrice?.id === price.id;

                return (
                  <div key={price.id}>
                    {/* 원본 가격 위치에 하이라이트 */}
                    <div
                      className="absolute bg-yellow-400/20 border border-yellow-400/50 rounded pointer-events-none"
                      style={{
                        left: `${adj.left}px`,
                        top: `${adj.top}px`,
                        width: `${adj.width}px`,
                        height: `${adj.height}px`,
                      }}
                    />

                    {/* 변환 금액 배지 (간결: 가격만 표시, 탭하면 상세) */}
                    <div
                      className="absolute pointer-events-auto cursor-pointer animate-fadeIn"
                      style={{
                        left: `${adj.bLeft}px`,
                        top: `${adj.bTop}px`,
                        zIndex: isSelected ? 15 : 5,
                      }}
                      onClick={(e) => { e.stopPropagation(); handleBadgeClick(price); }}
                    >
                      <div className={`text-white px-2 py-1 rounded-lg shadow-lg
                                      text-xs font-bold whitespace-nowrap
                                      border backdrop-blur-sm transition-colors
                                      ${isSelected
                                        ? "bg-blue-700 border-blue-300/70 ring-1 ring-blue-300/50"
                                        : "bg-blue-600 border-blue-400/50"}`}>
                        <span className="mr-0.5">{homeCurrencyInfo?.flag}</span>
                        {formatPrice(price.convertedAmount, price.targetCurrency)}
                      </div>
                      {/* 화살표 */}
                      <div className={`absolute left-3 w-2 h-2 bg-blue-600 rotate-45
                                      ${adj.bAbove
                                        ? "-bottom-1 border-r border-b border-blue-400/50"
                                        : "-top-1 border-l border-t border-blue-400/50"
                                      }`} />
                    </div>

                    {/* 선택 시 상세 정보 팝업 (경계 보정 적용) */}
                    {isSelected && (
                      <div
                        className="absolute z-20 animate-fadeIn pointer-events-auto"
                        style={{
                          left: `${adj.pLeft}px`,
                          top: `${adj.pTop}px`,
                        }}
                        onClick={(e) => { e.stopPropagation(); setSelectedPrice(null); }}
                      >
                        <div className="bg-gray-900/90 text-white px-3 py-2 rounded-lg shadow-xl
                                        text-xs backdrop-blur-sm min-w-[160px] max-w-[200px]">
                          {price.menuName && (
                            <div className="mb-1.5 pb-1.5 border-b border-gray-600">
                              <div className="text-gray-400 text-[10px] mb-0.5">메뉴</div>
                              <div className="text-white font-medium">{price.menuName}</div>
                              {price.translatedName && (
                                <div className="text-blue-300 text-[11px] mt-0.5">{price.translatedName}</div>
                              )}
                            </div>
                          )}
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
            </div>
          </TransformComponent>

          {/* 줌 레벨 표시 (TransformWrapper 내부에서 useControls 사용) */}
          <ZoomIndicator scale={zoomScale} />
        </TransformWrapper>

        {/* 감지 결과 요약 배지 (줌과 독립적으로 고정) */}
        <div className="absolute top-3 left-3 bg-black/60 text-white px-3 py-1.5
                        rounded-full text-xs font-medium backdrop-blur-sm z-30 pointer-events-none">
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
                <div className="flex-1 min-w-0">
                  {price.translatedName ? (
                    <div>
                      <span className="text-sm text-gray-800 font-medium">
                        {price.translatedName}
                      </span>
                      <span className="text-xs text-gray-400 ml-1.5 truncate">
                        {price.menuName}
                      </span>
                    </div>
                  ) : price.menuName ? (
                    <span className="text-sm text-gray-700">{price.menuName}</span>
                  ) : (
                    <span className="text-sm text-gray-600">
                      {getCurrency(price.currency)?.flag}{" "}
                      {formatPrice(price.amount, price.currency)}
                    </span>
                  )}
                </div>
                <div className="text-right ml-3 shrink-0">
                  <div className="text-sm font-bold text-blue-600">
                    {homeCurrencyInfo?.flag}{" "}
                    {formatPrice(price.convertedAmount, price.targetCurrency)}
                  </div>
                  <div className="text-[10px] text-gray-400">
                    {getCurrency(price.currency)?.flag}
                    {formatPrice(price.amount, price.currency)}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
