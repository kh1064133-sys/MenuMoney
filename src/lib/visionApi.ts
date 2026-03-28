/**
 * Google Cloud Vision API OCR 서비스
 *
 * 이미지를 Google Cloud Vision API로 보내 텍스트를 인식합니다.
 * API 키는 환경변수 NEXT_PUBLIC_GOOGLE_VISION_API_KEY로 관리합니다.
 */

import type { OcrLine, OcrWord } from "@/types";

interface VisionTextAnnotation {
  description: string;
  boundingPoly?: {
    vertices: { x: number; y: number }[];
  };
}

interface VisionFullTextAnnotation {
  pages: VisionPage[];
  text: string;
}

interface VisionPage {
  blocks: VisionBlock[];
  width: number;
  height: number;
}

interface VisionBlock {
  paragraphs: VisionParagraph[];
  boundingBox?: { vertices: { x: number; y: number }[] };
}

interface VisionParagraph {
  words: VisionWord[];
  boundingBox?: { vertices: { x: number; y: number }[] };
}

interface VisionWord {
  symbols: VisionSymbol[];
  boundingBox?: { vertices: { x: number; y: number }[] };
}

interface VisionSymbol {
  text: string;
  boundingBox?: { vertices: { x: number; y: number }[] };
}

interface VisionResponse {
  responses: {
    textAnnotations?: VisionTextAnnotation[];
    fullTextAnnotation?: VisionFullTextAnnotation;
    error?: { code: number; message: string };
  }[];
}

/**
 * Google Vision API로 OCR 수행
 * @returns OcrLine[] 또는 API 사용 불가 시 null
 */
export async function recognizeWithVision(
  imageDataUrl: string
): Promise<{ text: string; lines: OcrLine[]; imageWidth: number; imageHeight: number } | null> {
  const apiKey = process.env.NEXT_PUBLIC_GOOGLE_VISION_API_KEY;
  if (!apiKey) {
    console.log("[Vision] API 키 없음 → Tesseract fallback");
    return null;
  }

  // data URL → base64 추출
  const base64Match = imageDataUrl.match(/^data:image\/[^;]+;base64,(.+)$/);
  if (!base64Match) {
    console.error("[Vision] 유효하지 않은 이미지 데이터");
    return null;
  }
  const base64Image = base64Match[1];

  const url = `https://vision.googleapis.com/v1/images:annotate?key=${apiKey}`;

  const body = {
    requests: [
      {
        image: { content: base64Image },
        features: [{ type: "TEXT_DETECTION", maxResults: 50 }],
        imageContext: {
          languageHints: ["zh", "ja", "ko", "en", "th", "vi"],
        },
      },
    ],
  };

  console.log("[Vision] API 호출 시작...");
  const startTime = Date.now();

  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

  if (!response.ok) {
    const errText = await response.text();
    console.error(`[Vision] API 오류 (${response.status}):`, errText);
    return null;
  }

  const data: VisionResponse = await response.json();
  const elapsed = Date.now() - startTime;
  console.log(`[Vision] API 응답 완료 (${elapsed}ms)`);

  const result = data.responses[0];
  if (result.error) {
    console.error("[Vision] API 에러:", result.error.message);
    return null;
  }

  if (!result.textAnnotations || result.textAnnotations.length === 0) {
    console.log("[Vision] 텍스트 감지 없음");
    return { text: "", lines: [], imageWidth: 0, imageHeight: 0 };
  }

  // 첫 번째 annotation은 전체 텍스트
  const fullText = result.textAnnotations[0].description;
  console.log("[Vision] 인식된 전체 텍스트:", fullText);

  // 이미지 크기 추출
  const imgSize = await getImageSize(imageDataUrl);

  // 개별 annotation → 라인으로 그룹핑
  const lines = buildLinesFromAnnotations(
    result.textAnnotations.slice(1),
    result.fullTextAnnotation
  );

  console.log(`[Vision] ${lines.length}개 라인 감지`);
  lines.forEach((line, i) => {
    console.log(`[Vision] 라인${i}: "${line.text}" (신뢰도: ${Math.round(line.confidence)}%)`);
  });

  return {
    text: fullText,
    lines,
    imageWidth: imgSize.width,
    imageHeight: imgSize.height,
  };
}

/**
 * Vision API가 사용 가능한지 (API 키가 설정되어 있는지) 확인
 */
export function isVisionAvailable(): boolean {
  return !!process.env.NEXT_PUBLIC_GOOGLE_VISION_API_KEY;
}

// ─── 내부 헬퍼 ───

/**
 * Vision textAnnotations + fullTextAnnotation → OcrLine[] 변환
 */
