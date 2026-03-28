/**
 * MenuMoney - 가격 추출기 (v2 - 베트남/아시아 강화)
 *
 * 주요 개선:
 * - 베트남 가격 형식 지원: 49.000, 255.000 (점 = 천단위 구분자)
 * - 통화 기호 없는 숫자도 국가 설정에 따라 가격으로 인식
 * - 쉼표/점 천단위 구분자 올바르게 처리
 * - 기존 API (extractPrices, extractPricesWithBbox) 호환 유지
 */

import type { DetectedPrice } from "@/types";
import type { OcrLine } from "@/types";
import { getCurrency, CURRENCIES } from "./currencies";

// ===== 국가별 설정 =====

interface CountryConfig {
  currencyCode: string;
  thousandsSep: string;       // 천단위 구분자 ("." 또는 ",")
  decimalSep: string;         // 소수점 ("," 또는 ".")
  minPrice: number;
  maxPrice: number;
  allowBareNumbers: boolean;  // 기호 없는 숫자를 가격으로 인식할지
}

const COUNTRY_CONFIG: Record<string, CountryConfig> = {
  VN: {
    currencyCode: "VND",
    thousandsSep: ".",
    decimalSep: ",",
    minPrice: 1000,
    maxPrice: 99_000_000,
    allowBareNumbers: true,
  },
  CN: {
    currencyCode: "CNY",
    thousandsSep: ",",
    decimalSep: ".",
    minPrice: 1,
    maxPrice: 99_999,
    allowBareNumbers: true,
  },
  JP: {
    currencyCode: "JPY",
    thousandsSep: ",",
    decimalSep: ".",
    minPrice: 50,
    maxPrice: 999_999,
    allowBareNumbers: true,
  },
  TH: {
    currencyCode: "THB",
    thousandsSep: ",",
    decimalSep: ".",
    minPrice: 5,
    maxPrice: 99_999,
    allowBareNumbers: true,
  },
  KR: {
    currencyCode: "KRW",
    thousandsSep: ",",
    decimalSep: ".",
    minPrice: 100,
    maxPrice: 9_999_999,
    allowBareNumbers: false,
  },
  US: {
    currencyCode: "USD",
    thousandsSep: ",",
    decimalSep: ".",
    minPrice: 0.5,
    maxPrice: 9_999,
    allowBareNumbers: false,
  },
  EU: {
    currencyCode: "EUR",
    thousandsSep: ".",
    decimalSep: ",",
    minPrice: 0.5,
    maxPrice: 9_999,
    allowBareNumbers: false,
  },
  GB: {
    currencyCode: "GBP",
    thousandsSep: ",",
    decimalSep: ".",
    minPrice: 0.5,
    maxPrice: 9_999,
    allowBareNumbers: false,
  },
  TW: {
    currencyCode: "TWD",
    thousandsSep: ",",
    decimalSep: ".",
    minPrice: 10,
    maxPrice: 500_000,
    allowBareNumbers: true,
  },
  PH: {
    currencyCode: "PHP",
    thousandsSep: ",",
    decimalSep: ".",
    minPrice: 10,
    maxPrice: 500_000,
    allowBareNumbers: false,
  },
  ID: {
    currencyCode: "IDR",
    thousandsSep: ".",
    decimalSep: ",",
    minPrice: 1000,
    maxPrice: 100_000_000,
    allowBareNumbers: true,
  },
  MY: {
    currencyCode: "MYR",
    thousandsSep: ",",
    decimalSep: ".",
    minPrice: 1,
    maxPrice: 100_000,
    allowBareNumbers: false,
  },
  SG: {
    currencyCode: "SGD",
    thousandsSep: ",",
    decimalSep: ".",
    minPrice: 1,
    maxPrice: 50_000,
    allowBareNumbers: false,
  },
  IN: {
    currencyCode: "INR",
    thousandsSep: ",",
    decimalSep: ".",
    minPrice: 10,
    maxPrice: 500_000,
    allowBareNumbers: true,
  },
  HK: {
    currencyCode: "HKD",
    thousandsSep: ",",
    decimalSep: ".",
    minPrice: 1,
    maxPrice: 500_000,
    allowBareNumbers: false,
  },
  AU: {
    currencyCode: "AUD",
    thousandsSep: ",",
    decimalSep: ".",
    minPrice: 1,
    maxPrice: 50_000,
    allowBareNumbers: false,
  },
  CA: {
    currencyCode: "CAD",
    thousandsSep: ",",
    decimalSep: ".",
    minPrice: 1,
    maxPrice: 50_000,
    allowBareNumbers: false,
  },
  MX: {
    currencyCode: "MXN",
    thousandsSep: ",",
    decimalSep: ".",
    minPrice: 10,
    maxPrice: 500_000,
    allowBareNumbers: false,
  },
  CH: {
    currencyCode: "CHF",
    thousandsSep: "'",
    decimalSep: ".",
    minPrice: 1,
    maxPrice: 50_000,
    allowBareNumbers: false,
  },
  NZ: {
    currencyCode: "NZD",
    thousandsSep: ",",
    decimalSep: ".",
    minPrice: 1,
    maxPrice: 50_000,
    allowBareNumbers: false,
  },
};

