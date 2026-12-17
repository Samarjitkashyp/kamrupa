import React, { useCallback, useEffect, useRef, useState } from 'react';
import { chatApi, postsApi, uploadMediaFile } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import type { ReactionType, StoryOut } from '../types';
import { timeAgo } from '../utils/format';
import { Avatar } from './Avatar';
import { CameraIcon, CloseIcon, REACTION_META, ReactionBadge } from './Icons';

type CropPreset = '9:16' | '1:1' | '4:5' | 'orig';
type TextEffect = 'classic' | 'bold' | 'neon' | 'outline';

const TEXT_COLORS = [
  { label: 'White', value: '#ffffff' },
  { label: 'Black', value: '#111827' },
  { label: 'Blue', value: '#1877f2' },
  { label: 'Pink', value: '#e1306c' },
  { label: 'Amber', value: '#f59e0b' },
  { label: 'Emerald', value: '#10b981' },
];

const TEXT_BGS = [
  { label: 'None', value: 'none' },
  { label: 'Dark Pill', value: 'rgba(17,24,39,0.75)' },
  { label: 'White Pill', value: 'rgba(255,255,255,0.9)' },
  { label: 'Blue Pill', value: '#1877f2' },
  { label: 'Pink Pill', value: '#e1306c' },
  { label: 'Amber Pill', value: '#f59e0b' },
];

const STORY_EMOJIS = [
  '🔥', '❤️', '😂', '😍', '✨', '🎉', '🙌', '💯',
  '🥰', '😎', '🥳', '👏', '🤩', '💫', '🌸', '⚡',
];

const VIDEO_EXT_RE = /\.(mp4|mov|webm|mkv|avi|m4v|3gp|ogv)(\?|#|$)/i;

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
  ctx.fill();
}

interface StoryStudioModalProps {
  open: boolean;
  onClose: () => void;
  onCreated: () => void;
}

