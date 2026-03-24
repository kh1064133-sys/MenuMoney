import type { ExchangeRate } from "@/types";

const CACHE_KEY = "menumoney_exchange_rates";
const CACHE_DURATION = 60 * 60 * 1000; // 1시간

interface CachedRates {
  data: ExchangeRate;
  cachedAt: number;
}

function getCachedRates(): ExchangeRate | null {
  if (typeof window === "undefined") return null;
  try {
    const cached = localStorage.getItem(CACHE_KEY);
    if (!cached) return null;
    const parsed: CachedRates = JSON.parse(cached);
    if (Date.now() - parsed.cachedAt > CACHE_DURATION) return null;
    return parsed.data;
  } catch {
    return null;
  }
}

function setCachedRates(data: ExchangeRate): void {
  if (typeof window === "undefined") return;
  try {
    const cached: CachedRates = { data, cachedAt: Date.now() };
    localStorage.setItem(CACHE_KEY, JSON.stringify(cached));
  } catch {
    // localStorage 용량 초과 등 무시
  }
}

/**
 * 환율 정보를 가져옵니다.
 * 무료 API: https://open.er-api.com/v6/latest/{base}
 */
export async function fetchExchangeRates(baseCurrency: string = "USD"): Promise<ExchangeRate> {
  // 캐시 확인
  const cached = getCachedRates();
  if (cached && cached.base === baseCurrency) return cached;

  const response = await fetch(
    `https://open.er-api.com/v6/latest/${encodeURIComponent(baseCurrency)}`
  );

  if (!response.ok) {
    throw new Error(`환율 정보를 가져올 수 없습니다: ${response.status}`);
  }

  const data = await response.json();

  const rates: ExchangeRate = {
    base: baseCurrency,
    rates: data.rates,
    updatedAt: data.time_last_update_utc || new Date().toISOString(),
  };

  setCachedRates(rates);
  return rates;
}

/**
 * 통화 변환
 */
export function convertCurrency(
  amount: number,
  fromCurrency: string,
  toCurrency: string,
  rates: ExchangeRate
): number {
  if (fromCurrency === toCurrency) return amount;

  const base = rates.base;

  // from → base → to 변환
  let amountInBase = amount;
  if (fromCurrency !== base) {
    const fromRate = rates.rates[fromCurrency];
    if (!fromRate) throw new Error(`환율 정보 없음: ${fromCurrency}`);
    amountInBase = amount / fromRate;
  }

  if (toCurrency === base) return amountInBase;

  const toRate = rates.rates[toCurrency];
  if (!toRate) throw new Error(`환율 정보 없음: ${toCurrency}`);

  return amountInBase * toRate;
}