// 통화코드 → 국가코드 매핑
const CURRENCY_TO_COUNTRY: Record<string, string> = {};
for (const [country, config] of Object.entries(COUNTRY_CONFIG)) {
  CURRENCY_TO_COUNTRY[config.currencyCode] = country;
}

function getCountryCode(currencyCode: string): string {
  return CURRENCY_TO_COUNTRY[currencyCode] || "US";
}

function getConfig(currencyCode: string): CountryConfig {
  const country = getCountryCode(currencyCode);
  return COUNTRY_CONFIG[country] || COUNTRY_CONFIG["US"];
}

// ===== 통화 기호 매핑 =====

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

const SUFFIX_TO_CURRENCY: Record<string, string> = {
  "원": "KRW",
  "円": "JPY",
  "元": "CNY",
  "圆": "CNY",
  "块": "CNY",
  "バーツ": "THB",
  "바트": "THB",
  "dong": "VND",
  "đ": "VND",
  "ドル": "USD",
  "ユーロ": "EUR",
  "ポンド": "GBP",
};

// ===== 통화 기호가 있는 가격 패턴 =====

const SYMBOL_PRICE_PATTERNS: RegExp[] = [
  // $12.99, €15, £20, ₩15000, ₫50000, ¥1500
  /(?:HK\$|NT\$|S\$|A\$|C\$|NZ\$|MX\$|[$€£₩฿₫₱₹¥])\s?\d{1,3}(?:[.,]\d{3})*(?:[.,]\d{1,2})?/g,
  // RM15.90, Rp25000
  /(?:RM|Rp)\s?\d{1,7}(?:[.,]\d{3})*(?:[.,]\d{1,2})?/g,
  // 접두 통화코드: USD 25.00, VND 50000
  /\b(?:USD|EUR|JPY|CNY|GBP|KRW|THB|VND|PHP|TWD|SGD|MYR|IDR|AUD|CAD|CHF|HKD|NZD|MXN|INR)\s+\d{1,3}(?:[.,]\d{3})*(?:[.,]\d{1,2})?\b/gi,
];

// 접미 텍스트 패턴: 10元, 1500円, 15000원, 120バーツ, 50000đ
const SUFFIX_PATTERN = /(\d{1,7}(?:[.,]\d{3})*(?:[.,]\d{1,2})?)\s?(元|圆|块|円|원|바트|バーツ|đ|dong)/gi;

// ===== 기호 없는 숫자 가격 패턴 =====

// 베트남식: 49.000, 255.000 (점 = 천단위 구분자)
const VIETNAM_BARE_PRICE = /\d{1,3}(?:\.\d{3})+/g;
// 쉼표 천단위: 8,000, 10,000
const COMMA_THOUSAND_PRICE = /\d{1,3}(?:,\d{3})+/g;
// 단순 숫자: 800, 1500, 49000
const PLAIN_NUMBER_PRICE = /(?:^|\s)(\d{2,7})(?:\s|$)/gm;

// ===== 핵심 파싱 함수 =====

/**
 * 숫자 문자열을 실제 금액으로 변환
 * 국가별 천단위 구분자/소수점을 올바르게 처리
 */
