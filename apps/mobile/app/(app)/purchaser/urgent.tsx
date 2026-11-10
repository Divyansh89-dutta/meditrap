import { ComingSoon } from "@features/home/ComingSoon";
import { TabScreen } from "@features/navigation/TabScreen";

export default function Screen() {
  return (
    <TabScreen title="Urgent requests">
      <ComingSoon title="Urgent requests" icon="flash-outline" />
    </TabScreen>
  );
}
