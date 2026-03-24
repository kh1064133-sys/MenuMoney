import type { DetectedPrice } from "@/types";
import type { OcrLine } from "@/types";
import { getCurrency, CURRENCIES } from "./currencies";

// 통화 기호 → 통화 코드 매핑
const SYMBOL_TO_CURRENCY: Record<string, string[]> = {
  "$": ["USD", "AUD", "CAD", "SGD", "HKD", "NZD", "MXN", "TWD"],
  "¥": ["JPY", "CNY"],
  "€": ["EUR"],
  "£": ["GBP"],
  "₩": ["KRW"],
  "₫": ["VND"],
  "฿": ["THB"],
  "₱": ["PHP"],
  "₹": ["INR"],
  "RM": ["MYR"],
  "Rp": ["IDR"],
};

// 통화 코드/기호 패턴
const CURRENCY_PREFIXES = CURRENCIES.map((c) => c.symbol).concat(
  CURRENCIES.map((c) => c.code)
);

/**
 * 텍스트에서 가격을 감지합니다.
 */
export function extractPrices(
  text: string,
  defaultCurrency: string
): Omit<DetectedPrice, "convertedAmount" | "targetCurrency" | "id">[] {
  const results: Omit<DetectedPrice, "convertedAmount" | "targetCurrency" | "id">[] = [];

  // 다양한 가격 패턴 매칭
  // 예: $12.50, ¥1,200, 15,000원, USD 25.00, 1.200,50€, 12,50€
  const pricePatterns = [
    // 접두 기호: $12.50, ¥1,200, €25.00, ₩15000
    /([$¥€£₩₫฿₱₹])\s*([\d]{1,3}(?:[,.]?\d{3})*(?:[.,]\d{1,2})?)/g,
    // 접두 텍스트: USD 25.00, EUR 12.50, RM 100
    /\b(USD|EUR|JPY|CNY|GBP|KRW|THB|VND|PHP|TWD|SGD|MYR|IDR|AUD|CAD|CHF|HKD|NZD|MXN|INR|RM|Rp|NT\$|S\$|A\$|C\$|HK\$|NZ\$|MX\$)\s*([\d]{1,3}(?:[,.]?\d{3})*(?:[.,]\d{1,2})?)/gi,
    // 접미 텍스트: 15,000원, 1200円, 100元
    /([\d]{1,3}(?:[,.]?\d{3})*(?:[.,]\d{1,2})?)\s*(원|円|元|바트|dong|ドル|ユーロ|ポンド)/gi,
    // 숫자만 (기호 없이 큰 숫자 - 메뉴판에 흔함)
    /(?:^|\s)([\d]{1,3}(?:,\d{3})+)(?:\s|$)/gm,
  ];

  const seen = new Set<string>();

  // 패턴 1: 접두 기호
  const pattern1 = /([$¥€£₩₫฿₱₹])\s*([\d]{1,3}(?:[,.]?\d{3})*(?:[.,]\d{1,2})?)/g;
  let match: RegExpExecArray | null;
  while ((match = pattern1.exec(text)) !== null) {
    const symbol = match[1];
    const numStr = match[2];
    const amount = parseNumber(numStr);
    if (amount <= 0) continue;

    const currency = resolveCurrencyFromSymbol(symbol, defaultCurrency);
    const key = `${currency}-${amount}`;
    if (seen.has(key)) continue;
    seen.add(key);

    results.push({
      originalText: match[0].trim(),
      amount,
      currency,
      confidence: 0.8,
    });
  }

  // 패턴 2: 접두 통화 코드
  const pattern2 = /\b(USD|EUR|JPY|CNY|GBP|KRW|THB|VND|PHP|TWD|SGD|MYR|IDR|AUD|CAD|CHF|HKD|NZD|MXN|INR|RM|Rp|NT\$|S\$|A\$|C\$|HK\$|NZ\$|MX\$)\s*([\d]{1,3}(?:[,.]?\d{3})*(?:[.,]\d{1,2})?)/gi;
  while ((match = pattern2.exec(text)) !== null) {
    const codeOrSymbol = match[1].toUpperCase();
    const numStr = match[2];
    const amount = parseNumber(numStr);
    if (amount <= 0) continue;

    const currency = resolveCurrencyFromCode(codeOrSymbol) || defaultCurrency;
    const key = `${currency}-${amount}`;
    if (seen.has(key)) continue;
    seen.add(key);

    results.push({
      originalText: match[0].trim(),
      amount,
      currency,
      confidence: 0.85,
    });
  }

  // 패턴 3: 접미 텍스트 (원, 円, 元 등)
  const pattern3 = /([\d]{1,3}(?:[,.]?\d{3})*(?:[.,]\d{1,2})?)\s*(원|円|元|바트|dong|ドル|ユーロ|ポンド)/gi;
  while ((match = pattern3.exec(text)) !== null) {
    const numStr = match[1];
    const suffix = match[2];
    const amount = parseNumber(numStr);
    if (amount <= 0) continue;

    const currency = resolveCurrencyFromSuffix(suffix) || defaultCurrency;
    const key = `${currency}-${amount}`;
    if (seen.has(key)) continue;
    seen.add(key);

    results.push({
      originalText: match[0].trim(),
      amount,
      currency,
      confidence: 0.75,
    });
  }

  // 패턴 4: 콤마로 구분된 큰 숫자 (기호 없음 - 기본 통화 사용)
  const pattern4 = /(?:^|\s)([\d]{1,3}(?:,\d{3})+)(?:\s|$)/gm;
  while ((match = pattern4.exec(text)) !== null) {
    const numStr = match[1];
    const amount = parseNumber(numStr);
    if (amount <= 0 || amount < 100) continue; // 너무 작은 숫자 무시

    const key = `${defaultCurrency}-${amount}`;
    if (seen.has(key)) continue;
    seen.add(key);

    results.push({
      originalText: match[0].trim(),
      amount,
      currency: defaultCurrency,
      confidence: 0.5,
    });
  }

  return results;
}