export function StoryStudioModal({ open, onClose, onCreated }: StoryStudioModalProps) {
  const { showToast } = useToast();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const previewWrapRef = useRef<HTMLDivElement>(null);

  const [file, setFile] = useState<File | null>(null);
  const [isVideo, setIsVideo] = useState(false);
  const [objectUrl, setObjectUrl] = useState<string | null>(null);
  const [loadedImg, setLoadedImg] = useState<HTMLImageElement | null>(null);

  const [crop, setCrop] = useState<CropPreset>('9:16');
  const [rotation, setRotation] = useState(0);
  const [zoom, setZoom] = useState(1);

  const [overlayText, setOverlayText] = useState('');
  const [textEffect, setTextEffect] = useState<TextEffect>('classic');
  const [textColor, setTextColor] = useState('#ffffff');
  const [textBg, setTextBg] = useState('none');
  const [textPos, setTextPos] = useState({ x: 0.5, y: 0.78 });

  const [emoji, setEmoji] = useState('');
  const [emojiPos, setEmojiPos] = useState({ x: 0.5, y: 0.35 });

  const [dragging, setDragging] = useState<'text' | 'emoji' | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const resetEditor = useCallback(() => {
    setFile(null);
    setIsVideo(false);
    setLoadedImg(null);
    setObjectUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });
    setCrop('9:16');
    setRotation(0);
    setZoom(1);
    setOverlayText('');
    setTextEffect('classic');
    setTextColor('#ffffff');
    setTextBg('none');
    setTextPos({ x: 0.5, y: 0.78 });
    setEmoji('');
    setEmojiPos({ x: 0.5, y: 0.35 });
  }, []);

  useEffect(() => {
    return () => {
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [objectUrl]);

  const renderCanvas = useCallback(() => {
    if (isVideo || !loadedImg || !canvasRef.current) return;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const ratios: Record<Exclude<CropPreset, 'orig'>, [number, number]> = {
      '9:16': [540, 960],
      '1:1': [720, 720],
      '4:5': [640, 800],
    };

    const normRot = ((rotation % 360) + 360) % 360;
    const swapped = normRot === 90 || normRot === 270;

    let cw: number;
    let ch: number;
    if (crop === 'orig') {
      const iw = swapped ? loadedImg.height : loadedImg.width;
      const ih = swapped ? loadedImg.width : loadedImg.height;
      const scale = Math.min(900 / iw, 900 / ih, 1);
      cw = Math.max(1, Math.round(iw * scale));
      ch = Math.max(1, Math.round(ih * scale));
    } else {
      [cw, ch] = ratios[crop];
    }

    canvas.width = cw;
    canvas.height = ch;
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, cw, ch);

    ctx.save();
    ctx.translate(cw / 2, ch / 2);
    ctx.rotate((normRot * Math.PI) / 180);

    const targetW = swapped ? ch : cw;
    const targetH = swapped ? cw : ch;
    const baseScale = Math.max(targetW / loadedImg.width, targetH / loadedImg.height) * zoom;
    const dw = loadedImg.width * baseScale;
    const dh = loadedImg.height * baseScale;
    ctx.drawImage(loadedImg, -dw / 2, -dh / 2, dw, dh);
    ctx.restore();

    const trimmed = overlayText.trim();
    if (trimmed) {
      ctx.save();
      const fontSize = Math.round(cw * (textEffect === 'bold' ? 0.072 : 0.058));
      const weight = textEffect === 'bold' ? 900 : 700;
      ctx.font = `${weight} ${fontSize}px Inter, system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      const tx = textPos.x * cw;
      const ty = textPos.y * ch;

      if (textBg !== 'none') {
        const metrics = ctx.measureText(trimmed);
        const padX = Math.round(fontSize * 0.55);
        const padY = Math.round(fontSize * 0.35);
        const boxW = Math.min(metrics.width + padX * 2, cw - 24);
        const boxH = fontSize + padY * 2;
        ctx.fillStyle = textBg;
        drawRoundedRect(ctx, tx - boxW / 2, ty - boxH / 2, boxW, boxH, 14);
      }

      if (textEffect === 'neon') {
        ctx.shadowColor = textColor;
        ctx.shadowBlur = 22;
      } else if (textEffect !== 'outline') {
        ctx.shadowColor = 'rgba(0,0,0,0.65)';
        ctx.shadowBlur = 10;
      }

      if (textEffect === 'outline') {
        ctx.lineWidth = Math.max(3, Math.round(fontSize * 0.14));
        ctx.strokeStyle = '#000000';
        ctx.strokeText(trimmed, tx, ty, cw - 36);
      }

      ctx.fillStyle = textColor;
      ctx.fillText(trimmed, tx, ty, cw - 36);
      ctx.restore();
    }

    if (emoji) {
      ctx.save();
      const emojiSize = Math.round(cw * 0.15);
      ctx.font = `${emojiSize}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(emoji, emojiPos.x * cw, emojiPos.y * ch);
      ctx.restore();
    }
  }, [
    isVideo,
    loadedImg,
    crop,
    rotation,
    zoom,
    overlayText,
    textEffect,
    textColor,
    textBg,
    textPos,
    emoji,
    emojiPos,
  ]);

  useEffect(() => {
    renderCanvas();
  }, [renderCanvas]);

  if (!open) return null;

  const handleFileSelect = (selected: File | undefined) => {
    if (!selected) return;
    const videoFile = selected.type.startsWith('video/') || VIDEO_EXT_RE.test(selected.name);
    const nextUrl = URL.createObjectURL(selected);
    setObjectUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return nextUrl;
    });
    setFile(selected);
    setIsVideo(videoFile);
    setRotation(0);
    setZoom(1);

    if (videoFile) {
      setLoadedImg(null);
    } else {
      const img = new Image();
      img.onload = () => setLoadedImg(img);
      img.onerror = () => showToast('Could not load image preview', true);
      img.src = nextUrl;
    }
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!previewWrapRef.current) return;
    const rect = previewWrapRef.current.getBoundingClientRect();
    const nx = Math.min(0.95, Math.max(0.05, (e.clientX - rect.left) / rect.width));
    const ny = Math.min(0.95, Math.max(0.05, (e.clientY - rect.top) / rect.height));

    const hasText = Boolean(overlayText.trim());
    const hasEmoji = Boolean(emoji);
    if (!hasText && !hasEmoji) return;

    if (hasText && hasEmoji) {
      const dText = Math.hypot(nx - textPos.x, ny - textPos.y);
      const dEmoji = Math.hypot(nx - emojiPos.x, ny - emojiPos.y);
      setDragging(dEmoji < dText ? 'emoji' : 'text');
    } else if (hasEmoji) {
      setDragging('emoji');
    } else {
      setDragging('text');
    }
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragging || !previewWrapRef.current) return;
    const rect = previewWrapRef.current.getBoundingClientRect();
    const nx = Math.min(0.95, Math.max(0.05, (e.clientX - rect.left) / rect.width));
    const ny = Math.min(0.95, Math.max(0.05, (e.clientY - rect.top) / rect.height));
    if (dragging === 'text') {
      setTextPos({ x: nx, y: ny });
    } else {
      setEmojiPos({ x: nx, y: ny });
    }
  };

  const handlePointerUp = () => {
    setDragging(null);
  };

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file) {
      showToast('Please select a photo or video for your story', true);
      return;
    }
    setSubmitting(true);
    try {
      let uploadFile: File = file;
      if (!isVideo && canvasRef.current) {
        const blob = await new Promise<Blob | null>((resolve) =>
          canvasRef.current!.toBlob(resolve, 'image/png'),
        );
        if (!blob) throw new Error('Failed to render story image');
        uploadFile = new File([blob], 'story.png', { type: 'image/png' });
      }
      const uploaded = await uploadMediaFile(uploadFile);
      const trimmed = overlayText.trim();
      const finalCaption = isVideo && (trimmed || emoji)
        ? `${trimmed} ${emoji}`.trim()
        : null;

      await postsApi.createStory({
        media_url: uploaded.url,
        caption: finalCaption,
      });
      showToast('Story published for 24 hours');
      resetEditor();
      onCreated();
      onClose();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to publish story', true);
    } finally {
      setSubmitting(false);
    }
  };

  const handleClose = () => {
    resetEditor();
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-xs p-3 sm:p-6">
      <div className="w-full max-w-4xl bg-white rounded-2xl shadow-2xl border border-[#dddfe2] overflow-hidden flex flex-col max-h-[92vh]">
        <div className="px-5 py-3.5 flex items-center justify-between border-b border-[#e4e6eb]">
          <div>
            <h3 className="font-bold text-base text-[#050505]">Create Story</h3>
            <p className="text-xs text-[#65676b]">
              Upload photo or video, crop, rotate, zoom, add styled text &amp; emoji stickers
            </p>
          </div>
          <button
            type="button"
            onClick={handleClose}
            className="w-8 h-8 rounded-full bg-[#e4e6eb] hover:bg-[#d8dadf] text-[#606770] flex items-center justify-center"
          >
            <CloseIcon className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handlePublish} className="grid grid-cols-1 md:grid-cols-12 flex-1 overflow-y-auto">
          {/* Left Controls */}
          <div className="md:col-span-5 p-4 sm:p-5 border-b md:border-b-0 md:border-r border-[#e4e6eb] space-y-4 overflow-y-auto">
            <label className="flex flex-col items-center justify-center gap-1.5 p-4 rounded-xl border-2 border-dashed border-[#1877f2]/50 bg-[#f0f7ff] hover:bg-[#e7f3ff] cursor-pointer transition text-center">
              <input
                type="file"
                accept="image/*,video/*"
                className="hidden"
                onChange={(e) => {
                  handleFileSelect(e.target.files?.[0]);
                  e.target.value = '';
                }}
              />
              <CameraIcon className="w-6 h-6 text-[#1877f2]" />
              <div className="text-xs font-bold text-[#1877f2]">
                {file ? 'Change Photo or Video' : 'Choose Photo or Video'}
              </div>
              <div className="text-[11px] text-[#65676b]">PNG, JPG, WEBP, MP4, MOV</div>
            </label>

            {file && (
              <div className="space-y-4">
                {/* Crop & Rotate */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-[#050505] uppercase tracking-wide">
                      Crop &amp; Rotate
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setRotation((r) => (r - 90 + 360) % 360)}
                        className="px-2.5 py-1 rounded-md bg-[#f0f2f5] hover:bg-[#e4e6eb] text-xs font-semibold text-[#050505]"
                      >
                        -90°
                      </button>
                      <button
                        type="button"
                        onClick={() => setRotation((r) => (r + 90) % 360)}
                        className="px-2.5 py-1 rounded-md bg-[#f0f2f5] hover:bg-[#e4e6eb] text-xs font-semibold text-[#050505]"
                      >
                        +90°
                      </button>
                    </div>
                  </div>

                  {!isVideo && (
                    <div className="grid grid-cols-4 gap-1.5">
                      {(['9:16', '1:1', '4:5', 'orig'] as CropPreset[]).map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => setCrop(preset)}
                          className={`py-1.5 rounded-md text-xs font-semibold transition ${
                            crop === preset
                              ? 'bg-[#1877f2] text-white'
                              : 'bg-[#f0f2f5] text-[#050505] hover:bg-[#e4e6eb]'
                          }`}
                        >
                          {preset === 'orig' ? 'Orig' : preset}
                        </button>
                      ))}
                    </div>
                  )}

                  <div className="flex items-center gap-2 pt-1">
                    <span className="text-[11px] font-semibold text-[#65676b]">Zoom</span>
                    <input
                      type="range"
                      min="1"
                      max="2.5"
                      step="0.05"
                      value={zoom}
                      onChange={(e) => setZoom(parseFloat(e.target.value))}
                      className="flex-1 accent-[#1877f2]"
                    />
                    <span className="text-[11px] font-semibold text-[#65676b] w-8 text-right">
                      {zoom.toFixed(1)}x
                    </span>
                  </div>
                </div>

                {/* Text Overlay, Style, Color & Background */}
                <div className="space-y-2.5 pt-2 border-t border-[#e4e6eb]">
                  <span className="text-xs font-bold text-[#050505] uppercase tracking-wide block">
                    Add Text (Drag on Preview)
                  </span>
                  <input
                    type="text"
                    maxLength={80}
                    value={overlayText}
                    onChange={(e) => setOverlayText(e.target.value)}
                    placeholder="Type text on story..."
                    className="w-full px-3 py-2 rounded-lg bg-[#f0f2f5] text-xs text-[#050505] focus:outline-none focus:ring-1 focus:ring-[#1877f2]"
                  />

                  <div className="grid grid-cols-4 gap-1.5">
                    {(['classic', 'bold', 'neon', 'outline'] as TextEffect[]).map((eff) => (
                      <button
                        key={eff}
                        type="button"
                        onClick={() => setTextEffect(eff)}
                        className={`py-1 rounded-md text-[11px] font-semibold capitalize transition ${
                          textEffect === eff
                            ? 'bg-[#1877f2] text-white'
                            : 'bg-[#f0f2f5] text-[#050505] hover:bg-[#e4e6eb]'
                        }`}
                      >
                        {eff}
                      </button>
                    ))}
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold text-[#65676b]">Text Color</span>
                    <div className="flex items-center gap-1.5">
                      {TEXT_COLORS.map((c) => (
                        <button
                          key={c.value}
                          type="button"
                          onClick={() => setTextColor(c.value)}
                          style={{ backgroundColor: c.value }}
                          className={`w-5 h-5 rounded-full border transition ${
                            textColor === c.value
                              ? 'ring-2 ring-[#1877f2] ring-offset-1 border-slate-400'
                              : 'border-slate-300'
                          }`}
                          title={c.label}
                        />
                      ))}
                      <input
                        type="color"
                        value={textColor}
                        onChange={(e) => setTextColor(e.target.value)}
                        className="w-6 h-5 p-0 border-0 rounded cursor-pointer bg-transparent"
                        title="Custom text color"
                      />
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold text-[#65676b]">Text BG</span>
                    <div className="flex items-center gap-1.5">
                      {TEXT_BGS.map((bg) =>
                        bg.value === 'none' ? (
                          <button
                            key={bg.value}
                            type="button"
                            onClick={() => setTextBg('none')}
                            className={`px-1.5 h-5 rounded text-[10px] font-bold border ${
                              textBg === 'none'
                                ? 'bg-[#1877f2] text-white border-[#1877f2]'
                                : 'bg-[#f0f2f5] text-[#65676b] border-slate-300'
                            }`}
                            title="No Background"
                          >
                            None
                          </button>
                        ) : (
                          <button
                            key={bg.value}
                            type="button"
                            onClick={() => setTextBg(bg.value)}
                            style={{ backgroundColor: bg.value }}
                            className={`w-5 h-5 rounded border transition ${
                              textBg === bg.value
                                ? 'ring-2 ring-[#1877f2] ring-offset-1 border-slate-400'
                                : 'border-slate-300'
                            }`}
                            title={bg.label}
                          />
                        ),
                      )}
                    </div>
                  </div>
                </div>

                {/* Emoji Sticker Picker */}
                <div className="space-y-2 pt-2 border-t border-[#e4e6eb]">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-[#050505] uppercase tracking-wide">
                      Emoji Sticker (Drag on Preview)
                    </span>
                    {emoji && (
                      <button
                        type="button"
                        onClick={() => setEmoji('')}
                        className="text-[11px] font-semibold text-rose-600 hover:underline"
                      >
                        Clear
                      </button>
                    )}
                  </div>
                  <div className="grid grid-cols-8 gap-1 bg-[#f0f2f5] p-2 rounded-xl text-lg">
                    {STORY_EMOJIS.map((em) => (
                      <button
                        key={em}
                        type="button"
                        onClick={() => setEmoji(em)}
                        className={`hover:scale-125 transition rounded ${
                          emoji === em ? 'bg-white shadow-xs' : ''
                        }`}
                      >
                        {em}
                      </button>
                    ))}
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-2.5 rounded-lg ig-fb-grad text-white text-sm font-bold shadow-sm hover:opacity-95 disabled:opacity-50 transition"
                >
                  {submitting ? 'Sharing...' : 'Share to Story'}
                </button>
              </div>
            )}
          </div>

          {/* Right Live Preview */}
          <div className="md:col-span-7 bg-[#18191a] flex items-center justify-center p-4 min-h-[360px]">
            {!file ? (
              <div className="text-center text-white/60 space-y-2">
                <div className="w-14 h-14 rounded-full bg-white/10 flex items-center justify-center mx-auto">
                  <CameraIcon className="w-7 h-7" />
                </div>
                <div className="text-sm font-semibold">Story Preview</div>
                <div className="text-xs">Select a photo or video to start editing</div>
              </div>
            ) : (
              <div
                ref={previewWrapRef}
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                className="relative max-w-full max-h-[70vh] flex items-center justify-center select-none touch-none cursor-move overflow-hidden rounded-xl bg-black"
              >
                {isVideo && objectUrl ? (
                  <>
                    <video
                      src={objectUrl}
                      autoPlay
                      loop
                      muted
                      playsInline
                      style={{ transform: `rotate(${rotation}deg) scale(${zoom})` }}
                      className="max-h-[68vh] max-w-full object-contain pointer-events-none"
                    />
                    {overlayText.trim() && (
                      <div
                        style={{
                          left: `${textPos.x * 100}%`,
                          top: `${textPos.y * 100}%`,
                          color: textColor,
                          backgroundColor: textBg === 'none' ? 'transparent' : textBg,
                          fontWeight: textEffect === 'bold' ? 900 : 700,
                          textShadow:
                            textEffect === 'neon'
                              ? `0 0 12px ${textColor}, 0 0 24px ${textColor}`
                              : textEffect === 'outline'
                                ? '-1px -1px 0 #000, 1px -1px 0 #000, -1px 1px 0 #000, 1px 1px 0 #000'
                                : '0 2px 6px rgba(0,0,0,0.65)',
                        }}
                        className="absolute -translate-x-1/2 -translate-y-1/2 px-3 py-1 rounded-xl text-lg whitespace-nowrap pointer-events-none"
                      >
                        {overlayText.trim()}
                      </div>
                    )}
                    {emoji && (
                      <div
                        style={{
                          left: `${emojiPos.x * 100}%`,
                          top: `${emojiPos.y * 100}%`,
                        }}
                        className="absolute -translate-x-1/2 -translate-y-1/2 text-4xl pointer-events-none"
                      >
                        {emoji}
                      </div>
                    )}
                  </>
                ) : (
                  <canvas
                    ref={canvasRef}
                    className="max-h-[68vh] max-w-full w-auto h-auto rounded-xl shadow-lg"
                  />
                )}
              </div>
            )}
          </div>
        </form>
      </div>
    </div>
  );
}

