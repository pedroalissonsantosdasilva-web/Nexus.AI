import type {
  NexusMessage,
  PendingImageAttachment,
  SmartSolveResult,
} from '../types/nexus';

interface ApiHistoryTurn {
  role: 'user' | 'assistant';
  content: string;
}

interface ChatApiResponse {
  reply: string;
}

interface SmartSolveApiResponse {
  reply: string;
  smartSolve: SmartSolveResult;
}

function buildApiHistory(messages: NexusMessage[]): ApiHistoryTurn[] {
  return messages
    .filter((m) => !m.isError && m.content.trim().length > 0)
    .slice(-12)
    .map((m) => ({
      role: m.role,
      content: m.content.slice(0, 12_000),
    }));
}

async function parseErrorResponse(response: Response): Promise<string> {
  try {
    const data = (await response.json()) as { error?: string };
    if (data && typeof data.error === 'string' && data.error.trim().length > 0) {
      return data.error;
    }
  } catch {
    // fallback abaixo
  }
  if (response.status === 413) {
    return 'A imagem enviada ultrapassa o tamanho permitido.';
  }
  if (response.status === 429) {
    return 'Muitas solicitações seguidas. Aguarde alguns segundos e tente novamente.';
  }
  return 'Falha de comunicação com o servidor do NEXUS AI.';
}

export async function sendChatMessage(params: {
  message: string;
  history: NexusMessage[];
  image?: PendingImageAttachment | null;
}): Promise<string> {
  const response = await fetch('/api/chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      message: params.message,
      history: buildApiHistory(params.history),
      image: params.image
        ? {
            base64Data: params.image.base64Data,
            mimeType: params.image.mimeType,
            name: params.image.name,
          }
        : undefined,
    }),
  });

  if (!response.ok) {
    throw new Error(await parseErrorResponse(response));
  }

  const data = (await response.json()) as ChatApiResponse;
  if (!data?.reply) {
    throw new Error('A IA não retornou uma resposta válida.');
  }
  return data.reply;
}

export async function sendSmartSolveRequest(params: {
  message: string;
  history: NexusMessage[];
  image?: PendingImageAttachment | null;
}): Promise<SmartSolveApiResponse> {
  const response = await fetch('/api/smartsolve', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      message: params.message,
      history: buildApiHistory(params.history),
      image: params.image
        ? {
            base64Data: params.image.base64Data,
            mimeType: params.image.mimeType,
            name: params.image.name,
          }
        : undefined,
    }),
  });

  if (!response.ok) {
    throw new Error(await parseErrorResponse(response));
  }

  const data = (await response.json()) as SmartSolveApiResponse;
  if (!data?.reply || !data?.smartSolve) {
    throw new Error('Não foi possível estruturar a resposta do SmartSolve.');
  }
  return data;
}
