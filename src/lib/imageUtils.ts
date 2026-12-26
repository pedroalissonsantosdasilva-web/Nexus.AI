import { NEXUS_LIMITS, type PendingImageAttachment } from '../types/nexus';

const SUPPORTED_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_RAW_FILE_BYTES = 15 * 1024 * 1024;

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Não foi possível ler o arquivo de imagem.'));
      }
    };
    reader.onerror = () => reject(new Error('Erro ao abrir a imagem selecionada.'));
    reader.readAsDataURL(file);
  });
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Formato de imagem inválido ou corrompido.'));
    img.src = src;
  });
}

function sanitizeFileName(name: string): string {
  const cleaned = name.replace(/[\r\n\t]/g, ' ').trim();
  if (!cleaned) return 'imagem.jpg';
  return cleaned.slice(0, NEXUS_LIMITS.ATTACHMENT_NAME_MAX);
}

/**
 * Redimensiona e comprime imagens no aparelho antes do envio para manter
 * desempenho fluido e baixo consumo de dados em celulares intermediários.
 */
export async function prepareImageForVision(file: File): Promise<PendingImageAttachment> {
  if (!SUPPORTED_TYPES.has(file.type)) {
    throw new Error('Selecione uma imagem nos formatos JPG, PNG ou WebP.');
  }
  if (file.size > MAX_RAW_FILE_BYTES) {
    throw new Error('A imagem é muito grande (máximo de 15 MB).');
  }

  const rawDataUrl = await readFileAsDataUrl(file);
  const img = await loadImage(rawDataUrl);

  const maxDim = NEXUS_LIMITS.MAX_IMAGE_DIMENSION;
  let targetWidth = img.naturalWidth || img.width;
  let targetHeight = img.naturalHeight || img.height;

  if (targetWidth <= 0 || targetHeight <= 0) {
    throw new Error('Dimensões inválidas na imagem selecionada.');
  }

  if (targetWidth > maxDim || targetHeight > maxDim) {
    const scale = maxDim / Math.max(targetWidth, targetHeight);
    targetWidth = Math.max(1, Math.round(targetWidth * scale));
    targetHeight = Math.max(1, Math.round(targetHeight * scale));
  }

  const canvas = document.createElement('canvas');
  canvas.width = targetWidth;
  canvas.height = targetHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Não foi possível preparar a imagem neste dispositivo.');
  }

  ctx.drawImage(img, 0, 0, targetWidth, targetHeight);

  let quality = 0.82;
  let outputMime = file.type === 'image/png' && file.size < 900_000 ? 'image/png' : 'image/jpeg';
  let dataUrl = canvas.toDataURL(outputMime, quality);

  // Caso ainda esteja pesado, reduz qualidade progressivamente em JPEG
  if (dataUrl.length > NEXUS_LIMITS.MAX_IMAGE_BASE64_BYTES) {
    outputMime = 'image/jpeg';
    quality = 0.68;
    dataUrl = canvas.toDataURL(outputMime, quality);
  }

  const base64Index = dataUrl.indexOf(',');
  if (base64Index === -1) {
    throw new Error('Falha ao codificar a imagem para análise.');
  }
  const base64Data = dataUrl.slice(base64Index + 1);
  if (base64Data.length > NEXUS_LIMITS.MAX_IMAGE_BASE64_BYTES) {
    throw new Error('Mesmo compactada, a imagem ficou acima do limite. Tente uma foto menor.');
  }

  const estimatedBytes = Math.max(1, Math.round((base64Data.length * 3) / 4));

  return {
    name: sanitizeFileName(file.name),
    mimeType: outputMime,
    width: targetWidth,
    height: targetHeight,
    sizeBytes: estimatedBytes,
    base64Data,
    previewUrl: dataUrl,
  };
}