interface StoryViewerModalProps {
  stories: StoryOut[];
  initialIndex: number | null;
  onClose: () => void;
  onUpdated: () => void;
}

export function StoryViewerModal({
  stories,
  initialIndex,
  onClose,
  onUpdated,
}: StoryViewerModalProps) {
  const { currentUser } = useAuth();
  const { showToast } = useToast();
  const [index, setIndex] = useState<number>(initialIndex ?? 0);
  const [replyText, setReplyText] = useState('');
  const [sending, setSending] = useState(false);

  useEffect(() => {
    if (initialIndex !== null) {
      setIndex(initialIndex);
    }
  }, [initialIndex]);

  if (initialIndex === null || stories.length === 0) return null;
  const story = stories[index] || stories[0];
  if (!story) return null;

  const isOwner = currentUser?.id === story.user_id;
  const isVideoStory = VIDEO_EXT_RE.test(story.media_url);

  const handleReact = async (type: ReactionType) => {
    try {
      await postsApi.reactToStory(story.id, type);
      showToast(`Reacted ${REACTION_META[type].label} to story`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Reaction failed', true);
    }
  };

  const handleToggleHighlight = async () => {
    try {
      const updated = await postsApi.toggleStoryHighlight(story.id);
      showToast(updated.is_highlighted ? 'Added to Highlights' : 'Removed from Highlights');
      onUpdated();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to update highlight', true);
    }
  };

  const handleReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!replyText.trim()) return;
    setSending(true);
    try {
      await chatApi.send({
        receiver_id: story.user_id,
        text: `Replied to story: ${replyText.trim()}`,
      });
      setReplyText('');
      showToast('Reply sent via Messenger');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Reply failed', true);
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-4">
      <button
        type="button"
        onClick={onClose}
        className="absolute top-4 right-4 w-10 h-10 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center"
      >
        <CloseIcon className="w-5 h-5" />
      </button>

      <div className="relative w-full max-w-sm h-[82vh] bg-black rounded-2xl overflow-hidden shadow-2xl flex flex-col">
        {/* Progress Bars */}
        <div className="absolute top-2 left-3 right-3 z-20 flex gap-1">
          {stories.map((s, i) => (
            <div key={s.id} className="h-1 flex-1 rounded-full bg-white/30 overflow-hidden">
              <div
                className={`h-full bg-white ${i <= index ? 'w-full' : 'w-0'}`}
              />
            </div>
          ))}
        </div>

        {/* Top Header */}
        <div className="absolute top-5 left-3 right-3 z-20 flex items-center justify-between text-white">
          <div className="flex items-center gap-2.5">
            <Avatar name={story.author_username || 'U'} sizeClass="w-9 h-9" />
            <div>
              <div className="text-sm font-semibold">@{story.author_username || 'user'}</div>
              <div className="text-[11px] text-white/75">{timeAgo(story.created_at)}</div>
            </div>
          </div>
          {isOwner && (
            <button
              type="button"
              onClick={() => void handleToggleHighlight()}
              className={`px-3 py-1 rounded-full text-xs font-semibold transition ${
                story.is_highlighted
                  ? 'bg-[#1877f2] text-white'
                  : 'bg-white/20 hover:bg-white/30 text-white'
              }`}
            >
              {story.is_highlighted ? 'Highlighted' : 'Highlight'}
            </button>
          )}
        </div>

        {/* Media */}
        <div className="flex-1 relative flex items-center justify-center bg-black overflow-hidden">
          {isVideoStory ? (
            <video
              key={story.id}
              src={story.media_url}
              autoPlay
              muted
              loop
              playsInline
              className="w-full h-full object-contain"
            />
          ) : (
            <img
              src={story.media_url}
              alt={story.caption || 'Story'}
              className="w-full h-full object-contain"
            />
          )}
          {index > 0 && (
            <button
              type="button"
              onClick={() => setIndex((i) => Math.max(0, i - 1))}
              className="absolute left-2 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-black/40 hover:bg-black/60 text-white flex items-center justify-center text-lg"
            >
              ‹
            </button>
          )}
          {index < stories.length - 1 && (
            <button
              type="button"
              onClick={() => setIndex((i) => Math.min(stories.length - 1, i + 1))}
              className="absolute right-2 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-black/40 hover:bg-black/60 text-white flex items-center justify-center text-lg"
            >
              ›
            </button>
          )}
        </div>

        {/* Bottom Caption, Reactions & Reply */}
        <div className="p-3 bg-gradient-to-t from-black/95 via-black/75 to-transparent space-y-2.5">
          {story.caption && (
            <p className="text-sm text-white text-center">{story.caption}</p>
          )}

          <div className="flex items-center justify-center gap-2">
            {(['like', 'love', 'haha', 'wow', 'sad', 'angry'] as ReactionType[]).map((rt) => (
              <button
                key={rt}
                type="button"
                onClick={() => void handleReact(rt)}
                className="hover:scale-125 transition"
                title={REACTION_META[rt].label}
              >
                <ReactionBadge type={rt} size={26} />
              </button>
            ))}
          </div>

          {!isOwner && (
            <form onSubmit={handleReply} className="flex items-center gap-2">
              <input
                type="text"
                value={replyText}
                onChange={(e) => setReplyText(e.target.value)}
                placeholder={`Reply to @${story.author_username || 'user'}...`}
                className="flex-1 px-3.5 py-2 rounded-full bg-white/15 border border-white/25 text-xs text-white placeholder-white/60 focus:outline-none"
              />
              <button
                type="submit"
                disabled={sending}
                className="px-3.5 py-2 rounded-full bg-[#1877f2] hover:bg-[#166fe5] text-white text-xs font-semibold"
              >
                Send
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
