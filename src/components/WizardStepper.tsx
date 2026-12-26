import { Check } from 'lucide-react';

export interface WizardStepDef {
  number: number;
  label: string;
}

export const WIZARD_STEPS: WizardStepDef[] = [
  { number: 1, label: 'Upload' },
  { number: 2, label: 'Split & Order' },
  { number: 3, label: 'Process' },
  { number: 4, label: 'Review & Gaps' },
  { number: 5, label: 'Template' },
  { number: 6, label: 'Export' },
];

interface WizardStepperProps {
  currentStep: number;
  maxReachedStep: number;
  missingCount: number;
  onSelectStep: (step: number) => void;
}

export function WizardStepper({
  currentStep,
  maxReachedStep,
  missingCount,
  onSelectStep,
}: WizardStepperProps) {
  return (
    <div className="no-print border-b border-white/70 glass-soft">
      <div className="mx-auto max-w-[1380px] px-6 py-3 overflow-x-auto">
        <ol className="flex items-center gap-2 min-w-max">
          {WIZARD_STEPS.map((step, idx) => {
            const isActive = step.number === currentStep;
            const isCompleted = step.number < currentStep;
            const canClick = step.number <= maxReachedStep;

            return (
              <li key={step.number} className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={!canClick}
                  onClick={() => canClick && onSelectStep(step.number)}
                  className={`flex items-center gap-2 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    isActive
                      ? 'bg-slate-900 text-white'
                      : isCompleted
                        ? 'text-slate-700 hover:bg-slate-100'
                        : canClick
                          ? 'text-slate-600 hover:bg-slate-100'
                          : 'text-slate-400 cursor-not-allowed'
                  }`}
                >
                  <span
                    className={`flex h-4 w-4 items-center justify-center rounded-sm text-[10px] font-semibold tabular-nums ${
                      isActive
                        ? 'bg-white/20 text-white'
                        : isCompleted
                          ? 'bg-slate-200 text-slate-800'
                          : 'bg-slate-100 text-slate-500'
                    }`}
                  >
                    {isCompleted ? <Check className="h-3 w-3" /> : step.number}
                  </span>
                  <span>{step.label}</span>
                  {step.number === 4 && missingCount > 0 && (
                    <span
                      className={`text-[11px] tabular-nums ${
                        isActive ? 'text-amber-300' : 'text-amber-700'
                      }`}
                    >
                      · {missingCount} open
                    </span>
                  )}
                </button>
                {idx < WIZARD_STEPS.length - 1 && (
                  <span
                    className="h-px w-5 bg-slate-200 shrink-0"
                    aria-hidden="true"
                  />
                )}
              </li>
            );
          })}
        </ol>
      </div>
    </div>
  );
}
