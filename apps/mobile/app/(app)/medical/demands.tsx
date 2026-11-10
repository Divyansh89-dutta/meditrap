import { ComingSoon } from "@features/home/ComingSoon";
import { TabScreen } from "@features/navigation/TabScreen";

export default function Screen() {
  return (
    <TabScreen title="Demands">
      <ComingSoon title="Demands" icon="document-text-outline" />
    </TabScreen>
  );
}
