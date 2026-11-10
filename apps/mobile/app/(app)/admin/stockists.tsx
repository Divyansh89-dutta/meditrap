import { ComingSoon } from "@features/home/ComingSoon";
import { TabScreen } from "@features/navigation/TabScreen";

export default function Screen() {
  return (
    <TabScreen title="Stockists">
      <ComingSoon title="Stockists" icon="cube-outline" />
    </TabScreen>
  );
}
