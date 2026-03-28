// 지원 통화 정보
export interface Currency {
  code: string;       // ISO 4217 코드 (예: USD, KRW, JPY)
  name: string;       // 통화 이름
  symbol: string;     // 통화 기호 (예: $, ₩, ¥)
  flag: string;       // 국기 이모지
  locale: string;     // 숫자 포맷용 로케일
}

// 환율 정보
export interface ExchangeRate {
  base: string;       // 기준 통화 코드
  rates: Record<string, number>; // 통화코드 → 환율
  updatedAt: string;  // 마지막 업데이트 시간
}

// OCR에서 감지된 가격 정보
export interface DetectedPrice {
  id: string;
  originalText: string;   // 원본 텍스트
  amount: number;         // 파싱된 금액
  currency: string;       // 감지된 통화 코드
  convertedAmount: number; // 변환된 금액
  targetCurrency: string;  // 변환 대상 통화 코드
  confidence: number;     // OCR 신뢰도 (0~1)
  menuName?: string;       // 추출된 메뉴 이름 (원본 언어)
  translatedName?: string; // 번역된 메뉴 이름 (한국어)
  // 이미지 위 위치 (overlay 표시용)
  bbox?: {
    x: number;
    y: number;
    width: number;
    height: number;
  };
}

// OCR 라인 데이터 (위치 정보 포함)
export interface OcrLine {
  text: string;
  bbox: { x0: number; y0: number; x1: number; y1: number };
  confidence: number;
  words: OcrWord[];
}

export interface OcrWord {
  text: string;
  bbox: { x0: number; y0: number; x1: number; y1: number };
  confidence: number;
}

// OCR 전체 결과
export interface OcrResult {
  text: string;
  lines: OcrLine[];
  imageWidth: number;
  imageHeight: number;
}

// 앱 설정
export interface AppSettings {
  homeCurrency: string;    // 사용자가 설정한 기본 통화 (예: KRW)
  detectCurrency: string;  // 현지 통화 (예: JPY)
  autoDetect: boolean;     // 통화 자동 감지 여부
}

// 촬영 결과 (메모리에서 사용 - 이미지 포함)
export interface CaptureResult {
  imageDataUrl: string;         // 촬영된 이미지 (base64 data URL)
  detectedPrices: DetectedPrice[];
  ocrFullText: string;          // 전체 OCR 텍스트
  ocrResult?: OcrResult;        // OCR 상세 결과 (bbox 포함)
  timestamp: number;
}

// 히스토리 저장용 (localStorage - 이미지 제외, 텍스트만)
export interface HistoryItem {
  detectedPrices: Omit<DetectedPrice, "bbox">[]; // bbox 제외한 가격 정보
  ocrFullText: string;          // 전체 OCR 텍스트
  timestamp: number;
}
