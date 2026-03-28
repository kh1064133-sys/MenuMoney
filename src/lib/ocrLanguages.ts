/**
 * 통화 코드 → Tesseract.js OCR 언어 매핑
 *
 * detectCurrency에 따라 최적의 OCR 언어 조합을 반환합니다.
 * 항상 eng를 포함하여 숫자/기호 인식률을 높입니다.
 */

// 통화코드 → Tesseract 언어코드 매핑
const CURRENCY_TO_OCR_LANGS: Record<string, string[]> = {
  // 동아시아
  CNY: ["chi_sim", "eng"],
  JPY: ["jpn", "eng"],
  KRW: ["kor", "eng"],
  TWD: ["chi_tra", "eng"],
  HKD: ["chi_tra", "eng"],

  // 동남아시아
  THB: ["tha", "eng"],
  VND: ["vie", "eng"],
  PHP: ["eng"],
  MYR: ["eng"],
  IDR: ["eng"],
  SGD: ["eng"],

  // 유럽
  EUR: ["eng", "fra", "deu"],
  GBP: ["eng"],
  CHF: ["eng", "deu", "fra"],

  // 아메리카
  USD: ["eng"],
  CAD: ["eng", "fra"],
  MXN: ["spa", "eng"],

  // 오세아니아
  AUD: ["eng"],
  NZD: ["eng"],

  // 남아시아
  INR: ["hin", "eng"],
};

// 기본 언어 (매핑에 없는 경우)
const DEFAULT_LANGS = ["eng"];

/**
 * 통화 코드에 맞는 Tesseract OCR 언어 목록을 반환
 * @param currencyCode - ISO 4217 통화 코드 (예: "CNY", "JPY")
 * @returns Tesseract 언어 코드 배열 (예: ["chi_sim", "eng"])
 */
export function getOcrLanguages(currencyCode: string): string[] {
  return CURRENCY_TO_OCR_LANGS[currencyCode] || DEFAULT_LANGS;
}

/**
 * Tesseract createWorker에 전달할 언어 문자열 반환
 * @param currencyCode - ISO 4217 통화 코드
 * @returns "chi_sim+eng" 형태의 문자열
 */
export function getOcrLanguageString(currencyCode: string): string {
  return getOcrLanguages(currencyCode).join("+");
}
