import { X } from "lucide-react";

type MediaLightboxProps = {
  url: string;
  filename?: string;
  mimeType?: string | null;
  onClose: () => void;
};

function kind(url: string, mimeType?: string | null, filename?: string) {
  const mime = (mimeType || "").toLowerCase();
  const name = `${filename || ""} ${url}`.toLowerCase();
  if (mime.startsWith("image/") || /\.(png|jpe?g|gif|webp|bmp)(\?|$)/.test(name)) return "image";
  if (mime.startsWith("video/") || /\.(mp4|webm|ogg|mov)(\?|$)/.test(name)) return "video";
  if (mime.startsWith("audio/") || /\.(mp3|m4a|aac|wav|ogg)(\?|$)/.test(name)) return "audio";
  if (mime.includes("pdf") || /\.pdf(\?|$)/.test(name)) return "pdf";
  return "file";
}

export function MediaLightbox({ url, filename, mimeType, onClose }: MediaLightboxProps) {
  const mediaKind = kind(url, mimeType, filename);
  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-black/90 text-white">
      <div className="flex items-center justify-between px-4 py-3">
        <p className="truncate text-sm font-medium">{filename || "Media"}</p>
        <button
          type="button"
          className="rounded-full p-2 hover:bg-white/10"
          onClick={onClose}
          aria-label="Close media"
        >
          <X className="h-5 w-5" />
        </button>
      </div>
      <div className="flex min-h-0 flex-1 items-center justify-center p-4">
        {mediaKind === "image" ? (
          <img src={url} alt={filename || "Image"} className="max-h-full max-w-full object-contain" />
        ) : null}
        {mediaKind === "video" ? (
          <video src={url} controls autoPlay className="max-h-full max-w-full" />
        ) : null}
        {mediaKind === "audio" ? <audio src={url} controls autoPlay className="w-full max-w-lg" /> : null}
        {mediaKind === "pdf" || mediaKind === "file" ? (
          <iframe title={filename || "Document"} src={url} className="h-full w-full rounded-xl bg-white" />
        ) : null}
      </div>
    </div>
  );
}