function parsePrice(priceStr: string, currencyCode: string): number {
  const config = getConfig(currencyCode);

  // 베트남/인도네시아: "49.000" → 49000 (점이 천단위 구분자)
  if (config.thousandsSep === ".") {
    if (/^\d{1,3}(\.\d{3})+$/.test(priceStr)) {
      return parseInt(priceStr.replace(/\./g, ""), 10);
    }
  }

  // 쉼표가 천단위 구분자인 경우: "8,000" → 8000
  if (/^\d{1,3}(,\d{3})+$/.test(priceStr)) {
    return parseInt(priceStr.replace(/,/g, ""), 10);
  }

  // 일반 소수점: "12.99" → 12.99
  if (/^\d+\.\d{1,2}$/.test(priceStr)) {
    return parseFloat(priceStr);
  }

  // 유럽식 소수점 (쉼표): "12,99" → 12.99
  if (/^\d+,\d{1,2}$/.test(priceStr)) {
    return parseFloat(priceStr.replace(",", "."));
  }

  // 그 외: 숫자만 추출
  const cleaned = priceStr.replace(/[^0-9]/g, "");
  return parseInt(cleaned, 10) || 0;
}

/**
 * 금액이 해당 통화의 합리적 가격 범위인지 확인
 */
function isPriceInRange(amount: number, currencyCode: string): boolean {
  const config = getConfig(currencyCode);
  return amount >= config.minPrice && amount <= config.maxPrice;
}

function resolveCurrencyFromSymbol(symbol: string, defaultCurrency: string): string {
  const candidates = SYMBOL_TO_CURRENCY[symbol];
  if (!candidates) return defaultCurrency;
  if (candidates.length === 1) return candidates[0];
  if (candidates.includes(defaultCurrency)) return defaultCurrency;
  return candidates[0];
}

function resolveCurrencyFromCode(code: string): string | undefined {
  const c = getCurrency(code);
  if (c) return c.code;
  const symbolMap: Record<string, string> = {
    "RM": "MYR", "RP": "IDR", "NT$": "TWD", "S$": "SGD",
    "A$": "AUD", "C$": "CAD", "HK$": "HKD", "NZ$": "NZD", "MX$": "MXN",
  };
  return symbolMap[code];
}

// ===== 메인 추출 함수 =====

/**
 * 텍스트 한 줄에서 가격 추출 (v2 - 멀티패스)
 */
export function extractPrices(
  text: string,
  defaultCurrency: string
): Omit<DetectedPrice, "convertedAmount" | "targetCurrency" | "id">[] {
  const results: Omit<DetectedPrice, "convertedAmount" | "targetCurrency" | "id">[] = [];
  const usedRanges: [number, number][] = [];
  const config = getConfig(defaultCurrency);

  function isOverlapping(start: number, end: number): boolean {
    return usedRanges.some(
      ([s, e]) => (start >= s && start < e) || (end > s && end <= e)
    );
  }

  function addMatch(
    matchText: string,
    amount: number,
    currency: string,
    confidence: number,
    startIdx: number
  ) {
    const endIdx = startIdx + matchText.length;
    if (isOverlapping(startIdx, endIdx)) return;
    if (!isPriceInRange(amount, currency)) return;

    usedRanges.push([startIdx, endIdx]);
    results.push({
      originalText: matchText.trim(),
      amount,
      currency,
      confidence,
    });
  }

  // === PASS 1: 통화 기호/코드가 있는 가격 (최우선) ===
  let match: RegExpExecArray | null;

  for (const pattern of SYMBOL_PRICE_PATTERNS) {
    const regex = new RegExp(pattern.source, pattern.flags);
    while ((match = regex.exec(text)) !== null) {
      const matchText = match[0];
      const numStr = matchText.match(/[\d.,]+/)?.[0];
      if (!numStr) continue;

      const amount = parsePrice(numStr, defaultCurrency);
      if (amount <= 0) continue;

      // 통화 판별
      let currency = defaultCurrency;
      for (const [sym, candidates] of Object.entries(SYMBOL_TO_CURRENCY)) {
        if (matchText.includes(sym)) {
          currency = candidates.includes(defaultCurrency) ? defaultCurrency : candidates[0];
          break;
        }
      }
      // 통화 코드로도 확인
      const codeMatch = matchText.match(/\b(USD|EUR|JPY|CNY|GBP|KRW|THB|VND|PHP|TWD|SGD|MYR|IDR|AUD|CAD|CHF|HKD|NZD|MXN|INR)\b/i);
      if (codeMatch) {
        currency = codeMatch[1].toUpperCase();
      }
      // ¥ 구분: 기본통화가 JPY면 JPY, 아니면 CNY
      if (matchText.includes("¥") && currency === defaultCurrency && !["JPY", "CNY"].includes(defaultCurrency)) {
        currency = "JPY";
      }

      addMatch(matchText, amount, currency, 0.9, match.index);
    }
  }

  // === PASS 2: 접미 텍스트 (10元, 1500円, 15000원, 50000đ) ===
  {
    const regex = new RegExp(SUFFIX_PATTERN.source, SUFFIX_PATTERN.flags);
    while ((match = regex.exec(text)) !== null) {
      const numStr = match[1];
      const suffix = match[2];
      const amount = parsePrice(numStr, defaultCurrency);
      if (amount <= 0) continue;

      const currency = SUFFIX_TO_CURRENCY[suffix] || SUFFIX_TO_CURRENCY[suffix.toLowerCase()] || defaultCurrency;
      addMatch(match[0], amount, currency, 0.8, match.index);
    }
  }

  // === PASS 3: 기호 없는 숫자 (국가 설정이 허용할 때만) ===
  if (config.allowBareNumbers) {
    // 3a. 베트남/인도네시아식: 49.000, 255.000 (점 = 천단위)
    if (config.thousandsSep === ".") {
      const regex = new RegExp(VIETNAM_BARE_PRICE.source, "g");
      while ((match = regex.exec(text)) !== null) {
        const amount = parsePrice(match[0], defaultCurrency);
        if (amount > 0) {
          addMatch(match[0], amount, defaultCurrency, 0.6, match.index);
        }
      }
    }

    // 3b. 쉼표 천단위: 8,000 / 10,000
    {
      const regex = new RegExp(COMMA_THOUSAND_PRICE.source, "g");
      while ((match = regex.exec(text)) !== null) {
        const amount = parsePrice(match[0], defaultCurrency);
        if (amount > 0) {
          addMatch(match[0], amount, defaultCurrency, 0.55, match.index);
        }
      }
    }

    // 3c. 단순 숫자: 800, 1500, 49000
    if (results.length === 0) {
      const regex = new RegExp(PLAIN_NUMBER_PRICE.source, "gm");
      while ((match = regex.exec(text)) !== null) {
        const numStr = match[1] || match[0].trim();
        const amount = parseInt(numStr, 10);
        if (amount > 0) {
          addMatch(numStr, amount, defaultCurrency, 0.4, match.index);
        }
      }
    }
  } else {
    // allowBareNumbers가 false인 통화에서도 쉼표 구분 숫자는 매칭
    const regex = new RegExp(COMMA_THOUSAND_PRICE.source, "g");
    while ((match = regex.exec(text)) !== null) {
      const amount = parsePrice(match[0], defaultCurrency);
      if (amount > 0) {
        addMatch(match[0], amount, defaultCurrency, 0.5, match.index);
      }
    }
  }

  return results;
}