function buildLinesFromAnnotations(
  annotations: VisionTextAnnotation[],
  fullTextAnnotation?: VisionFullTextAnnotation
): OcrLine[] {
  // fullTextAnnotation이 있으면 page/block/paragraph 구조 사용 (더 정확)
  if (fullTextAnnotation?.pages?.length) {
    return buildLinesFromFullText(fullTextAnnotation);
  }

  // fallback: textAnnotations를 Y좌표로 그룹핑
  return buildLinesFromTextAnnotations(annotations);
}

/**
 * fullTextAnnotation의 page→block→paragraph→word 구조에서 라인 추출
 */
function buildLinesFromFullText(fullText: VisionFullTextAnnotation): OcrLine[] {
  const lines: OcrLine[] = [];

  for (const page of fullText.pages) {
    for (const block of page.blocks) {
      for (const paragraph of block.paragraphs) {
        const words: OcrWord[] = [];
        let lineText = "";

        for (const word of paragraph.words) {
          const wordText = word.symbols.map((s) => s.text).join("");
          const bbox = verticesToBbox(word.boundingBox?.vertices);

          words.push({
            text: wordText,
            bbox,
            confidence: 95, // Vision API는 개별 word confidence를 반환하지 않음
          });

          lineText += (lineText ? " " : "") + wordText;
        }

        const paraBbox = verticesToBbox(paragraph.boundingBox?.vertices);

        lines.push({
          text: lineText,
          bbox: paraBbox,
          confidence: 95,
          words,
        });
      }
    }
  }

  return lines;
}

/**
 * textAnnotations를 Y좌표 기반으로 라인 그룹핑
 */
function buildLinesFromTextAnnotations(annotations: VisionTextAnnotation[]): OcrLine[] {
  if (annotations.length === 0) return [];

  // 각 annotation에 bbox 계산
  const items = annotations.map((a) => ({
    text: a.description,
    bbox: verticesToBbox(a.boundingPoly?.vertices),
  }));

  // Y 중심점 기준 정렬 후 라인 그룹핑
  items.sort((a, b) => {
    const ay = (a.bbox.y0 + a.bbox.y1) / 2;
    const by = (b.bbox.y0 + b.bbox.y1) / 2;
    return ay - by;
  });

  const lineGroups: (typeof items)[] = [];
  let currentGroup = [items[0]];
  const lineThreshold = 15; // Y좌표 차이가 15px 이내면 같은 라인

  for (let i = 1; i < items.length; i++) {
    const prevY = (currentGroup[0].bbox.y0 + currentGroup[0].bbox.y1) / 2;
    const currY = (items[i].bbox.y0 + items[i].bbox.y1) / 2;

    if (Math.abs(currY - prevY) <= lineThreshold) {
      currentGroup.push(items[i]);
    } else {
      lineGroups.push(currentGroup);
      currentGroup = [items[i]];
    }
  }
  lineGroups.push(currentGroup);

  // 각 그룹을 X 좌표 순서로 정렬 후 라인으로 변환
  return lineGroups.map((group) => {
    group.sort((a, b) => a.bbox.x0 - b.bbox.x0);

    const lineText = group.map((g) => g.text).join(" ");
    const lineBbox = {
      x0: Math.min(...group.map((g) => g.bbox.x0)),
      y0: Math.min(...group.map((g) => g.bbox.y0)),
      x1: Math.max(...group.map((g) => g.bbox.x1)),
      y1: Math.max(...group.map((g) => g.bbox.y1)),
    };

    const words: OcrWord[] = group.map((g) => ({
      text: g.text,
      bbox: g.bbox,
      confidence: 95,
    }));

    return {
      text: lineText,
      bbox: lineBbox,
      confidence: 95,
      words,
    };
  });
}

/**
 * Vision API vertices → {x0, y0, x1, y1} 변환
 */
function verticesToBbox(
  vertices?: { x: number; y: number }[]
): { x0: number; y0: number; x1: number; y1: number } {
  if (!vertices || vertices.length < 4) {
    return { x0: 0, y0: 0, x1: 0, y1: 0 };
  }
  return {
    x0: Math.min(vertices[0].x ?? 0, vertices[3].x ?? 0),
    y0: Math.min(vertices[0].y ?? 0, vertices[1].y ?? 0),
    x1: Math.max(vertices[1].x ?? 0, vertices[2].x ?? 0),
    y1: Math.max(vertices[2].y ?? 0, vertices[3].y ?? 0),
  };
}

function getImageSize(dataUrl: string): Promise<{ width: number; height: number }> {
  return new Promise((resolve) => {
    const img = new window.Image();
    img.onload = () => resolve({ width: img.naturalWidth, height: img.naturalHeight });
    img.onerror = () => resolve({ width: 1920, height: 1080 });
    img.src = dataUrl;
  });
}
