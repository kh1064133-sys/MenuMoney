/**
 * MenuMoney - 번역 서비스
 *
 * 파일 위치: src/services/translationService.ts
 *
 * Google Cloud Translation API를 사용하여
 * 메뉴 이름을 한국어로 번역합니다.
 *
 * 설정: Google Cloud Console에서 "Cloud Translation API" 사용 설정 필요
 *       (Vision API와 같은 API 키 사용 가능)
 */

// ===== 타입 정의 =====

/** 번역 결과 */
export interface TranslationResult {
  original: string;          // 원본 텍스트 ("Đậu hù chiên giòn")
  translated: string;        // 번역된 텍스트 ("바삭한 두부 튀김")
  detectedLanguage: string;  // 감지된 원본 언어 ("vi")
  success: boolean;          // 번역 성공 여부
}

/** 번역된 메뉴 항목 */
export interface TranslatedMenuItem {
  originalName: string;      // 원본 메뉴명
  translatedName: string;    // 번역된 메뉴명
  originalPrice: string;     // 원본 가격 ("49.000")
  convertedPrice: number;    // 변환된 가격 (2842)
  currencyCode: string;      // 원본 통화 ("VND")
  targetCurrency: string;    // 변환 대상 통화 ("KRW")
}

// ===== Google Cloud Translation API =====

/**
 * Google Cloud Translation API로 텍스트 번역
 *
 * @param texts - 번역할 텍스트 배열 (한 번에 여러 개 가능)
 * @param targetLang - 번역 대상 언어 코드 ("ko" = 한국어)
 * @param sourceLang - 원본 언어 코드 (선택사항, 자동 감지)
 * @returns 번역 결과 배열
 */
export async function translateTexts(
  texts: string[],
  targetLang: string = 'ko',
  sourceLang?: string
): Promise<TranslationResult[]> {
  // API 키 확인 (Vision API와 같은 키 사용)
  const apiKey = process.env.NEXT_PUBLIC_GOOGLE_VISION_API_KEY;

  if (!apiKey) {
    console.error('[Translation] API 키가 없습니다.');
    return texts.map(text => ({
      original: text,
      translated: text,   // 번역 실패 시 원본 반환
      detectedLanguage: '',
      success: false,
    }));
  }

  // 빈 텍스트 필터링
  const validTexts = texts.filter(t => t.trim().length > 0);
  if (validTexts.length === 0) {
    return [];
  }

  try {
    console.log(`[Translation] ${validTexts.length}개 텍스트 번역 중...`);

    // Google Cloud Translation API v2 호출
    const response = await fetch(
      `https://translation.googleapis.com/language/translate/v2?key=${apiKey}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          q: validTexts,           // 번역할 텍스트 배열
          target: targetLang,      // 대상 언어
          ...(sourceLang && { source: sourceLang }),  // 원본 언어 (선택)
          format: 'text',          // 일반 텍스트 형식
        }),
      }
    );

    if (!response.ok) {
      const errorData = await response.json();
      console.error('[Translation] API 에러:', errorData);
      throw new Error(`Translation API 에러: ${response.status}`);
    }

    const data = await response.json();
    const translations = data.data?.translations || [];

    // 결과 매핑
    const results: TranslationResult[] = validTexts.map((text, index) => {
      const translation = translations[index];
      return {
        original: text,
        translated: translation?.translatedText || text,
        detectedLanguage: translation?.detectedSourceLanguage || sourceLang || '',
        success: !!translation?.translatedText,
      };
    });

    console.log('[Translation] 번역 완료!');
    results.forEach(r => {
      console.log(`[Translation] "${r.original}" → "${r.translated}"`);
    });

    return results;

  } catch (error) {
    console.error('[Translation] 번역 실패:', error);
    // 실패 시 원본 텍스트 반환
    return validTexts.map(text => ({
      original: text,
      translated: text,
      detectedLanguage: '',
      success: false,
    }));
  }
}

// ===== 편의 함수들 =====

/**
 * 메뉴 이름 배열을 한국어로 번역
 *
 * 사용법:
 *   const names = ["Đậu hù chiên giòn", "Gà tre nướng"];
 *   const translated = await translateMenuNames(names);
 *   // ["바삭한 두부 튀김", "숯불 대나무닭 구이"]
 */
export async function translateMenuNames(
  menuNames: string[],
  targetLang: string = 'ko'
): Promise<string[]> {
  const results = await translateTexts(menuNames, targetLang);
  return results.map(r => r.translated);
}

/**
 * 단일 텍스트 번역 (간단한 사용법)
 *
 * 사용법:
 *   const kr = await translateSingle("Phở bò");
 *   // "소고기 쌀국수"
 */
export async function translateSingle(
  text: string,
  targetLang: string = 'ko'
): Promise<string> {
  const results = await translateTexts([text], targetLang);
  return results[0]?.translated || text;
}

// ===== 번역 캐시 (같은 메뉴를 다시 번역하지 않음) =====

const translationCache = new Map<string, string>();

/**
 * 캐시를 활용한 번역 (같은 텍스트는 API 재호출 안 함)
 *
 * - 첫 번역: API 호출 → 결과 캐시에 저장
 * - 재요청: 캐시에서 바로 반환 (API 비용 절약)
 */
export async function translateWithCache(
  texts: string[],
  targetLang: string = 'ko'
): Promise<TranslationResult[]> {
  const results: TranslationResult[] = [];
  const uncachedTexts: string[] = [];
  const uncachedIndexes: number[] = [];

  // 1. 캐시에 있는 것과 없는 것 분리
  for (let i = 0; i < texts.length; i++) {
    const cacheKey = `${texts[i]}:${targetLang}`;
    const cached = translationCache.get(cacheKey);

    if (cached) {
      // 캐시에 있으면 바로 사용
      results[i] = {
        original: texts[i],
        translated: cached,
        detectedLanguage: '',
        success: true,
      };
    } else {
      // 캐시에 없으면 API 호출 대상
      uncachedTexts.push(texts[i]);
      uncachedIndexes.push(i);
    }
  }

  // 2. 캐시에 없는 것만 API 호출
  if (uncachedTexts.length > 0) {
    console.log(
      `[Translation] 캐시: ${texts.length - uncachedTexts.length}건 히트, ` +
      `${uncachedTexts.length}건 API 호출`
    );

    const apiResults = await translateTexts(uncachedTexts, targetLang);

    // 3. API 결과를 캐시에 저장
    for (let i = 0; i < apiResults.length; i++) {
      const result = apiResults[i];
      const originalIndex = uncachedIndexes[i];
      results[originalIndex] = result;

      // 성공한 번역만 캐시
      if (result.success) {
        const cacheKey = `${result.original}:${targetLang}`;
        translationCache.set(cacheKey, result.translated);
      }
    }
  }

  return results;
}

/**
 * 번역 캐시 초기화
 */
export function clearTranslationCache(): void {
  translationCache.clear();
  console.log('[Translation] 캐시 초기화됨');
}
