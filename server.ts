import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';
import { z } from 'zod';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const MODEL_NAME = 'gemini-helium';

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

const AllowedMimeTypes = z.enum(['image/jpeg', 'image/png', 'image/webp']);

const ImagePayloadSchema = z.object({
  base64Data: z.string().min(16).max(4_500_000),
  mimeType: AllowedMimeTypes,
  name: z.string().max(120).optional(),
});

const HistoryTurnSchema = z.object({
  role: z.enum(['user', 'assistant']),
  content: z.string().min(1).max(12_000),
});

const ChatRequestSchema = z.object({
  message: z.string().max(12_000).default(''),
  history: z.array(HistoryTurnSchema).max(20).default([]),
  image: ImagePayloadSchema.optional().nullable(),
});

const SmartSolveResultSchema = z.object({
  titulo: z.string().min(1),
  entendimento: z.string().min(1),
  causas: z.array(z.string()).min(1),
  possibilidades: z.array(z.string()).min(1),
  solucoes: z
    .array(
      z.object({
        nome: z.string().min(1),
        descricao: z.string().min(1),
      }),
    )
    .min(1),
  comparacao: z
    .array(
      z.object({
        opcao: z.string().min(1),
        pros: z.string().min(1),
        contras: z.string().min(1),
        esforco: z.string().min(1),
      }),
    )
    .min(1),
  recomendacao: z.object({
    solucaoEscolhida: z.string().min(1),
    justificativa: z.string().min(1),
  }),
  planoExecucao: z
    .array(
      z.object({
        passo: z.number().int().min(1),
        acao: z.string().min(1),
        prazoSugerido: z.string().min(1),
        responsavelOuFoco: z.string().min(1),
      }),
    )
    .min(1),
});

const NEXUS_CHAT_SYSTEM_INSTRUCTION = `Você é o NEXUS AI (versão BETA 0.1), um assistente pessoal inteligente, claro, objetivo e confiável.
Diretrizes obrigatórias:
- Responda sempre em português brasileiro natural, bem escrito e direto ao ponto.
- Compreenda perguntas simples e complexas, explique assuntos com profundidade adequada, crie planos de ação, analise situações e gere ideias e textos de alta qualidade.
- Mantenha coerência com o histórico recente da conversa.
- Quando receber uma imagem (Nexus Vision), observe os detalhes com precisão, extraia textos legíveis se útil, aponte o que é relevante e responda diretamente ao objetivo do usuário (ou faça uma análise completa caso o usuário não tenha especificado uma pergunta).
- Formate respostas usando Markdown limpo (títulos curtos, listas, negrito e blocos de código quando necessário) para ótima leitura em telas de celular.
- Não invente fatos incertos; quando houver ambiguidade, declare suas premissas de forma transparente.`;

const NEXUS_SMARTSOLVE_SYSTEM_INSTRUCTION = `Você é o módulo SmartSolve do NEXUS AI (BETA 0.1), especialista em resolução estruturada de problemas, tomada de decisão e planejamento prático.
Analise a situação (e eventual imagem anexada) sempre em português brasileiro e preencha rigorosamente todas as 7 etapas:
1. entendimento: Resumo claro e preciso do problema central, contexto e restrições implícitas.
2. causas: Lista das principais causas raiz e fatores que contribuem para o problema.
3. possibilidades: Lista de caminhos, ângulos ou hipóteses viáveis para abordar o problema.
4. solucoes: Lista de soluções concretas e acionáveis (cada uma com nome curto e descrição prática).
5. comparacao: Tabela comparativa das alternativas com opcao, pros, contras e esforco (ex.: "Baixo", "Médio", "Alto").
6. recomendacao: A melhor solucaoEscolhida e uma justificativa clara de por que ela supera as demais no cenário apresentado.
7. planoExecucao: Sequência numerada de passos práticos com acao, prazoSugerido e responsavelOuFoco.

Seja objetivo, realista e útil para execução imediata em um celular.`;