function parseNumber(str: string): number {
  // 콤마 제거 후 숫자 파싱
  const cleaned = str.replace(/,/g, "");
  const num = parseFloat(cleaned);
  return isNaN(num) ? 0 : num;
}

function resolveCurrencyFromSymbol(symbol: string, defaultCurrency: string): string {
  const candidates = SYMBOL_TO_CURRENCY[symbol];
  if (!candidates) return defaultCurrency;
  if (candidates.length === 1) return candidates[0];
  // 기본 통화가 후보에 있으면 그것 사용
  if (candidates.includes(defaultCurrency)) return defaultCurrency;
  return candidates[0]; // 첫 번째 후보 반환
}

function resolveCurrencyFromCode(code: string): string | undefined {
  // 직접 매칭
  const c = getCurrency(code);
  if (c) return c.code;

  // 기호 매칭
  const symbolMap: Record<string, string> = {
    "RM": "MYR",
    "RP": "IDR",
    "NT$": "TWD",
    "S$": "SGD",
    "A$": "AUD",
    "C$": "CAD",
    "HK$": "HKD",
    "NZ$": "NZD",
    "MX$": "MXN",
  };
  return symbolMap[code];
}

function resolveCurrencyFromSuffix(suffix: string): string | undefined {
  const map: Record<string, string> = {
    "원": "KRW",
    "円": "JPY",
    "元": "CNY",
    "바트": "THB",
    "dong": "VND",
    "ドル": "USD",
    "ユーロ": "EUR",
    "ポンド": "GBP",
  };
  return map[suffix.toLowerCase()] || map[suffix];
}

/**
 * OCR 라인별로 가격을 감지하고 bbox를 매칭합니다.
 * AR 오버레이에서 사용됩니다.
 */
export function extractPricesWithBbox(
  lines: OcrLine[],
  defaultCurrency: string
): Omit<DetectedPrice, "convertedAmount" | "targetCurrency" | "id">[] {
  const results: Omit<DetectedPrice, "convertedAmount" | "targetCurrency" | "id">[] = [];
  const seen = new Set<string>();

  for (const line of lines) {
    const text = line.text;
    if (!text.trim()) continue;

    // 각 라인에서 가격 패턴 매칭
    const lineResults = extractPrices(text, defaultCurrency);

    for (const price of lineResults) {
      const key = `${price.currency}-${price.amount}`;
      if (seen.has(key)) continue;
      seen.add(key);

      // 가격 텍스트가 포함된 위치(bbox) 찾기
      const priceBbox = findPriceBboxInLine(line, price.originalText);

      results.push({
        ...price,
        bbox: priceBbox ? {
          x: priceBbox.x0,
          y: priceBbox.y0,
          width: priceBbox.x1 - priceBbox.x0,
          height: priceBbox.y1 - priceBbox.y0,
        } : {
          x: line.bbox.x0,
          y: line.bbox.y0,
          width: line.bbox.x1 - line.bbox.x0,
          height: line.bbox.y1 - line.bbox.y0,
        },
      });
    }
  }

  return results;
}

/**
 * 라인 내에서 가격 텍스트에 해당하는 단어들의 bbox를 찾습니다.
 */
function findPriceBboxInLine(
  line: OcrLine,
  priceText: string
): { x0: number; y0: number; x1: number; y1: number } | null {
  if (!line.words || line.words.length === 0) return null;

  // 가격 텍스트에서 숫자 부분 추출
  const priceNumbers = priceText.replace(/[^\d.,]/g, "");
  if (!priceNumbers) return null;

  // 숫자를 포함하는 단어들의 bbox를 합산
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  let found = false;

  for (const word of line.words) {
    const wordNumbers = word.text.replace(/[^\d.,]/g, "");
    // 숫자 포함 단어이거나, 통화 기호/코드가 포함된 단어
    if (wordNumbers && priceNumbers.includes(wordNumbers) ||
        priceText.includes(word.text)) {
      minX = Math.min(minX, word.bbox.x0);
      minY = Math.min(minY, word.bbox.y0);
      maxX = Math.max(maxX, word.bbox.x1);
      maxY = Math.max(maxY, word.bbox.y1);
      found = true;
    }
  }

  return found ? { x0: minX, y0: minY, x1: maxX, y1: maxY } : null;
}
