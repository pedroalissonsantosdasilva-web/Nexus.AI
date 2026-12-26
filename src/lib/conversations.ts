import {
  collection,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  Timestamp,
  where,
  writeBatch,
  type DocumentData,
} from 'firebase/firestore';
import {
  NEXUS_LIMITS,
  type AssistantMode,
  type AttachmentMeta,
  type NexusConversation,
  type NexusMessage,
  type SmartSolveResult,
} from '../types/nexus';
import { db, handleFirestoreError, OperationType } from './firebase';

function toMillis(value: unknown): number {
  if (value instanceof Timestamp) {
    return value.toMillis();
  }
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value;
  }
  return Date.now();
}

export function buildConversationTitle(text: string, hasImage: boolean): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (!clean) {
    return hasImage ? 'Análise de imagem' : 'Nova conversa';
  }
  if (clean.length <= 54) {
    return clean.slice(0, NEXUS_LIMITS.TITLE_MAX);
  }
  return `${clean.slice(0, 51).trim()}...`.slice(0, NEXUS_LIMITS.TITLE_MAX);
}

export function buildPreview(text: string): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  return clean.slice(0, NEXUS_LIMITS.PREVIEW_MAX);
}

function mapConversationDoc(id: string, data: DocumentData): NexusConversation {
  return {
    id,
    ownerId: String(data.ownerId ?? ''),
    title: String(data.title ?? 'Conversa'),
    mode: data.mode === 'smartsolve' ? 'smartsolve' : 'chat',
    hasImages: Boolean(data.hasImages),
    lastMessagePreview: String(data.lastMessagePreview ?? ''),
    messageCount: typeof data.messageCount === 'number' ? data.messageCount : 0,
    createdAt: toMillis(data.createdAt),
    updatedAt: toMillis(data.updatedAt),
  };
}

function mapMessageDoc(id: string, data: DocumentData): NexusMessage {
  return {
    id,
    role: data.role === 'assistant' ? 'assistant' : 'user',
    mode: data.mode === 'smartsolve' ? 'smartsolve' : 'chat',
    content: String(data.content ?? ''),
    smartSolve:
      data.hasSmartSolve && data.smartSolve ? (data.smartSolve as SmartSolveResult) : null,
    attachmentMeta: data.attachmentMeta ? (data.attachmentMeta as AttachmentMeta) : null,
    createdAt: toMillis(data.createdAt),
  };
}

