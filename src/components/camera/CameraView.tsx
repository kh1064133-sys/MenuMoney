"use client";

import { useRef, useState, useCallback } from "react";

interface CameraViewProps {
  onCapture: (imageDataUrl: string) => void;
}

export default function CameraView({ onCapture }: CameraViewProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isStreaming, setIsStreaming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const startCamera = useCallback(async () => {
    try {
      setError(null);
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: "environment", // 후면 카메라 우선
          width: { ideal: 1920 },
          height: { ideal: 1080 },
        },
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
        setIsStreaming(true);
      }
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "카메라를 시작할 수 없습니다";
      if (message.includes("NotAllowed") || message.includes("Permission")) {
        setError("카메라 권한이 필요합니다. 브라우저 설정에서 허용해주세요.");
      } else {
        setError(`카메라 오류: ${message}`);
      }
    }
  }, []);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setIsStreaming(false);
  }, []);

  const capture = useCallback(() => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas) return;

    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    ctx.drawImage(video, 0, 0);
    const dataUrl = canvas.toDataURL("image/jpeg", 0.85);
    onCapture(dataUrl);
    stopCamera();
  }, [onCapture, stopCamera]);

  const handleGallerySelect = useCallback(() => {
    fileInputRef.current?.click();
  }, []);

  const handleFileChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (!file) return;

      // 이미지 파일만 허용
      if (!file.type.startsWith("image/")) {
        setError("이미지 파일만 선택할 수 있습니다.");
        return;
      }

      const reader = new FileReader();
      reader.onload = () => {
        const dataUrl = reader.result as string;
        onCapture(dataUrl);
      };
      reader.onerror = () => {
        setError("파일을 읽는 중 오류가 발생했습니다.");
      };
      reader.readAsDataURL(file);

      // 같은 파일 다시 선택 가능하도록 초기화
      e.target.value = "";
    },
    [onCapture]
  );

  return (
    <div className="flex flex-col items-center gap-4">
      {error && (
        <div className="w-full p-3 bg-red-50 text-red-700 rounded-lg text-sm">
          {error}
        </div>
      )}

      <div className="relative w-full aspect-[3/4] bg-gray-900 rounded-xl overflow-hidden">
        {!isStreaming && !error && (
          <div className="absolute inset-0 flex flex-col items-center justify-center text-white gap-3">
            <svg
              xmlns="http://www.w3.org/2000/svg"
              width="64"
              height="64"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="opacity-50"
            >
              <path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z" />
              <circle cx="12" cy="13" r="3" />
            </svg>
            <p className="text-sm opacity-70">
              메뉴판이나 가격표를 촬영하세요
            </p>
          </div>
        )}

        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          className={`w-full h-full object-cover ${isStreaming ? "" : "hidden"}`}
        />

        {/* 촬영 안내 프레임 */}
        {isStreaming && (
          <div className="absolute inset-4 border-2 border-white/40 rounded-lg pointer-events-none">
            <div className="absolute top-0 left-0 w-6 h-6 border-t-2 border-l-2 border-white rounded-tl-lg" />
            <div className="absolute top-0 right-0 w-6 h-6 border-t-2 border-r-2 border-white rounded-tr-lg" />
            <div className="absolute bottom-0 left-0 w-6 h-6 border-b-2 border-l-2 border-white rounded-bl-lg" />
            <div className="absolute bottom-0 right-0 w-6 h-6 border-b-2 border-r-2 border-white rounded-br-lg" />
          </div>
        )}
      </div>

      <canvas ref={canvasRef} className="hidden" />

      {/* 갤러리 파일 입력 (숨김) */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        onChange={handleFileChange}
        className="hidden"
      />

      <div className="flex gap-3 w-full">
        {!isStreaming ? (
          <>
            <button
              onClick={startCamera}
              className="flex-1 py-3 px-6 bg-blue-600 text-white rounded-xl font-medium text-base
                         hover:bg-blue-700 active:bg-blue-800 transition-colors
                         flex items-center justify-center gap-2"
            >
              <svg
                xmlns="http://www.w3.org/2000/svg"
                width="20"
                height="20"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z" />
                <circle cx="12" cy="13" r="3" />
              </svg>
              카메라
            </button>
            <button
              onClick={handleGallerySelect}
              className="flex-1 py-3 px-6 bg-purple-600 text-white rounded-xl font-medium text-base
                         hover:bg-purple-700 active:bg-purple-800 transition-colors
                         flex items-center justify-center gap-2"
            >
              <svg
                xmlns="http://www.w3.org/2000/svg"
                width="20"
                height="20"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <rect width="18" height="18" x="3" y="3" rx="2" ry="2" />
                <circle cx="9" cy="9" r="2" />
                <path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21" />
              </svg>
              갤러리
            </button>
          </>
        ) : (
          <>
            <button
              onClick={capture}
              className="flex-1 py-3 px-6 bg-green-600 text-white rounded-xl font-medium text-base
                         hover:bg-green-700 active:bg-green-800 transition-colors
                         flex items-center justify-center gap-2"
            >
              📸 촬영
            </button>
            <button
              onClick={stopCamera}
              className="py-3 px-4 bg-gray-600 text-white rounded-xl font-medium
                         hover:bg-gray-700 active:bg-gray-800 transition-colors"
            >
              ✕
            </button>
          </>
        )}
      </div>
    </div>
  );
}
