import React, { useState } from 'react';
import { ChevronDown, ChevronUp, Check, Copy } from 'lucide-react';
import type { SmartSolveResult } from '../types/nexus';

interface SmartSolveCardsProps {
  data: SmartSolveResult;
}

const STEP_LABELS: Array<{ key: number; title: string }> = [
  { key: 1, title: 'Entendimento do problema' },
  { key: 2, title: 'Identificação das causas' },
  { key: 3, title: 'Análise de possibilidades' },
  { key: 4, title: 'Soluções apresentadas' },
  { key: 5, title: 'Comparação de alternativas' },
  { key: 6, title: 'Solução recomendada' },
  { key: 7, title: 'Plano de execução' },
];

export const SmartSolveCards: React.FC<SmartSolveCardsProps> = ({ data }) => {
  // Etapas 6 (recomendação) e 7 (plano de execução) começam abertas por padrão
  const [expanded, setExpanded] = useState<Record<number, boolean>>({
    1: false,
    2: false,
    3: false,
    4: false,
    5: false,
    6: true,
    7: true,
  });
  const [copied, setCopied] = useState(false);

  const allExpanded = STEP_LABELS.every((s) => expanded[s.key]);

  const toggleStep = (step: number) => {
    setExpanded((prev) => ({ ...prev, [step]: !prev[step] }));
  };

  const toggleAll = () => {
    const nextState = !allExpanded;
    const updated: Record<number, boolean> = {};
    STEP_LABELS.forEach((s) => {
      updated[s.key] = nextState;
    });
    setExpanded(updated);
  };

  const handleCopyFullPlan = async () => {
    const text = [
      `SmartSolve — ${data.titulo}`,
      '',
      `1. Entendimento do problema\n${data.entendimento}`,
      '',
      `2. Causas identificadas\n${data.causas.map((c) => `- ${c}`).join('\n')}`,
      '',
      `3. Possibilidades\n${data.possibilidades.map((p) => `- ${p}`).join('\n')}`,
      '',
      `4. Soluções apresentadas\n${data.solucoes.map((s) => `- ${s.nome}: ${s.descricao}`).join('\n')}`,
      '',
      `5. Comparação de alternativas\n${data.comparacao
        .map((c) => `- ${c.opcao} (Esforço: ${c.esforco}) | Prós: ${c.pros} | Contras: ${c.contras}`)
        .join('\n')}`,
      '',
      `6. Solução recomendada\n${data.recomendacao.solucaoEscolhida}\n${data.recomendacao.justificativa}`,
      '',
      `7. Plano de execução\n${data.planoExecucao
        .map((p) => `${p.passo}. ${p.acao} (${p.prazoSugerido} · ${p.responsavelOuFoco})`)
        .join('\n')}`,
    ].join('\n');

    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // clipboard indisponível em contextos restritos
    }
  };

  const renderStepBody = (stepKey: number) => {
    switch (stepKey) {
      case 1:
        return <p className="text-sm leading-relaxed text-[#E5E7EB]">{data.entendimento}</p>;

      case 2:
        return (
          <ul className="space-y-2 text-sm text-[#E5E7EB] leading-relaxed list-disc pl-5">
            {data.causas.map((causa, i) => (
              <li key={i}>{causa}</li>
            ))}
          </ul>
        );

      case 3:
        return (
          <ul className="space-y-2 text-sm text-[#E5E7EB] leading-relaxed list-disc pl-5">
            {data.possibilidades.map((item, i) => (
              <li key={i}>{item}</li>
            ))}
          </ul>
        );

      case 4:
        return (
          <div className="space-y-3">
            {data.solucoes.map((solucao, i) => (
              <div
                key={i}
                className="pb-3 border-b border-white/[0.06] last:border-b-0 last:pb-0"
              >
                <p className="text-sm font-semibold text-[#F8FAFC]">{solucao.nome}</p>
                <p className="text-sm text-[#CBD5E1] mt-1 leading-relaxed">{solucao.descricao}</p>
              </div>
            ))}
          </div>
        );

      case 5:
        return (
          <div className="overflow-x-auto -mx-1 px-1">
            <table className="w-full min-w-[440px] border-collapse text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-white/10 text-left text-[#9CA3AF]">
                  <th className="py-2 pr-3 font-medium">Alternativa</th>
                  <th className="py-2 pr-3 font-medium">Prós</th>
                  <th className="py-2 pr-3 font-medium">Contras</th>
                  <th className="py-2 font-medium whitespace-nowrap">Esforço</th>
                </tr>
              </thead>
              <tbody>
                {data.comparacao.map((row, i) => (
                  <tr
                    key={i}
                    className="border-b border-white/[0.06] last:border-b-0 align-top"
                  >
                    <td className="py-2.5 pr-3 font-medium text-[#F8FAFC]">{row.opcao}</td>
                    <td className="py-2.5 pr-3 text-[#CBD5E1] leading-relaxed">{row.pros}</td>
                    <td className="py-2.5 pr-3 text-[#CBD5E1] leading-relaxed">{row.contras}</td>
                    <td className="py-2.5 text-[#A78BFA] whitespace-nowrap font-medium">
                      {row.esforco}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        );

      case 6:
        return (
          <div className="space-y-2">
            <p
              className="text-[15px] font-semibold text-white"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              {data.recomendacao.solucaoEscolhida}
            </p>
            <p className="text-sm text-[#E2E8F0] leading-relaxed">
              {data.recomendacao.justificativa}
            </p>
          </div>
        );

      case 7:
        return (
          <ol className="space-y-3">
            {data.planoExecucao.map((step, i) => (
              <li
                key={i}
                className="flex items-start gap-3 pb-3 border-b border-white/[0.06] last:border-b-0 last:pb-0"
              >
                <span className="mt-0.5 text-xs font-mono tabular-nums text-[#A78BFA] font-medium w-5 shrink-0">
                  {String(step.passo || i + 1).padStart(2, '0')}
                </span>
                <div className="min-w-0 flex-1 space-y-1">
                  <p className="text-sm text-[#F8FAFC] leading-relaxed">{step.acao}</p>
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#9CA3AF]">
                    <span>{step.prazoSugerido}</span>
                    <span aria-hidden="true">·</span>
                    <span>{step.responsavelOuFoco}</span>
                  </div>
                </div>
              </li>
            ))}
          </ol>
        );

      default:
        return null;
    }
  };

  return (
    <div className="w-full space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-white/[0.08]">
        <div className="min-w-0">
          <p className="text-xs font-medium text-[#A78BFA]">SmartSolve · Análise em 7 etapas</p>
          <h3
            className="text-base font-semibold text-[#F8FAFC] mt-0.5 leading-snug"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            {data.titulo}
          </h3>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={toggleAll}
            className="min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-medium text-[#CBD5E1] hover:text-white hover:bg-white/[0.06] transition-colors whitespace-nowrap shrink-0"
          >
            {allExpanded ? 'Recolher todas' : 'Expandir todas'}
          </button>
          <button
            type="button"
            onClick={handleCopyFullPlan}
            className="inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-medium text-[#CBD5E1] hover:text-white hover:bg-white/[0.06] transition-colors whitespace-nowrap shrink-0"
            aria-label="Copiar plano SmartSolve"
          >
            {copied ? <Check className="h-3.5 w-3.5 text-[#A78BFA]" /> : <Copy className="h-3.5 w-3.5" />}
            {copied ? 'Copiado' : 'Copiar'}
          </button>
        </div>
      </div>

      <div className="space-y-2">
        {STEP_LABELS.map((step) => {
          const isOpen = Boolean(expanded[step.key]);
          const isHighlight = step.key === 6;

          return (
            <section
              key={step.key}
              className={`rounded-2xl border transition-colors ${
                isHighlight
                  ? 'bg-[#7C3AED]/[0.11] border-[#8B5CF6]/40'
                  : 'bg-[#0F0F14] border-white/[0.08]'
              }`}
            >
              <button
                type="button"
                onClick={() => toggleStep(step.key)}
                aria-expanded={isOpen}
                className="w-full min-h-[48px] px-4 py-3 flex items-center justify-between gap-3 text-left"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span
                    className={`text-xs font-mono tabular-nums font-medium shrink-0 ${
                      isHighlight ? 'text-[#C4B5FD]' : 'text-[#A78BFA]'
                    }`}
                  >
                    {String(step.key).padStart(2, '0')}
                  </span>
                  <span
                    className="text-sm font-semibold text-[#F8FAFC] truncate"
                    style={{ fontFamily: 'var(--font-display)' }}
                  >
                    {step.title}
                  </span>
                </div>
                <span className="text-[#9CA3AF] shrink-0">
                  {isOpen ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                </span>
              </button>

              {isOpen && (
                <div className="px-4 pb-4 pt-1 border-t border-white/[0.06]">
                  {renderStepBody(step.key)}
                </div>
              )}
            </section>
          );
        })}
      </div>
    </div>
  );
};
