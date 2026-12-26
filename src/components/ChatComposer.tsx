import React, { useRef, useState } from 'react';
import { ArrowUp, Compass, ImagePlus, Loader2, X } from 'lucide-react';
import type { AssistantMode, PendingImageAttachment } from '../types/nexus';

interface ChatComposerProps {
  value: string;
  onChange: (next: string) => void;
  mode: AssistantMode;
  onToggleMode: () => void;
  pendingImage: PendingImageAttachment | null;
  onPickImage: (file: File) => void;
  onRemoveImage: () => void;
  onSend: () => void;
  isLoading: boolean;
  isPreparingImage: boolean;
  disabled?: boolean;
}

export const ChatComposer: React.FC<ChatComposerProps> = ({
  value,
  onChange,
  mode,
  onToggleMode,
  pendingImage,
  onPickImage,
  onRemoveImage,
  onSend,
  isLoading,
  isPreparingImage,
  disabled = false,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const [focused, setFocused] = useState(false);

  const canSend = (value.trim().length > 0 || Boolean(pendingImage)) && !isLoading && !isPreparingImage && !disabled;

  const handleTextareaChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    onChange(e.target.value);
    const el = e.target;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 140)}px`;
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      if (window.innerWidth >= 768) {
        e.preventDefault();
        if (canSend) {
          onSend();
          if (textareaRef.current) {
            textareaRef.current.style.height = 'auto';
          }
        }
      }
    }
  };

  const handleSendClick = () => {
    if (!canSend) return;
    onSend();
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      onPickImage(file);
    }
    e.target.value = '';
  };

  const placeholder =
    mode === 'smartsolve'
      ? 'Descreva o problema para análise em 7 etapas...'
      : pendingImage
        ? 'Pergunte algo sobre a imagem anexada...'
        : 'Escreva sua pergunta...';

  return (
    <div className="shrink-0 bg-[#050507]/95 backdrop-blur-md border-t border-white/[0.08] px-3 sm:px-6 pt-2.5 pb-3 pb-safe">
      <div className="mx-auto w-full max-w-3xl space-y-2">
        {pendingImage && (
          <div className="flex items-center gap-3 rounded-xl bg-[#0F0F14] border border-[#8B5CF6]/30 p-2">
            <img
              src={pendingImage.previewUrl}
              alt={pendingImage.name}
              referrerPolicy="no-referrer"
              className="h-12 w-12 rounded-lg object-cover shrink-0 border border-white/10"
            />
            <div className="min-w-0 flex-1">
              <p className="text-xs font-medium text-[#F8FAFC] truncate">{pendingImage.name}</p>
              <p className="text-[11px] text-[#9CA3AF] tabular-nums">
                Nexus Vision · {pendingImage.width}×{pendingImage.height} ·{' '}
                {Math.max(1, Math.round(pendingImage.sizeBytes / 1024))} KB
              </p>
            </div>
            <button
              type="button"
              onClick={onRemoveImage}
              aria-label="Remover imagem anexada"
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-[#9CA3AF] hover:text-white hover:bg-white/[0.08] transition-colors shrink-0"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        <div
          className={`rounded-2xl bg-[#0F0F14] border transition-colors ${
            mode === 'smartsolve'
              ? 'border-[#8B5CF6]/60'
              : focused
                ? 'border-[#7C3AED]/55'
                : 'border-white/[0.1]'
          }`}
        >
          <textarea
            ref={textareaRef}
            rows={1}
            value={value}
            onChange={handleTextareaChange}
            onKeyDown={handleKeyDown}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            placeholder={placeholder}
            disabled={isLoading || disabled}
            aria-label="Escreva sua pergunta"
            className="w-full resize-none bg-transparent px-4 pt-3 pb-1.5 text-[15px] text-[#F8FAFC] placeholder:text-[#6B7280] focus:outline-none leading-relaxed max-h-[140px] disabled:opacity-60"
          />

          <div className="flex items-center justify-between gap-2 px-2 pb-2 pt-0.5">
            <div className="flex items-center gap-1.5">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handleFileChange}
                className="sr-only"
                aria-label="Selecionar imagem para Nexus Vision"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={isLoading || isPreparingImage || disabled}
                title="Anexar imagem (Nexus Vision)"
                aria-label="Anexar imagem"
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#CBD5E1] hover:text-white hover:bg-white/[0.08] transition-colors disabled:opacity-40"
              >
                {isPreparingImage ? (
                  <Loader2 className="h-5 w-5 animate-spin text-[#A78BFA]" />
                ) : (
                  <ImagePlus className="h-5 w-5" />
                )}
              </button>

              <button
                type="button"
                onClick={onToggleMode}
                disabled={isLoading || disabled}
                aria-pressed={mode === 'smartsolve'}
                className={`min-h-[40px] px-3 rounded-xl inline-flex items-center gap-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  mode === 'smartsolve'
                    ? 'bg-[#7C3AED] text-white hover:bg-[#8B5CF6]'
                    : 'bg-white/[0.05] text-[#CBD5E1] hover:text-white hover:bg-white/[0.1]'
                } disabled:opacity-40`}
              >
                <Compass className="h-4 w-4 shrink-0" />
                <span>SmartSolve</span>
              </button>
            </div>

            <button
              type="button"
              onClick={handleSendClick}
              disabled={!canSend}
              aria-label="Enviar mensagem"
              className={`min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl transition-all shrink-0 ${
                canSend
                  ? 'bg-[#7C3AED] text-white hover:bg-[#8B5CF6] active:scale-[0.97]'
                  : 'bg-white/[0.06] text-[#6B7280] cursor-not-allowed'
              }`}
            >
              {isLoading ? (
                <Loader2 className="h-5 w-5 animate-spin" />
              ) : (
                <ArrowUp className="h-5 w-5" />
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
