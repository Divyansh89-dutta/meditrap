import { useAuthStore } from "@store/authStore";
import { displayName } from "@api/types";
import { ComingSoon } from "@features/home/ComingSoon";
import { TabScreen } from "@features/navigation/TabScreen";

export default function Home() {
  const name = displayName(useAuthStore((s) => s.user));
  return (
    <TabScreen title={`Hello, ${name.split(" ")[0]}`} subtitle="Your supplier dashboard">
      <ComingSoon title="Your supplier dashboard" icon="grid-outline" />
    </TabScreen>
  );
}
