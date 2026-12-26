import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  Compass,
  History,
  ImagePlus,
  Loader2,
  MessageSquarePlus,
  WifiOff,
} from 'lucide-react';
import {
  type AssistantMode,
  type NexusConversation,
  type NexusMessage,
  type PendingImageAttachment,
} from './types/nexus';
import { auth, googleProvider, testConnection } from './lib/firebase';
import {
  buildConversationTitle,
  buildPreview,
  deleteUserConversation,
  listUserConversations,
  loadConversationMessages,
  persistTurnToFirestore,
} from './lib/conversations';
import { prepareImageForVision } from './lib/imageUtils';
import { sendChatMessage, sendSmartSolveRequest } from './lib/api';
import { useOnlineStatus } from './hooks/useOnlineStatus';
import { ErrorBoundary } from './components/ErrorBoundary';
import { HistorySidebar } from './components/HistorySidebar';
import { NexusLogo } from './components/NexusLogo';
import { MessageBubble } from './components/MessageBubble';
import { ChatComposer } from './components/ChatComposer';

function generateSafeId(): string {
  const randomPart = Math.random().toString(36).slice(2, 10);
  return `nx_${Date.now().toString(36)}_${randomPart}`;
}

const WELCOME_SUGGESTIONS: Array<{ label: string; prompt: string; mode: AssistantMode }> = [
  {
    label: 'Resolver um problema passo a passo',
    prompt: 'Estou com dificuldade para organizar minha rotina de trabalho e estudos e sempre atraso prazos. Pode analisar e criar um plano realista?',
    mode: 'smartsolve',
  },
  {
    label: 'Criar um plano de ação prático',
    prompt: 'Monte um plano simples de 30 dias para melhorar minhas finanças pessoais ganhando um salário fixo.',
    mode: 'chat',
  },
  {
    label: 'Gerar ideias ou textos rápidos',
    prompt: 'Escreva uma mensagem educada e profissional para negociar um prazo maior com um cliente sem perder a confiança dele.',
    mode: 'chat',
  },
];

