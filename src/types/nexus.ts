export type AssistantMode = 'chat' | 'smartsolve';

export interface AttachmentMeta {
  name: string;
  mimeType: string;
  width: number;
  height: number;
  sizeBytes: number;
}

export interface PendingImageAttachment extends AttachmentMeta {
  base64Data: string;
  previewUrl: string;
}

export interface SmartSolveAlternative {
  opcao: string;
  pros: string;
  contras: string;
  esforco: string;
}

export interface SmartSolveExecutionStep {
  passo: number;
  acao: string;
  prazoSugerido: string;
  responsavelOuFoco: string;
}

export interface SmartSolveResult {
  titulo: string;
  entendimento: string;
  causas: string[];
  possibilidades: string[];
  solucoes: Array<{
    nome: string;
    descricao: string;
  }>;
  comparacao: SmartSolveAlternative[];
  recomendacao: {
    solucaoEscolhida: string;
    justificativa: string;
  };
  planoExecucao: SmartSolveExecutionStep[];
}

export interface NexusMessage {
  id: string;
  role: 'user' | 'assistant';
  mode: AssistantMode;
  content: string;
  smartSolve?: SmartSolveResult | null;
  attachmentMeta?: AttachmentMeta | null;
  localPreviewUrl?: string | null;
  createdAt: number;
  isError?: boolean;
}

export interface NexusConversation {
  id: string;
  ownerId: string;
  title: string;
  mode: AssistantMode;
  hasImages: boolean;
  lastMessagePreview: string;
  messageCount: number;
  createdAt: number;
  updatedAt: number;
}

// Payload limits mirrored identically in firebase-blueprint.json and firestore.rules
export const NEXUS_LIMITS = {
  ID_PATTERN: '^[a-zA-Z0-9_\\-]+$',
  TITLE_MAX: 80,
  PREVIEW_MAX: 180,
  CONTENT_MAX: 12000,
  ATTACHMENT_NAME_MAX: 120,
  MIME_MAX: 40,
  CONVERSATIONS_QUERY_LIMIT: 40,
  MESSAGES_QUERY_LIMIT: 60,
  MAX_IMAGE_DIMENSION: 1280,
  MAX_IMAGE_BASE64_BYTES: 3_500_000,
} as const;
