import React, { useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { AlertCircle, Check, Copy, Image as ImageIcon, RotateCcw } from 'lucide-react';
import type { NexusMessage } from '../types/nexus';
import { SmartSolveCards } from './SmartSolveCards';

interface MessageBubbleProps {
  message: NexusMessage;
  onRetry?: (message: NexusMessage) => void;
}

function formatTime(ms: number): string {
  try {
    return new Intl.DateTimeFormat('pt-BR', {
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(ms));
  } catch {
    return '';
  }
}

export const MessageBubble: React.FC<MessageBubbleProps> = ({ message, onRetry }) => {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(message.content);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // clipboard indisponível
    }
  };

  if (message.role === 'user') {
    return (
      <div className="flex justify-end">
        <div className="max-w-[88%] sm:max-w-[78%] space-y-2">
          <div className="rounded-2xl rounded-tr-md bg-[#16161E] border border-white/[0.09] px-4 py-3 text-[15px] leading-relaxed text-[#F8FAFC]">
            {message.localPreviewUrl ? (
              <div className="mb-2.5 overflow-hidden rounded-xl border border-white/10 bg-[#050507]">
                <img
                  src={message.localPreviewUrl}
                  alt={message.attachmentMeta?.name || 'Imagem anexada'}
                  referrerPolicy="no-referrer"
                  className="max-h-64 w-auto object-contain mx-auto"
                />
              </div>
            ) : message.attachmentMeta ? (
              <div className="mb-2 flex items-center gap-2 text-xs text-[#A78BFA]">
                <ImageIcon className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">
                  Nexus Vision · {message.attachmentMeta.name}
                </span>
              </div>
            ) : null}

            {message.content ? (
              <p className="whitespace-pre-wrap break-words">{message.content}</p>
            ) : (
              <p className="text-sm text-[#9CA3AF] italic">Analisar imagem anexada</p>
            )}
          </div>
          <div className="flex items-center justify-end gap-2 text-[11px] text-[#6B7280] tabular-nums pr-1">
            {message.mode === 'smartsolve' && (
              <>
                <span className="text-[#A78BFA]">SmartSolve</span>
                <span aria-hidden="true">·</span>
              </>
            )}
            <span>{formatTime(message.createdAt)}</span>
          </div>
        </div>
      </div>
    );
  }

  if (message.isError) {
    return (
      <div className="flex justify-start">
        <div className="w-full max-w-[92%] sm:max-w-[84%] rounded-2xl bg-rose-950/35 border border-rose-500/30 p-4 space-y-3">
          <div className="flex items-start gap-2.5 text-rose-200 text-sm leading-relaxed">
            <AlertCircle className="h-4 w-4 text-rose-400 mt-0.5 shrink-0" />
            <span>{message.content}</span>
          </div>
          {onRetry && (
            <button
              type="button"
              onClick={() => onRetry(message)}
              className="inline-flex items-center gap-2 min-h-[38px] px-3.5 py-1.5 rounded-xl bg-white/[0.08] hover:bg-white/[0.14] text-white text-xs font-medium transition-colors"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Tentar novamente
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="flex justify-start">
      <div className="w-full max-w-[96%] sm:max-w-[92%] space-y-2">
        <div className="flex items-center gap-2 text-xs text-[#9CA3AF]">
          <span
            className="font-semibold text-[#F8FAFC]"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            NEXUS AI
          </span>
          <span aria-hidden="true">·</span>
          <span>{message.mode === 'smartsolve' ? 'SmartSolve' : 'Resposta'}</span>
          <span aria-hidden="true">·</span>
          <span className="tabular-nums">{formatTime(message.createdAt)}</span>
        </div>

        {message.smartSolve ? (
          <SmartSolveCards data={message.smartSolve} />
        ) : (
          <div className="rounded-2xl rounded-tl-md bg-[#0F0F14] border border-white/[0.07] px-4 py-3.5">
            <div className="nexus-prose break-words">
              <ReactMarkdown remarkPlugins={[remarkGfm]}>{message.content}</ReactMarkdown>
            </div>
            <div className="mt-3 pt-2.5 border-t border-white/[0.06] flex items-center justify-end">
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex items-center gap-1.5 min-h-[32px] px-2.5 py-1 rounded-lg text-xs font-medium text-[#9CA3AF] hover:text-white hover:bg-white/[0.06] transition-colors"
              >
                {copied ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-[#A78BFA]" />
                    Copiado
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    Copiar
                  </>
                )}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