function NexusApp() {
  const isOnline = useOnlineStatus();

  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);

  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [conversations, setConversations] = useState<NexusConversation[]>([]);
  const [guestMessagesMap, setGuestMessagesMap] = useState<Record<string, NexusMessage[]>>({});
  const [isLoadingHistory, setIsLoadingHistory] = useState(false);
  const [isLoadingMessages, setIsLoadingMessages] = useState(false);

  const [activeConversation, setActiveConversation] = useState<NexusConversation | null>(null);
  const [messages, setMessages] = useState<NexusMessage[]>([]);

  const [inputValue, setInputValue] = useState('');
  const [mode, setMode] = useState<AssistantMode>('chat');
  const [pendingImage, setPendingImage] = useState<PendingImageAttachment | null>(null);
  const [isPreparingImage, setIsPreparingImage] = useState(false);
  const [isSending, setIsSending] = useState(false);

  const [toast, setToast] = useState<{ text: string; tone: 'info' | 'error' } | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const welcomeFileInputRef = useRef<HTMLInputElement>(null);

  const lastRetryPayloadRef = useRef<{
    messageText: string;
    mode: AssistantMode;
    image: PendingImageAttachment | null;
    historySnapshot: NexusMessage[];
  } | null>(null);

  const showToast = useCallback((text: string, tone: 'info' | 'error' = 'info') => {
    setToast({ text, tone });
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
    }, 3600);
  }, []);

  useEffect(() => {
    void testConnection();
    const unsub = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
    });
    return () => {
      unsub();
      if (toastTimerRef.current) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  const fetchHistory = useCallback(
    async (uid: string) => {
      setIsLoadingHistory(true);
      try {
        const items = await listUserConversations(uid);
        setConversations(items);
      } catch (error) {
        console.error('Erro ao carregar histórico:', error);
        showToast('Não foi possível carregar o histórico da nuvem.', 'error');
      } finally {
        setIsLoadingHistory(false);
      }
    },
    [showToast],
  );

  useEffect(() => {
    if (!authReady) return;
    if (user) {
      void fetchHistory(user.uid);
    } else {
      // Ao sair da conta, volta ao modo sessão local limpo
      setConversations([]);
      setGuestMessagesMap({});
      setActiveConversation(null);
      setMessages([]);
    }
  }, [authReady, user, fetchHistory]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages.length, isSending]);

  const handleSignIn = async () => {
    setAuthBusy(true);
    try {
      await signInWithPopup(auth, googleProvider);
      showToast('Conta conectada. Suas conversas agora são salvas na nuvem.');
    } catch (error) {
      const code = (error as { code?: string })?.code ?? '';
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        return;
      }
      console.error('Erro no login Google:', error);
      showToast('Não foi possível conectar com o Google agora. Tente novamente.', 'error');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSignOut = async () => {
    setAuthBusy(true);
    try {
      await signOut(auth);
      showToast('Você saiu da sua conta.');
    } catch (error) {
      console.error('Erro ao sair:', error);
      showToast('Não foi possível encerrar a sessão.', 'error');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleNewConversation = () => {
    setActiveConversation(null);
    setMessages([]);
    setPendingImage(null);
    setMode('chat');
    setInputValue('');
    lastRetryPayloadRef.current = null;
  };

  const handleSelectConversation = async (conv: NexusConversation) => {
    setActiveConversation(conv);
    setMode(conv.mode);
    setPendingImage(null);
    lastRetryPayloadRef.current = null;

    if (!user) {
      setMessages(guestMessagesMap[conv.id] ?? []);
      return;
    }

    setIsLoadingMessages(true);
    try {
      const loaded = await loadConversationMessages(user.uid, conv.id);
      setMessages(loaded);
    } catch (error) {
      console.error('Erro ao abrir conversa:', error);
      showToast('Não foi possível abrir esta conversa.', 'error');
      setMessages([]);
    } finally {
      setIsLoadingMessages(false);
    }
  };

  const handleDeleteConversation = async (conversationId: string) => {
    if (!user) {
      setConversations((prev) => prev.filter((c) => c.id !== conversationId));
      setGuestMessagesMap((prev) => {
        const next = { ...prev };
        delete next[conversationId];
        return next;
      });
      if (activeConversation?.id === conversationId) {
        handleNewConversation();
      }
      showToast('Conversa removida.');
      return;
    }

    try {
      await deleteUserConversation(user.uid, conversationId);
      setConversations((prev) => prev.filter((c) => c.id !== conversationId));
      if (activeConversation?.id === conversationId) {
        handleNewConversation();
      }
      showToast('Conversa excluída da nuvem.');
    } catch (error) {
      console.error('Erro ao excluir conversa:', error);
      showToast('Falha ao excluir a conversa.', 'error');
    }
  };

  const handlePickImage = async (file: File) => {
    setIsPreparingImage(true);
    try {
      const prepared = await prepareImageForVision(file);
      setPendingImage(prepared);
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Erro ao processar imagem.';
      showToast(msg, 'error');
    } finally {
      setIsPreparingImage(false);
    }
  };

  const executePrompt = async (params: {
    messageText: string;
    activeMode: AssistantMode;
    imageToSend: PendingImageAttachment | null;
    historySnapshot: NexusMessage[];
    isRetry?: boolean;
  }) => {
    if (!isOnline) {
      showToast('Você está offline. Conecte-se à internet para enviar mensagens.', 'error');
      return;
    }

    const { messageText, activeMode, imageToSend, historySnapshot, isRetry } = params;
    const isNewConv = !activeConversation;
    const now = Date.now();

    const userMsg: NexusMessage = {
      id: generateSafeId(),
      role: 'user',
      mode: activeMode,
      content: messageText,
      attachmentMeta: imageToSend
        ? {
            name: imageToSend.name,
            mimeType: imageToSend.mimeType,
            width: imageToSend.width,
            height: imageToSend.height,
            sizeBytes: imageToSend.sizeBytes,
          }
        : null,
      localPreviewUrl: imageToSend?.previewUrl ?? null,
      createdAt: now,
    };

    lastRetryPayloadRef.current = {
      messageText,
      mode: activeMode,
      image: imageToSend,
      historySnapshot,
    };

    setIsSending(true);
    if (isRetry) {
      setMessages((prev) => [...prev.filter((m) => !m.isError)]);
    } else {
      setMessages((prev) => [...prev, userMsg]);
      setInputValue('');
      setPendingImage(null);
    }

    try {
      let assistantMsg: NexusMessage;

      if (activeMode === 'smartsolve') {
        const result = await sendSmartSolveRequest({
          message: messageText,
          history: historySnapshot,
          image: imageToSend,
        });
        assistantMsg = {
          id: generateSafeId(),
          role: 'assistant',
          mode: 'smartsolve',
          content: result.reply,
          smartSolve: result.smartSolve,
          createdAt: Date.now(),
        };
      } else {
        const reply = await sendChatMessage({
          message: messageText,
          history: historySnapshot,
          image: imageToSend,
        });
        assistantMsg = {
          id: generateSafeId(),
          role: 'assistant',
          mode: 'chat',
          content: reply,
          createdAt: Date.now(),
        };
      }

      lastRetryPayloadRef.current = null;

      setMessages((prev) => [...prev, assistantMsg]);

      if (user) {
        try {
          const savedConv = await persistTurnToFirestore({
            uid: user.uid,
            conversation: activeConversation,
            isNewConversation: isNewConv,
            mode: activeMode,
            userMessage: userMsg,
            assistantMessage: assistantMsg,
          });
          setActiveConversation(savedConv);
          setConversations((prev) => {
            const others = prev.filter((c) => c.id !== savedConv.id);
            return [savedConv, ...others];
          });
        } catch (dbErr) {
          console.error('Falha ao salvar no Firestore:', dbErr);
          showToast('Resposta recebida, mas houve falha ao salvar no histórico.', 'error');
        }
      } else {
        // Modo sessão local (sem login)
        const convId = activeConversation?.id ?? generateSafeId();
        const convRecord: NexusConversation = {
          id: convId,
          ownerId: 'local',
          title: isNewConv
            ? buildConversationTitle(messageText, Boolean(imageToSend))
            : activeConversation!.title,
          mode:
            activeConversation?.mode === 'smartsolve' || activeMode === 'smartsolve'
              ? 'smartsolve'
              : 'chat',
          hasImages: Boolean(activeConversation?.hasImages || imageToSend),
          lastMessagePreview: buildPreview(assistantMsg.content),
          messageCount: (activeConversation?.messageCount ?? 0) + 2,
          createdAt: activeConversation?.createdAt ?? now,
          updatedAt: Date.now(),
        };
        setActiveConversation(convRecord);
        setConversations((prev) => [convRecord, ...prev.filter((c) => c.id !== convId)]);
        setGuestMessagesMap((prev) => ({
          ...prev,
          [convId]: [...historySnapshot, userMsg, assistantMsg],
        }));
      }
    } catch (error) {
      const errorText =
        error instanceof Error
          ? error.message
          : 'Não foi possível obter resposta da IA. Tente novamente.';
      setMessages((prev) => [
        ...prev,
        {
          id: generateSafeId(),
          role: 'assistant',
          mode: activeMode,
          content: errorText,
          createdAt: Date.now(),
          isError: true,
        },
      ]);
    } finally {
      setIsSending(false);
    }
  };

  const handleSend = () => {
    const cleanText = inputValue.trim();
    if ((!cleanText && !pendingImage) || isSending || isPreparingImage) return;
    void executePrompt({
      messageText: cleanText,
      activeMode: mode,
      imageToSend: pendingImage,
      historySnapshot: messages.filter((m) => !m.isError),
    });
  };

  const handleRetry = () => {
    const last = lastRetryPayloadRef.current;
    if (!last || isSending) return;
    void executePrompt({
      messageText: last.messageText,
      activeMode: last.mode,
      imageToSend: last.image,
      historySnapshot: last.historySnapshot,
      isRetry: true,
    });
  };

  const handleSuggestion = (prompt: string, targetMode: AssistantMode) => {
    setMode(targetMode);
    void executePrompt({
      messageText: prompt,
      activeMode: targetMode,
      imageToSend: null,
      historySnapshot: [],
    });
  };

  const isEmptyState = messages.length === 0 && !isLoadingMessages;

  return (
    <div className="flex h-[100dvh] w-full overflow-hidden bg-[#050507] text-[#F8FAFC]">
      <HistorySidebar
        isOpen={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        conversations={conversations}
        activeConversationId={activeConversation?.id ?? null}
        onSelectConversation={(conv) => void handleSelectConversation(conv)}
        onNewConversation={handleNewConversation}
        onDeleteConversation={handleDeleteConversation}
        isLoadingHistory={isLoadingHistory}
        user={user}
        authReady={authReady}
        authBusy={authBusy}
        onSignIn={() => void handleSignIn()}
        onSignOut={() => void handleSignOut()}
      />

      <div className="flex min-w-0 flex-1 flex-col h-full relative">
        {/* Top bar compacta (<= 56px, respeita limite de 15% mobile sticky) */}
        <header className="shrink-0 h-14 px-3 sm:px-6 flex items-center justify-between gap-4 border-b border-white/[0.08] bg-[#050507]/95 backdrop-blur-md pt-safe">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              aria-label="Abrir histórico de conversas"
              className="lg:hidden min-h-[44px] min-w-[44px] -ml-1 flex items-center justify-center rounded-xl text-[#CBD5E1] hover:text-white hover:bg-white/[0.08] transition-colors shrink-0"
            >
              <History className="h-5 w-5" />
            </button>
            <div className="lg:hidden">
              <NexusLogo size="sm" showVersion />
            </div>
            <div className="hidden lg:flex items-center gap-2.5 min-w-0">
              <h1
                className="text-sm font-semibold text-[#F8FAFC] truncate"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                {activeConversation ? activeConversation.title : 'Assistente Pessoal'}
              </h1>
              {mode === 'smartsolve' && (
                <>
                  <span className="text-[#4B5563]" aria-hidden="true">·</span>
                  <span className="text-xs font-medium text-[#A78BFA] whitespace-nowrap">
                    SmartSolve ativo
                  </span>
                </>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={handleNewConversation}
            aria-label="Iniciar nova conversa"
            className="min-h-[40px] px-3 rounded-xl inline-flex items-center gap-1.5 text-xs font-medium text-[#CBD5E1] hover:text-white hover:bg-white/[0.08] transition-colors whitespace-nowrap shrink-0"
          >
            <MessageSquarePlus className="h-4 w-4" />
            <span className="hidden sm:inline">Nova conversa</span>
          </button>
        </header>

        {/* Faixa offline */}
        {!isOnline && (
          <div className="shrink-0 bg-amber-500/15 border-b border-amber-500/30 px-4 py-2 flex items-center justify-center gap-2 text-xs font-medium text-amber-200">
            <WifiOff className="h-3.5 w-3.5 shrink-0" />
            <span>Sem conexão com a internet. Exibindo conteúdo já carregado.</span>
          </div>
        )}

        {/* Área principal rolável */}
        <main className="flex-1 overflow-y-auto px-3 sm:px-6">
          <div className="mx-auto w-full max-w-3xl py-6 sm:py-8">
            {isLoadingMessages ? (
              <div className="flex flex-col items-center justify-center py-24 gap-3 text-[#9CA3AF]">
                <Loader2 className="h-6 w-6 animate-spin text-[#8B5CF6]" />
                <p className="text-sm">Carregando conversa...</p>
              </div>
            ) : isEmptyState ? (
              <div className="flex flex-col items-center text-center pt-6 sm:pt-14 pb-8 space-y-8">
                {/* Identidade central + saudação obrigatória */}
                <div className="space-y-4 max-w-xl">
                  <div className="flex justify-center">
                    <NexusLogo size="lg" showVersion />
                  </div>
                  <h2
                    className="text-2xl sm:text-3xl font-semibold tracking-tight text-[#F8FAFC] leading-tight"
                    style={{ fontFamily: 'var(--font-display)', textWrap: 'balance' }}
                  >
                    Olá! Como posso ajudar você hoje?
                  </h2>
                  <p className="text-sm sm:text-[15px] text-[#9CA3AF] leading-relaxed">
                    Pergunte o que precisar, ative o SmartSolve para análises em 7 etapas ou envie uma imagem com o Nexus Vision.
                  </p>
                </div>

                {/* Atalhos principais funcionais */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 w-full max-w-lg">
                  <button
                    type="button"
                    onClick={() => {
                      setMode('smartsolve');
                      showToast('Modo SmartSolve ativado. Descreva o problema abaixo.');
                    }}
                    className={`min-h-[56px] px-4 py-3 rounded-2xl border text-left transition-colors flex items-center gap-3 ${
                      mode === 'smartsolve'
                        ? 'bg-[#7C3AED]/20 border-[#8B5CF6]/60 text-white'
                        : 'bg-[#0F0F14] border-white/[0.09] hover:border-[#8B5CF6]/45 text-[#F8FAFC]'
                    }`}
                  >
                    <Compass className="h-5 w-5 text-[#A78BFA] shrink-0" />
                    <div className="min-w-0">
                      <p
                        className="text-sm font-semibold"
                        style={{ fontFamily: 'var(--font-display)' }}
                      >
                        SmartSolve
                      </p>
                      <p className="text-xs text-[#9CA3AF] truncate">
                        Resolução em 7 etapas
                      </p>
                    </div>
                  </button>

                  <input
                    ref={welcomeFileInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) void handlePickImage(file);
                      e.target.value = '';
                    }}
                    className="sr-only"
                    aria-label="Enviar imagem para análise"
                  />
                  <button
                    type="button"
                    onClick={() => welcomeFileInputRef.current?.click()}
                    className="min-h-[56px] px-4 py-3 rounded-2xl bg-[#0F0F14] border border-white/[0.09] hover:border-[#8B5CF6]/45 text-[#F8FAFC] text-left transition-colors flex items-center gap-3"
                  >
                    <ImagePlus className="h-5 w-5 text-[#A78BFA] shrink-0" />
                    <div className="min-w-0">
                      <p
                        className="text-sm font-semibold"
                        style={{ fontFamily: 'var(--font-display)' }}
                      >
                        Nexus Vision
                      </p>
                      <p className="text-xs text-[#9CA3AF] truncate">
                        Analisar foto ou print
                      </p>
                    </div>
                  </button>
                </div>

                {/* Sugestões rápidas */}
                <div className="w-full max-w-lg text-left space-y-2 pt-2">
                  <p className="text-xs font-medium text-[#6B7280] px-1">Sugestões rápidas</p>
                  <div className="divide-y divide-white/[0.07] border-t border-b border-white/[0.07]">
                    {WELCOME_SUGGESTIONS.map((item) => (
                      <button
                        key={item.label}
                        type="button"
                        disabled={isSending}
                        onClick={() => handleSuggestion(item.prompt, item.mode)}
                        className="w-full min-h-[48px] px-2 py-3 flex items-center justify-between gap-3 text-left text-sm text-[#D1D5DB] hover:text-white hover:bg-white/[0.03] transition-colors disabled:opacity-50"
                      >
                        <span className="truncate">{item.label}</span>
                        <span className="text-xs text-[#A78BFA] shrink-0">
                          {item.mode === 'smartsolve' ? 'SmartSolve' : 'Chat'}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            ) : (
              <div className="space-y-5 pb-4">
                {messages.map((msg) => (
                  <MessageBubble
                    key={msg.id}
                    message={msg}
                    onRetry={msg.isError ? handleRetry : undefined}
                  />
                ))}

                {isSending && (
                  <div className="flex justify-start">
                    <div className="rounded-2xl bg-[#0F0F14] border border-white/[0.08] px-4 py-3 flex items-center gap-3 text-sm text-[#CBD5E1]">
                      <Loader2 className="h-4 w-4 animate-spin text-[#A78BFA] shrink-0" />
                      <span>
                        {mode === 'smartsolve'
                          ? 'Estruturando análise SmartSolve em 7 etapas...'
                          : 'Analisando sua mensagem...'}
                      </span>
                    </div>
                  </div>
                )}

                <div ref={messagesEndRef} />
              </div>
            )}
          </div>
        </main>

        {/* Notificação toast discreta */}
        {toast && (
          <div className="pointer-events-none absolute left-1/2 -translate-x-1/2 bottom-[132px] z-30 w-[calc(100%-2rem)] max-w-md flex justify-center">
            <div
              role="status"
              className={`rounded-xl px-4 py-2.5 text-xs font-medium shadow-lg border backdrop-blur-md ${
                toast.tone === 'error'
                  ? 'bg-rose-950/90 border-rose-500/40 text-rose-100'
                  : 'bg-[#16161E]/95 border-[#8B5CF6]/35 text-[#F8FAFC]'
              }`}
            >
              {toast.text}
            </div>
          </div>
        )}

        <ChatComposer
          value={inputValue}
          onChange={setInputValue}
          mode={mode}
          onToggleMode={() => setMode((prev) => (prev === 'chat' ? 'smartsolve' : 'chat'))}
          pendingImage={pendingImage}
          onPickImage={(file) => void handlePickImage(file)}
          onRemoveImage={() => setPendingImage(null)}
          onSend={handleSend}
          isLoading={isSending}
          isPreparingImage={isPreparingImage}
          disabled={!isOnline}
        />
      </div>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <NexusApp />
    </ErrorBoundary>
  );
}
