"use client";

import type { DetectedPrice } from "@/types";
import { formatPrice, getCurrency } from "@/lib/currencies";

interface PriceResultsProps {
  prices: DetectedPrice[];
  homeCurrency: string;
}

export default function PriceResults({ prices, homeCurrency }: PriceResultsProps) {
  const homeCurrencyInfo = getCurrency(homeCurrency);

  if (prices.length === 0) {
    return (
      <div className="text-center py-8 text-gray-400">
        <p className="text-4xl mb-2">🔍</p>
        <p>감지된 가격이 없습니다</p>
        <p className="text-sm mt-1">메뉴판이나 가격표를 다시 촬영해보세요</p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <h3 className="text-sm font-medium text-gray-500 px-1">
        감지된 가격 ({prices.length}개)
      </h3>
      {prices.map((price) => {
        const fromCurrency = getCurrency(price.currency);
        return (
          <div
            key={price.id}
            className="bg-white rounded-xl border border-gray-200 p-4 shadow-sm"
          >
            <div className="flex items-start justify-between">
              {/* 원본 가격 */}
              <div>
                <p className="text-xs text-gray-400 mb-0.5">원본</p>
                <p className="text-lg font-semibold text-gray-700">
                  {fromCurrency?.flag} {formatPrice(price.amount, price.currency)}
                </p>
                <p className="text-xs text-gray-400 mt-0.5">
                  &quot;{price.originalText}&quot;
                </p>
              </div>

              {/* 화살표 */}
              <div className="flex items-center px-3 pt-4">
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  width="24"
                  height="24"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="text-blue-400"
                >
                  <path d="M5 12h14" />
                  <path d="m12 5 7 7-7 7" />
                </svg>
              </div>

              {/* 변환된 가격 */}
              <div className="text-right">
                <p className="text-xs text-gray-400 mb-0.5">변환</p>
                <p className="text-lg font-bold text-blue-600">
                  {homeCurrencyInfo?.flag} {formatPrice(price.convertedAmount, price.targetCurrency)}
                </p>
              </div>
            </div>

            {/* 신뢰도 바 */}
            <div className="mt-3 flex items-center gap-2">
              <span className="text-xs text-gray-400">정확도</span>
              <div className="flex-1 h-1.5 bg-gray-100 rounded-full overflow-hidden">
                <div
                  className={`h-full rounded-full ${
                    price.confidence >= 0.8
                      ? "bg-green-400"
                      : price.confidence >= 0.6
                      ? "bg-yellow-400"
                      : "bg-red-400"
                  }`}
                  style={{ width: `${price.confidence * 100}%` }}
                />
              </div>
              <span className="text-xs text-gray-400">
                {Math.round(price.confidence * 100)}%
              </span>
            </div>
          </div>
        );
      })}
    </div>
  );
}
