"use client";

interface ImagePreviewProps {
  imageDataUrl: string;
  onRetake: () => void;
}

export default function ImagePreview({ imageDataUrl, onRetake }: ImagePreviewProps) {
  return (
    <div className="relative w-full rounded-xl overflow-hidden border border-gray-200">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={imageDataUrl}
        alt="촬영된 이미지"
        className="w-full h-auto"
      />
      <button
        onClick={onRetake}
        className="absolute top-3 right-3 bg-black/50 text-white px-3 py-1.5 rounded-lg
                   text-sm font-medium hover:bg-black/70 transition-colors"
      >
        다시 촬영
      </button>
    </div>
  );
}
