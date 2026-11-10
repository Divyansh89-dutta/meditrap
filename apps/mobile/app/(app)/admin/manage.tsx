import { ComingSoon } from "@features/home/ComingSoon";
import { TabScreen } from "@features/navigation/TabScreen";

export default function Screen() {
  return (
    <TabScreen title="Manage">
      <ComingSoon title="Manage" icon="options-outline" />
    </TabScreen>
  );
}