// ===== OCR라인 + bbox 통합 추출 =====

/**
 * OCR 라인별로 가격을 감지하고 bbox를 매칭합니다.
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

    console.log(`[PriceExtractor] 라인 분석: "${text}"`);

    const lineResults = extractPrices(text, defaultCurrency);

    console.log(
      `[PriceExtractor] → ${lineResults.length}개 가격 발견:`,
      lineResults.map((p) => `${p.currency} ${p.amount.toLocaleString()}`)
    );

    for (const price of lineResults) {
      // 라인 위치 포함한 키로 중복 제거 (같은 금액이 다른 라인에 있으면 각각 감지)
      const key = `${price.currency}-${price.amount}-${line.bbox.y0}`;
      if (seen.has(key)) continue;
      seen.add(key);

      const priceBbox = findPriceBboxInLine(line, price.originalText);

      results.push({
        ...price,
        bbox: priceBbox
          ? {
              x: priceBbox.x0,
              y: priceBbox.y0,
              width: priceBbox.x1 - priceBbox.x0,
              height: priceBbox.y1 - priceBbox.y0,
            }
          : {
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

  const priceNumbers = priceText.replace(/[^\d.,]/g, "");
  if (!priceNumbers) return null;

  let minX = Infinity,
    minY = Infinity,
    maxX = -Infinity,
    maxY = -Infinity;
  let found = false;

  for (const word of line.words) {
    const wordNumbers = word.text.replace(/[^\d.,]/g, "");
    if (
      (wordNumbers && priceNumbers.includes(wordNumbers)) ||
      priceText.includes(word.text)
    ) {
      minX = Math.min(minX, word.bbox.x0);
      minY = Math.min(minY, word.bbox.y0);
      maxX = Math.max(maxX, word.bbox.x1);
      maxY = Math.max(maxY, word.bbox.y1);
      found = true;
    }
  }

  return found ? { x0: minX, y0: minY, x1: maxX, y1: maxY } : null;
}