export async function listUserConversations(uid: string): Promise<NexusConversation[]> {
  const path = `users/${uid}/conversations`;
  try {
    const q = query(
      collection(db, path),
      where('ownerId', '==', uid),
      orderBy('updatedAt', 'desc'),
      limit(NEXUS_LIMITS.CONVERSATIONS_QUERY_LIMIT),
    );
    const snapshot = await getDocs(q);
    return snapshot.docs.map((d) => mapConversationDoc(d.id, d.data()));
  } catch (error) {
    // Caso o índice composto ainda esteja propagando, tenta sem orderBy no servidor
    const errMsg = error instanceof Error ? error.message : String(error);
    if (errMsg.toLowerCase().includes('index')) {
      try {
        const fallbackQuery = query(
          collection(db, path),
          where('ownerId', '==', uid),
          limit(NEXUS_LIMITS.CONVERSATIONS_QUERY_LIMIT),
        );
        const snapshot = await getDocs(fallbackQuery);
        return snapshot.docs
          .map((d) => mapConversationDoc(d.id, d.data()))
          .sort((a, b) => b.updatedAt - a.updatedAt);
      } catch (innerError) {
        handleFirestoreError(innerError, OperationType.LIST, path);
      }
    }
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function loadConversationMessages(
  uid: string,
  conversationId: string,
): Promise<NexusMessage[]> {
  const path = `users/${uid}/conversations/${conversationId}/messages`;
  const sortMessages = (items: NexusMessage[]) =>
    items.sort((a, b) => {
      if (a.createdAt !== b.createdAt) return a.createdAt - b.createdAt;
      if (a.role === b.role) return a.id.localeCompare(b.id);
      return a.role === 'user' ? -1 : 1;
    });

  try {
    const q = query(
      collection(db, path),
      where('ownerId', '==', uid),
      orderBy('createdAt', 'asc'),
      limit(NEXUS_LIMITS.MESSAGES_QUERY_LIMIT),
    );
    const snapshot = await getDocs(q);
    return sortMessages(snapshot.docs.map((d) => mapMessageDoc(d.id, d.data())));
  } catch (error) {
    const errMsg = error instanceof Error ? error.message : String(error);
    if (errMsg.toLowerCase().includes('index')) {
      try {
        const fallbackQuery = query(
          collection(db, path),
          where('ownerId', '==', uid),
          limit(NEXUS_LIMITS.MESSAGES_QUERY_LIMIT),
        );
        const snapshot = await getDocs(fallbackQuery);
        return sortMessages(snapshot.docs.map((d) => mapMessageDoc(d.id, d.data())));
      } catch (innerError) {
        handleFirestoreError(innerError, OperationType.LIST, path);
      }
    }
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export function sanitizeSmartSolveForFirestore(ss: SmartSolveResult): SmartSolveResult {
  return {
    titulo: ss.titulo.slice(0, 200),
    entendimento: ss.entendimento.slice(0, 4000),
    causas: ss.causas.slice(0, 15).map((item) => item.slice(0, 600)),
    possibilidades: ss.possibilidades.slice(0, 15).map((item) => item.slice(0, 600)),
    solucoes: ss.solucoes.slice(0, 10).map((s) => ({
      nome: s.nome.slice(0, 200),
      descricao: s.descricao.slice(0, 1000),
    })),
    comparacao: ss.comparacao.slice(0, 10).map((c) => ({
      opcao: c.opcao.slice(0, 200),
      pros: c.pros.slice(0, 600),
      contras: c.contras.slice(0, 600),
      esforco: c.esforco.slice(0, 60),
    })),
    recomendacao: {
      solucaoEscolhida: ss.recomendacao.solucaoEscolhida.slice(0, 400),
      justificativa: ss.recomendacao.justificativa.slice(0, 3000),
    },
    planoExecucao: ss.planoExecucao.slice(0, 15).map((step, index) => ({
      passo: Number.isInteger(step.passo) && step.passo >= 1 ? step.passo : index + 1,
      acao: step.acao.slice(0, 600),
      prazoSugerido: step.prazoSugerido.slice(0, 120),
      responsavelOuFoco: step.responsavelOuFoco.slice(0, 200),
    })),
  };
}

export function sanitizeAttachmentMeta(meta?: AttachmentMeta | null): AttachmentMeta | null {
  if (!meta) return null;
  const safeMime =
    meta.mimeType === 'image/png' || meta.mimeType === 'image/webp'
      ? meta.mimeType
      : 'image/jpeg';
  return {
    name: meta.name.slice(0, NEXUS_LIMITS.ATTACHMENT_NAME_MAX) || 'imagem.jpg',
    mimeType: safeMime,
    width: Math.min(8000, Math.max(1, Math.round(meta.width || 1))),
    height: Math.min(8000, Math.max(1, Math.round(meta.height || 1))),
    sizeBytes: Math.min(5_000_000, Math.max(1, Math.round(meta.sizeBytes || 1))),
  };
}

/**
 * Grava em lote atômico a conversa (criando ou atualizando) + turno de usuário + resposta da IA.
 */
export async function persistTurnToFirestore(params: {
  uid: string;
  conversation: NexusConversation | null;
  isNewConversation: boolean;
  mode: AssistantMode;
  userMessage: NexusMessage;
  assistantMessage: NexusMessage;
}): Promise<NexusConversation> {
  const convId = params.conversation?.id ?? doc(collection(db, `users/${params.uid}/conversations`)).id;
  const convPath = `users/${params.uid}/conversations/${convId}`;
  const messagesPath = `${convPath}/messages`;
  const hasImageNow = Boolean(params.userMessage.attachmentMeta);
  const title = params.isNewConversation
    ? buildConversationTitle(params.userMessage.content, hasImageNow)
    : params.conversation!.title.slice(0, NEXUS_LIMITS.TITLE_MAX);
  const nextHasImages = Boolean(params.conversation?.hasImages || hasImageNow);
  const nextCount = (params.conversation?.messageCount ?? 0) + 2;
  const nextPreview = buildPreview(params.assistantMessage.content);
  const nextMode: AssistantMode =
    params.conversation?.mode === 'smartsolve' || params.mode === 'smartsolve'
      ? 'smartsolve'
      : 'chat';

  try {
    const batch = writeBatch(db);
    const convRef = doc(db, `users/${params.uid}/conversations`, convId);

    if (params.isNewConversation) {
      batch.set(convRef, {
        ownerId: params.uid,
        title,
        mode: nextMode,
        hasImages: nextHasImages,
        lastMessagePreview: nextPreview,
        messageCount: nextCount,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.update(convRef, {
        title,
        mode: nextMode,
        hasImages: nextHasImages,
        lastMessagePreview: nextPreview,
        messageCount: nextCount,
        updatedAt: serverTimestamp(),
      });
    }

    const userMsgRef = doc(db, messagesPath, params.userMessage.id);
    const userPayload: Record<string, unknown> = {
      ownerId: params.uid,
      role: 'user',
      mode: params.userMessage.mode,
      content: params.userMessage.content.slice(0, NEXUS_LIMITS.CONTENT_MAX),
      hasSmartSolve: false,
      createdAt: serverTimestamp(),
    };
    const safeMeta = sanitizeAttachmentMeta(params.userMessage.attachmentMeta);
    if (safeMeta) {
      userPayload.attachmentMeta = safeMeta;
    }
    batch.set(userMsgRef, userPayload);

    const assistantMsgRef = doc(db, messagesPath, params.assistantMessage.id);
    const hasSS = Boolean(params.assistantMessage.smartSolve);
    const assistantPayload: Record<string, unknown> = {
      ownerId: params.uid,
      role: 'assistant',
      mode: params.assistantMessage.mode,
      content: params.assistantMessage.content.slice(0, NEXUS_LIMITS.CONTENT_MAX),
      hasSmartSolve: hasSS,
      createdAt: serverTimestamp(),
    };
    if (hasSS && params.assistantMessage.smartSolve) {
      assistantPayload.smartSolve = sanitizeSmartSolveForFirestore(params.assistantMessage.smartSolve);
    }
    batch.set(assistantMsgRef, assistantPayload);

    await batch.commit();

    const now = Date.now();
    return {
      id: convId,
      ownerId: params.uid,
      title,
      mode: nextMode,
      hasImages: nextHasImages,
      lastMessagePreview: nextPreview,
      messageCount: nextCount,
      createdAt: params.conversation?.createdAt ?? now,
      updatedAt: now,
    };
  } catch (error) {
    handleFirestoreError(
      error,
      params.isNewConversation ? OperationType.CREATE : OperationType.UPDATE,
      convPath,
    );
  }
}

export async function deleteUserConversation(uid: string, conversationId: string): Promise<void> {
  const convPath = `users/${uid}/conversations/${conversationId}`;
  const messagesPath = `${convPath}/messages`;
  try {
    const q = query(
      collection(db, messagesPath),
      where('ownerId', '==', uid),
      limit(NEXUS_LIMITS.MESSAGES_QUERY_LIMIT),
    );
    const snapshot = await getDocs(q);
    const batch = writeBatch(db);
    snapshot.docs.forEach((d) => batch.delete(d.ref));
    batch.delete(doc(db, `users/${uid}/conversations`, conversationId));
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, convPath);
  }
}
