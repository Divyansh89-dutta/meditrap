import { useRef, type ReactNode } from "react";
import { View } from "react-native";
import Animated, { SlideInLeft, SlideInRight, SlideOutLeft, SlideOutRight } from "react-native-reanimated";
import { useTheme } from "@theme";
import { Button, ProgressBar, Text } from "@ui";
import { AuthLayout } from "./AuthLayout";

export interface WizardStep {
  title: string;
  content: ReactNode;
}

interface Props {
  title: string;
  steps: WizardStep[];
  step: number;
  /** Called with the next index (forward) after the current step validated, or the previous index (back). */
  onStepChange: (next: number) => void;
  /** Return true if the current step is valid. */
  validateStep: (step: number) => boolean;
  onSubmit: () => void;
  submitting?: boolean;
  submitLabel?: string;
  onExit: () => void;
  banner?: ReactNode;
}

/** Multi-step form shell: progress bar, direction-aware slide transitions, Back/Next/Submit footer. */
export function WizardShell({ title, steps, step, onStepChange, validateStep, onSubmit, submitting, submitLabel = "Create account", onExit, banner }: Props) {
  const t = useTheme();
  const prev = useRef(step);
  const forward = step >= prev.current;
  prev.current = step;
  const last = step === steps.length - 1;
  const current = steps[step]!;

  const next = () => {
    if (!validateStep(step)) return;
    if (last) onSubmit();
    else onStepChange(step + 1);
  };

  return (
    <AuthLayout
      title={title}
      subtitle={`Step ${step + 1} of ${steps.length} · ${current.title}`}
      onBack={() => (step === 0 ? onExit() : onStepChange(step - 1))}
      footer={
        <>
          <Button label={last ? submitLabel : "Continue"} rightIcon={last ? undefined : "arrow-forward"} onPress={next} loading={submitting} />
        </>
      }
    >
      <ProgressBar progress={(step + 1) / steps.length} accessibilityLabel={`Step ${step + 1} of ${steps.length}`} />
      {banner}
      <Animated.View
        key={step}
        entering={(forward ? SlideInRight : SlideInLeft).duration(260)}
        exiting={(forward ? SlideOutLeft : SlideOutRight).duration(200)}
        style={{ gap: t.spacing.lg }}
      >
        <Text variant="headlineMedium" accessibilityRole="header">{current.title}</Text>
        <View style={{ gap: t.spacing.lg }}>{current.content}</View>
      </Animated.View>
    </AuthLayout>
  );
}