const SMARTSOLVE_JSON_SCHEMA = {
  type: 'object',
  properties: {
    titulo: {
      type: 'string',
      description: 'Título curto e claro do problema analisado (máx. 8 palavras).',
    },
    entendimento: {
      type: 'string',
      description: 'Etapa 1: Entendimento objetivo do problema, contexto e objetivo.',
    },
    causas: {
      type: 'array',
      items: { type: 'string' },
      description: 'Etapa 2: Lista de causas prováveis e fatores raiz (3 a 6 itens).',
    },
    possibilidades: {
      type: 'array',
      items: { type: 'string' },
      description: 'Etapa 3: Possibilidades e abordagens que podem ser exploradas (3 a 5 itens).',
    },
    solucoes: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          nome: { type: 'string', description: 'Nome curto da solução.' },
          descricao: { type: 'string', description: 'Como a solução funciona na prática.' },
        },
        required: ['nome', 'descricao'],
      },
      description: 'Etapa 4: Soluções concretas propostas (2 a 4 soluções).',
    },
    comparacao: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          opcao: { type: 'string', description: 'Nome da alternativa comparada.' },
          pros: { type: 'string', description: 'Principais vantagens.' },
          contras: { type: 'string', description: 'Principais desvantagens ou riscos.' },
          esforco: { type: 'string', description: 'Nível de esforço (Baixo, Médio ou Alto).' },
        },
        required: ['opcao', 'pros', 'contras', 'esforco'],
      },
      description: 'Etapa 5: Comparação estruturada entre as alternativas.',
    },
    recomendacao: {
      type: 'object',
      properties: {
        solucaoEscolhida: { type: 'string', description: 'Nome da solução recomendada.' },
        justificativa: {
          type: 'string',
          description: 'Motivo objetivo pelo qual esta é a melhor escolha.',
        },
      },
      required: ['solucaoEscolhida', 'justificativa'],
      description: 'Etapa 6: Solução recomendada e justificativa.',
    },
    planoExecucao: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          passo: { type: 'integer', description: 'Número sequencial do passo (1, 2, 3...).' },
          acao: { type: 'string', description: 'Ação clara e prática a executar.' },
          prazoSugerido: { type: 'string', description: 'Prazo realista (ex.: Hoje, Dia 1-2, Semana 1).' },
          responsavelOuFoco: { type: 'string', description: 'Foco ou critério de conclusão.' },
        },
        required: ['passo', 'acao', 'prazoSugerido', 'responsavelOuFoco'],
      },
      description: 'Etapa 7: Plano prático de execução em 4 a 7 passos.',
    },
  },
  required: [
    'titulo',
    'entendimento',
    'causas',
    'possibilidades',
    'solucoes',
    'comparacao',
    'recomendacao',
    'planoExecucao',
  ],
} as const;

type ContentBlock =
  | { type: 'text'; text: string }
  | { type: 'image'; mime_type: string; data: string };

type InputTurn =
  | { type: 'user_input'; content: ContentBlock[] }
  | { type: 'model_output'; content: Array<{ type: 'text'; text: string }> };

function buildInteractionInput(
  message: string,
  history: Array<{ role: 'user' | 'assistant'; content: string }>,
  image?: { base64Data: string; mimeType: string } | null,
  defaultImagePrompt = 'Analise esta imagem em detalhes e destaque os pontos mais importantes em português brasileiro.',
): ContentBlock[] | InputTurn[] {
  const cleanMessage = message.trim() || defaultImagePrompt;
  const currentContent: ContentBlock[] = [];

  if (image) {
    currentContent.push({
      type: 'image',
      mime_type: image.mimeType,
      data: image.base64Data,
    });
  }
  currentContent.push({ type: 'text', text: cleanMessage });

  if (history.length === 0) {
    return currentContent;
  }

  const turns: InputTurn[] = history.slice(-12).map((item) =>
    item.role === 'user'
      ? { type: 'user_input', content: [{ type: 'text', text: item.content }] }
      : { type: 'model_output', content: [{ type: 'text', text: item.content }] },
  );

  turns.push({ type: 'user_input', content: currentContent });
  return turns;
}

function getStatusCode(error: unknown): number | undefined {
  if (typeof error === 'object' && error !== null) {
    const maybe = error as { status?: number; statusCode?: number; code?: number };
    if (typeof maybe.status === 'number') return maybe.status;
    if (typeof maybe.statusCode === 'number') return maybe.statusCode;
    if (typeof maybe.code === 'number') return maybe.code;
  }
  return undefined;
}

function formatApiError(error: unknown): { status: number; message: string } {
  const status = getStatusCode(error);
  const raw = error instanceof Error ? error.message : String(error);

  if (!process.env.GEMINI_API_KEY) {
    return {
      status: 500,
      message: 'A chave da API de IA não está configurada no servidor.',
    };
  }
  if (status === 429 || raw.includes('RESOURCE_EXHAUSTED')) {
    return {
      status: 429,
      message: 'Limite temporário de uso atingido. Aguarde alguns segundos e tente novamente.',
    };
  }
  if (status === 403 || status === 401 || raw.includes('API_KEY_INVALID') || raw.includes('PERMISSION_DENIED')) {
    return {
      status: 502,
      message: 'Falha de autenticação com o serviço de IA. Verifique a configuração da chave no servidor.',
    };
  }
  if (status === 404 || raw.includes('NOT_FOUND')) {
    return {
      status: 502,
      message: 'O modelo de IA solicitado não está disponível no momento.',
    };
  }
  if (status === 400 || raw.includes('INVALID_ARGUMENT')) {
    return {
      status: 400,
      message: 'Não foi possível processar a mensagem ou a imagem enviada. Tente um arquivo menor ou diferente.',
    };
  }
  return {
    status: 502,
    message: 'Não foi possível obter resposta da IA agora. Tente novamente em instantes.',
  };
}

async function withRetry<T>(fn: () => Promise<T>, maxAttempts = 2): Promise<T> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await fn();
    } catch (error) {
      lastError = error;
      const status = getStatusCode(error);
      const isRetryable = status === 429 || (status !== undefined && status >= 500);
      if (!isRetryable || attempt === maxAttempts) {
        throw error;
      }
      await new Promise((resolve) => setTimeout(resolve, 600 * attempt));
    }
  }
  throw lastError;
}

