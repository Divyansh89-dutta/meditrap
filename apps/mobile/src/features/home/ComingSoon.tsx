import { EmptyState } from "@ui";
import type { IconName } from "@ui";

/** Tab screens whose real content is built in Phase 2C. */
export function ComingSoon({ title, icon = "construct-outline" }: { title: string; icon?: IconName }) {
  return <EmptyState title={title} message="This screen is being built. The navigation, session and payment flows around it are live." fallbackIcon={icon} />;
}
