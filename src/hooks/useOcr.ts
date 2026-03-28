"use client";

import { useState, useCallback } from "react";
import { createWorker, Worker } from "tesseract.js";
import type { OcrResult, OcrLine, OcrWord } from "@/types";
import { getOcrLanguages } from "@/lib/ocrLanguages";
import { recognizeWithVision, isVisionAvailable } from "@/lib/visionApi";

interface UseOcrResult {
  recognize: (imageDataUrl: string, detectCurrency?: string) => Promise<OcrResult | null>;
  isProcessing: boolean;
  progress: number;
  error: string | null;
  ocrEngine: "vision" | "tesseract" | null;
}

export function useOcr(): UseOcrResult {
  const [isProcessing, setIsProcessing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [ocrEngine, setOcrEngine] = useState<"vision" | "tesseract" | null>(null);

  const recognize = useCallback(async (imageDataUrl: string, detectCurrency?: string): Promise<OcrResult | null> => {
    setIsProcessing(true);
    setProgress(0);
    setError(null);
    setOcrEngine(null);

    try {
      // 1차: Google Cloud Vision API 시도
      if (isVisionAvailable()) {
        try {
          setProgress(30);
          console.log("[OCR] Google Vision API 시도...");
          const visionResult = await recognizeWithVision(imageDataUrl);

          if (visionResult) {
            setProgress(100);
            setOcrEngine("vision");
            console.log("[OCR] ✓ Vision API 성공");
            return visionResult;
          }
        } catch (err) {
          console.warn("[OCR] Vision API 실패, Tesseract fallback:", err);
        }
      }

      // 2차: Tesseract.js fallback
      console.log("[OCR] Tesseract.js fallback 사용");
      return await recognizeWithTesseract(imageDataUrl, detectCurrency, setProgress, setOcrEngine);
    } catch (err) {
      const message = err instanceof Error ? err.message : "OCR 처리 중 오류 발생";
      setError(message);
      return null;
    } finally {
      setIsProcessing(false);
    }
  }, []);

  return { recognize, isProcessing, progress, error, ocrEngine };
}

/**
 * Tesseract.js를 사용한 OCR (기존 로직)
 */
async function recognizeWithTesseract(
  imageDataUrl: string,
  detectCurrency: string | undefined,
  setProgress: (p: number) => void,
  setOcrEngine: (e: "vision" | "tesseract" | null) => void,
): Promise<OcrResult | null> {
  let worker: Worker | null = null;
  try {
    const langs = detectCurrency ? getOcrLanguages(detectCurrency) : ["eng"];
    console.log(`[OCR/Tesseract] 통화: ${detectCurrency || 'N/A'} → 언어: ${langs.join('+')}`);

    worker = await createWorker(
      langs,
      undefined,
      {
        logger: (info) => {
          if (info.status === "recognizing text") {
            setProgress(Math.round(info.progress * 100));
          }
        },
      }
    );

    const result = await worker.recognize(imageDataUrl);

    console.log('[OCR/Tesseract] 인식된 전체 텍스트:', result.data.text);
    console.log('[OCR/Tesseract] 라인 수:', result.data.lines?.length ?? 0);
    (result.data.lines || []).forEach((line: { text: string; confidence: number }, i: number) => {
      console.log(`[OCR/Tesseract] 라인${i}: "${line.text.trim()}" (신뢰도: ${Math.round(line.confidence)}%)`);
    });

    const imgSize = await getImageSize(imageDataUrl);

    const lines: OcrLine[] = (result.data.lines || []).map((line: { text: string; bbox: { x0: number; y0: number; x1: number; y1: number }; confidence: number; words: { text: string; bbox: { x0: number; y0: number; x1: number; y1: number }; confidence: number }[] }) => ({
      text: line.text.trim(),
      bbox: {
        x0: line.bbox.x0,
        y0: line.bbox.y0,
        x1: line.bbox.x1,
        y1: line.bbox.y1,
      },
      confidence: line.confidence,
      words: (line.words || []).map((word: { text: string; bbox: { x0: number; y0: number; x1: number; y1: number }; confidence: number }) => ({
        text: word.text,
        bbox: {
          x0: word.bbox.x0,
          y0: word.bbox.y0,
          x1: word.bbox.x1,
          y1: word.bbox.y1,
        },
        confidence: word.confidence,
      })),
    }));

    setOcrEngine("tesseract");
    console.log("[OCR] ✓ Tesseract 성공");

    return {
      text: result.data.text,
      lines,
      imageWidth: imgSize.width,
      imageHeight: imgSize.height,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : "OCR 처리 중 오류 발생";
    throw new Error(message);
  } finally {
    if (worker) {
      await worker.terminate();
    }
  }
}

function getImageSize(dataUrl: string): Promise<{ width: number; height: number }> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve({ width: img.naturalWidth, height: img.naturalHeight });
    img.onerror = () => resolve({ width: 1920, height: 1080 });
    img.src = dataUrl;
  });
}