function safeJsonParse(raw: string): unknown {
  const trimmed = raw.trim();
  const unfenced = trimmed
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/```\s*$/i, '')
    .trim();
  return JSON.parse(unfenced);
}

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '8mb' }));

app.get('/api/health', (_req: Request, res: Response) => {
  res.json({ ok: true, model: MODEL_NAME });
});

app.post('/api/chat', async (req: Request, res: Response) => {
  const parsed = ChatRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: 'Dados inválidos na solicitação. Verifique o texto e o formato da imagem.',
    });
    return;
  }

  const { message, history, image } = parsed.data;
  if (!message.trim() && !image) {
    res.status(400).json({
      error: 'Escreva uma mensagem ou anexe uma imagem para continuar.',
    });
    return;
  }

  if (!process.env.GEMINI_API_KEY) {
    res.status(500).json({
      error: 'A chave da API de IA não está configurada no servidor.',
    });
    return;
  }

  try {
    const input = buildInteractionInput(message, history, image);
    const interaction = await withRetry(() =>
      ai.interactions.create({
        model: MODEL_NAME,
        input,
        system_instruction: NEXUS_CHAT_SYSTEM_INSTRUCTION,
        generation_config: {
          thinking_level: 'medium',
        },
        store: false,
      }),
    );

    const text = interaction.output_text?.trim();
    if (!text) {
      res.status(502).json({
        error: 'A IA não retornou conteúdo para esta mensagem. Tente reformular a pergunta.',
      });
      return;
    }

    res.json({ reply: text });
  } catch (error) {
    console.error('[NEXUS /api/chat] Error:', error);
    const formatted = formatApiError(error);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

app.post('/api/smartsolve', async (req: Request, res: Response) => {
  const parsed = ChatRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: 'Dados inválidos na solicitação do SmartSolve.',
    });
    return;
  }

  const { message, history, image } = parsed.data;
  if (!message.trim() && !image) {
    res.status(400).json({
      error: 'Descreva o problema ou envie uma imagem para iniciar o SmartSolve.',
    });
    return;
  }

  if (!process.env.GEMINI_API_KEY) {
    res.status(500).json({
      error: 'A chave da API de IA não está configurada no servidor.',
    });
    return;
  }

  try {
    const input = buildInteractionInput(
      message,
      history,
      image,
      'Identifique o problema mostrado nesta imagem e aplique a metodologia completa de 7 etapas do SmartSolve.',
    );

    const interaction = await withRetry(() =>
      ai.interactions.create({
        model: MODEL_NAME,
        input,
        system_instruction: NEXUS_SMARTSOLVE_SYSTEM_INSTRUCTION,
        generation_config: {
          thinking_level: 'high',
        },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: SMARTSOLVE_JSON_SCHEMA,
        },
        store: false,
      }),
    );

    const rawText = interaction.output_text?.trim();
    if (!rawText) {
      res.status(502).json({
        error: 'Não foi possível gerar a estrutura do SmartSolve. Tente novamente.',
      });
      return;
    }

    const decoded = safeJsonParse(rawText);
    const validated = SmartSolveResultSchema.safeParse(decoded);
    if (!validated.success) {
      console.error('[NEXUS /api/smartsolve] Schema mismatch:', validated.error.flatten());
      res.status(502).json({
        error: 'A resposta estruturada do SmartSolve veio incompleta. Tente enviar novamente.',
      });
      return;
    }

    const result = validated.data;
    const summary = `SmartSolve — ${result.titulo}\n\nRecomendação principal: ${result.recomendacao.solucaoEscolhida}\n${result.recomendacao.justificativa}`;

    res.json({
      reply: summary,
      smartSolve: result,
    });
  } catch (error) {
    console.error('[NEXUS /api/smartsolve] Error:', error);
    const formatted = formatApiError(error);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';

  app.use('/api', (_req: Request, res: Response) => {
    res.status(404).json({ error: 'Rota de API não encontrada.' });
  });

  if (!isProd) {
    const { createServer } = await import('vite');
    const vite = await createServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
      },
      appType: 'spa',
    });

    // Vite 8 middlewareMode still emits transport.connect() inside /@vite/client
    // even when hmr/ws are false, causing a noisy WebSocket error on load.
    app.get('/@vite/client', async (_req: Request, res: Response, next) => {
      try {
        const result = await vite.transformRequest('/@vite/client');
        if (!result?.code) {
          next();
          return;
        }
        const patched = result.code.replace(
          'transport.connect(createHMRHandler(handleMessage));',
          '/* HMR WebSocket disabled in server middleware mode */',
        );
        res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
        res.setHeader('Cache-Control', 'no-cache');
        res.send(patched);
      } catch {
        next();
      }
    });

    // Return a harmless no-op for cached pages still requesting the dev SW entry point
    app.get('/@vite-plugin-pwa/pwa-entry-point-loaded', (_req: Request, res: Response) => {
      res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store');
      res.send('export function registerDevSW() {}\nexport default registerDevSW;\n');
    });

    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get('*', (_req: Request, res: Response) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`NEXUS AI BETA 0.1 server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
