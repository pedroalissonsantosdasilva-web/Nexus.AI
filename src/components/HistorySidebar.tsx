import React, { useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  Download,
  LogIn,
  LogOut,
  MessageSquarePlus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import type { NexusConversation } from '../types/nexus';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { NexusLogo } from './NexusLogo';

interface HistorySidebarProps {
  isOpen: boolean;
  onClose: () => void;
  conversations: NexusConversation[];
  activeConversationId: string | null;
  onSelectConversation: (conversation: NexusConversation) => void;
  onNewConversation: () => void;
  onDeleteConversation: (conversationId: string) => Promise<void>;
  isLoadingHistory: boolean;
  user: User | null;
  authReady: boolean;
  authBusy: boolean;
  onSignIn: () => void;
  onSignOut: () => void;
}

function formatRelativeDate(ms: number): string {
  const diff = Date.now() - ms;
  const minutes = Math.floor(diff / 60_000);
  if (minutes < 1) return 'agora';
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} h`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days} d`;
  try {
    return new Intl.DateTimeFormat('pt-BR', {
      day: '2-digit',
      month: 'short',
    }).format(new Date(ms));
  } catch {
    return '';
  }
}

export const HistorySidebar: React.FC<HistorySidebarProps> = ({
  isOpen,
  onClose,
  conversations,
  activeConversationId,
  onSelectConversation,
  onNewConversation,
  onDeleteConversation,
  isLoadingHistory,
  user,
  authReady,
  authBusy,
  onSignIn,
  onSignOut,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);
  const [showIOSGuide, setShowIOSGuide] = useState(false);
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();

  const filteredConversations = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return conversations;
    return conversations.filter(
      (c) =>
        c.title.toLowerCase().includes(q) || c.lastMessagePreview.toLowerCase().includes(q),
    );
  }, [conversations, searchQuery]);

  const handleDeleteClick = async (conversationId: string) => {
    if (pendingDeleteId !== conversationId) {
      setPendingDeleteId(conversationId);
      return;
    }
    setPendingDeleteId(null);
    await onDeleteConversation(conversationId);
  };

  const sidebarContent = (
    <div className="flex h-full flex-col bg-[#09090D] border-r border-white/[0.08]">
      {/* Topo da barra lateral */}
      <div className="flex items-center justify-between gap-2 px-4 h-14 border-b border-white/[0.06] shrink-0">
        <NexusLogo size="sm" showVersion />
        <button
          type="button"
          onClick={onClose}
          aria-label="Fechar histórico"
          className="lg:hidden min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#9CA3AF] hover:text-white hover:bg-white/[0.08] transition-colors"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Botão nova conversa + busca */}
      <div className="p-3 space-y-2.5 shrink-0">
        <button
          type="button"
          onClick={() => {
            onNewConversation();
            onClose();
          }}
          className="w-full min-h-[44px] px-4 rounded-xl bg-[#7C3AED] hover:bg-[#8B5CF6] text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors"
        >
          <MessageSquarePlus className="h-4 w-4" />
          <span>Nova conversa</span>
        </button>

        <div className="relative">
          <Search className="h-4 w-4 text-[#6B7280] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Buscar no histórico..."
            aria-label="Buscar conversas no histórico"
            className="w-full min-h-[40px] pl-9 pr-3 rounded-xl bg-[#0F0F14] border border-white/[0.08] text-sm text-[#F8FAFC] placeholder:text-[#6B7280] focus:outline-none focus:border-[#7C3AED]/60"
          />
        </div>
      </div>

      {/* Lista de conversas */}
      <div className="flex-1 overflow-y-auto px-2 pb-3 space-y-1">
        <div className="px-2.5 pt-1 pb-1.5 flex items-center justify-between text-xs text-[#6B7280]">
          <span>Histórico</span>
          <span className="tabular-nums">
            {user ? 'Nuvem' : 'Sessão local'}
          </span>
        </div>

        {isLoadingHistory ? (
          <div className="space-y-2 px-2 py-2">
            {[1, 2, 3].map((item) => (
              <div key={item} className="h-14 rounded-xl bg-white/[0.04] animate-pulse" />
            ))}
          </div>
        ) : filteredConversations.length === 0 ? (
          <div className="px-3 py-8 text-center space-y-1.5">
            <p className="text-sm text-[#9CA3AF]">
              {searchQuery.trim()
                ? 'Nenhuma conversa encontrada.'
                : 'Suas conversas aparecerão aqui.'}
            </p>
            {!user && !searchQuery.trim() && (
              <p className="text-xs text-[#6B7280] leading-relaxed">
                Entre com sua conta Google abaixo para salvar e retomar em qualquer dispositivo.
              </p>
            )}
          </div>
        ) : (
          filteredConversations.map((conv) => {
            const isActive = conv.id === activeConversationId;
            const isConfirming = pendingDeleteId === conv.id;
            const metaParts: string[] = [];
            if (conv.mode === 'smartsolve') metaParts.push('SmartSolve');
            if (conv.hasImages) metaParts.push('Vision');
            metaParts.push(formatRelativeDate(conv.updatedAt));

            return (
              <div
                key={conv.id}
                className={`group flex items-center gap-1 rounded-xl transition-colors ${
                  isActive
                    ? 'bg-[#7C3AED]/[0.16] border border-[#8B5CF6]/35'
                    : 'border border-transparent hover:bg-white/[0.04]'
                }`}
              >
                <button
                  type="button"
                  onClick={() => {
                    setPendingDeleteId(null);
                    onSelectConversation(conv);
                    onClose();
                  }}
                  className="flex-1 min-w-0 min-h-[56px] px-3 py-2 text-left"
                >
                  <p className="text-sm font-medium text-[#F8FAFC] truncate">{conv.title}</p>
                  <p className="text-[11px] text-[#9CA3AF] mt-0.5 truncate tabular-nums">
                    {metaParts.join(' · ')}
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => void handleDeleteClick(conv.id)}
                  onBlur={() => {
                    if (isConfirming) setPendingDeleteId(null);
                  }}
                  aria-label={isConfirming ? 'Confirmar exclusão' : 'Excluir conversa'}
                  title={isConfirming ? 'Toque novamente para confirmar' : 'Excluir conversa'}
                  className={`min-h-[40px] min-w-[40px] mr-1 flex items-center justify-center rounded-lg text-xs font-medium transition-colors shrink-0 ${
                    isConfirming
                      ? 'bg-rose-600/90 text-white px-2'
                      : 'text-[#6B7280] hover:text-rose-400 hover:bg-white/[0.06] opacity-100 lg:opacity-0 lg:group-hover:opacity-100 focus:opacity-100'
                  }`}
                >
                  {isConfirming ? 'Excluir' : <Trash2 className="h-4 w-4" />}
                </button>
              </div>
            );
          })
        )}
      </div>

      {/* Rodapé: Instalar PWA + Conta Google */}
      <div className="p-3 border-t border-white/[0.08] space-y-2.5 shrink-0 pb-safe">
        {!isInstalled && (isInstallable || isIOS) && (
          <button
            type="button"
            onClick={() => {
              if (isInstallable) {
                void install();
              } else if (isIOS) {
                setShowIOSGuide(true);
              }
            }}
            className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#0F0F14] hover:bg-[#16161E] border border-[#8B5CF6]/35 text-[#DDD6FE] text-xs font-semibold flex items-center justify-center gap-2 transition-colors"
          >
            <Download className="h-4 w-4 text-[#A78BFA]" />
            <span>{isIOS ? 'Instalar no iPhone / iPad' : 'Instalar aplicativo Android'}</span>
          </button>
        )}

        {authReady && user ? (
          <div className="flex items-center gap-2.5 rounded-xl bg-[#0F0F14] border border-white/[0.08] p-2.5">
            {user.photoURL ? (
              <img
                src={user.photoURL}
                alt={user.displayName || 'Conta Google'}
                referrerPolicy="no-referrer"
                className="h-9 w-9 rounded-full object-cover shrink-0 border border-white/10"
              />
            ) : (
              <div className="h-9 w-9 rounded-full bg-[#7C3AED]/25 text-[#DDD6FE] flex items-center justify-center text-sm font-semibold shrink-0">
                {(user.displayName || user.email || 'U').charAt(0).toUpperCase()}
              </div>
            )}
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold text-[#F8FAFC] truncate">
                {user.displayName || 'Usuário'}
              </p>
              <p className="text-[11px] text-[#9CA3AF] truncate">{user.email}</p>
            </div>
            <button
              type="button"
              onClick={onSignOut}
              disabled={authBusy}
              aria-label="Sair da conta"
              title="Sair"
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-[#9CA3AF] hover:text-white hover:bg-white/[0.08] transition-colors shrink-0"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={onSignIn}
            disabled={!authReady || authBusy}
            className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#0F0F14] hover:bg-[#16161E] border border-white/[0.1] text-[#F8FAFC] text-xs font-semibold flex items-center justify-center gap-2 transition-colors disabled:opacity-50"
          >
            <LogIn className="h-4 w-4 text-[#A78BFA]" />
            <span>{authBusy ? 'Conectando...' : 'Entrar com Google para sincronizar'}</span>
          </button>
        )}
      </div>

      {/* Modal guia iOS Safari */}
      {showIOSGuide && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
          <div className="w-full max-w-sm rounded-2xl bg-[#0F0F14] border border-white/15 p-5 space-y-4">
            <h3
              className="text-base font-semibold text-white"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Instalar no iPhone / iPad
            </h3>
            <ol className="text-sm text-[#CBD5E1] space-y-2 list-decimal pl-5 leading-relaxed">
              <li>
                Toque no ícone <strong>Compartilhar</strong> na barra do Safari.
              </li>
              <li>
                Role para baixo e escolha <strong>Adicionar à Tela de Início</strong>.
              </li>
            </ol>
            <button
              type="button"
              onClick={() => setShowIOSGuide(false)}
              className="w-full min-h-[44px] rounded-xl bg-[#7C3AED] hover:bg-[#8B5CF6] text-white text-sm font-medium transition-colors"
            >
              Fechar
            </button>
          </div>
        </div>
      )}
    </div>
  );

  return (
    <>
      {/* Desktop: coluna fixa */}
      <aside className="hidden lg:block w-[292px] shrink-0 h-full">{sidebarContent}</aside>

      {/* Mobile: drawer deslizante */}
      {isOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex">
          <div
            className="fixed inset-0 bg-black/75 backdrop-blur-sm"
            onClick={onClose}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-[86vw] max-w-[320px] h-full shadow-2xl">
            {sidebarContent}
          </aside>
        </div>
      )}
    </>
  );
};
