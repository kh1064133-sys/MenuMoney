/**
 * MenuMoney - 메뉴 항목 추출기
 *
 * OCR 라인에서 가격 텍스트를 제거하고,
 * 남은 텍스트를 메뉴 이름으로 추출합니다.
 */

import type { DetectedPrice, OcrLine } from "@/types";

/**
 * 감지된 가격과 같은 라인(또는 인접 라인)에서 메뉴 이름을 추출합니다.
 *
 * 예: "Phở bò    49.000" → menuName = "Phở bò"
 *     "炒饭 ¥25"        → menuName = "炒饭"
 */
export function extractMenuNames(
  prices: DetectedPrice[],
  lines: OcrLine[]
): DetectedPrice[] {
  if (!lines || lines.length === 0) return prices;

  return prices.map((price) => {
    const menuName = findMenuNameForPrice(price, lines);
    return menuName ? { ...price, menuName } : price;
  });
}

function findMenuNameForPrice(
  price: DetectedPrice,
  lines: OcrLine[]
): string | null {
  // 1. bbox 기반: 같은 Y 좌표의 라인에서 찾기
  if (price.bbox) {
    const priceCenterY = price.bbox.y + price.bbox.height / 2;

    for (const line of lines) {
      const lineCenterY = (line.bbox.y0 + line.bbox.y1) / 2;
      const lineHeight = line.bbox.y1 - line.bbox.y0;

      // 같은 라인 (Y 좌표가 라인 높이 이내)
      if (Math.abs(priceCenterY - lineCenterY) < lineHeight * 1.2) {
        const name = removePrice(line.text, price.originalText);
        if (name) return name;
      }
    }
  }

  // 2. 텍스트 기반: 가격 원본 텍스트가 포함된 라인에서 찾기
  for (const line of lines) {
    if (line.text.includes(price.originalText)) {
      const name = removePrice(line.text, price.originalText);
      if (name) return name;
    }
  }

  // 3. 금액 숫자가 포함된 라인에서 찾기
  const priceNum = price.originalText.replace(/[^\d.,]/g, "");
  if (priceNum) {
    for (const line of lines) {
      if (line.text.includes(priceNum)) {
        const name = removePrice(line.text, price.originalText);
        if (name) return name;
      }
    }
  }

  return null;
}

/**
 * 라인 텍스트에서 가격 부분을 제거하고 메뉴 이름만 추출합니다.
 */
function removePrice(lineText: string, priceText: string): string | null {
  let text = lineText;

  // 가격 원본 텍스트 제거
  text = text.replace(priceText, "");

  // 남은 통화 기호/숫자/구분자 패턴도 제거
  text = text.replace(/[$¥€£₩₫฿₱₹]\s*[\d.,]+/g, "");
  text = text.replace(/[\d.,]+\s*(?:원|円|元|块|đ|dong|바트|バーツ)/gi, "");
  text = text.replace(/\b\d{3,9}\b/g, ""); // 남은 큰 숫자 제거

  // 구분자 정리 (점, 대시, 파이프 등)
  text = text.replace(/[|·…]+/g, " ");
  text = text.replace(/\.{2,}/g, " ");   // "...." 구분자
  text = text.replace(/-{2,}/g, " ");    // "----" 구분자

  // 정리
  text = text.replace(/\s+/g, " ").trim();

  // 너무 짧거나 숫자만 남으면 메뉴명 아님
  if (text.length < 2) return null;
  if (/^\d+$/.test(text)) return null;

  return text;
}
