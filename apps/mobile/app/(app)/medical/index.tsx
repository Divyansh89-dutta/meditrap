import { useAuthStore } from "@store/authStore";
import { displayName } from "@api/types";
import { AccountStatusCard } from "@features/home/AccountStatusCard";
import { ComingSoon } from "@features/home/ComingSoon";
import { TabScreen } from "@features/navigation/TabScreen";

export default function Home() {
  const name = displayName(useAuthStore((s) => s.user));
  return (
    <TabScreen title={`Hello, ${name.split(" ")[0]}`} subtitle="Your pharmacy">
      <AccountStatusCard />
      <ComingSoon title="Your pharmacy" icon="grid-outline" />
    </TabScreen>
  );
}
