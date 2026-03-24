"use client";

import { useState, useCallback } from "react";
import { createWorker, Worker } from "tesseract.js";
import type { OcrResult, OcrLine, OcrWord } from "@/types";

interface UseOcrResult {
  recognize: (imageDataUrl: string) => Promise<OcrResult | null>;
  isProcessing: boolean;
  progress: number;
  error: string | null;
}

export function useOcr(): UseOcrResult {
  const [isProcessing, setIsProcessing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const recognize = useCallback(async (imageDataUrl: string): Promise<OcrResult | null> => {
    setIsProcessing(true);
    setProgress(0);
    setError(null);

    let worker: Worker | null = null;
    try {
      worker = await createWorker(
        ["eng", "kor", "jpn", "chi_sim"],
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

      // 이미지 크기 추출
      const imgSize = await getImageSize(imageDataUrl);

      // 라인별 bbox 데이터 추출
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

      return {
        text: result.data.text,
        lines,
        imageWidth: imgSize.width,
        imageHeight: imgSize.height,
      };
    } catch (err) {
      const message = err instanceof Error ? err.message : "OCR 처리 중 오류 발생";
      setError(message);
      return null;
    } finally {
      if (worker) {
        await worker.terminate();
      }
      setIsProcessing(false);
    }
  }, []);

  return { recognize, isProcessing, progress, error };
}

function getImageSize(dataUrl: string): Promise<{ width: number; height: number }> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve({ width: img.naturalWidth, height: img.naturalHeight });
    img.onerror = () => resolve({ width: 1920, height: 1080 });
    img.src = dataUrl;
  });
}
