import { ComingSoon } from "@features/home/ComingSoon";
import { TabScreen } from "@features/navigation/TabScreen";

export default function Screen() {
  return (
    <TabScreen title="Demand inbox">
      <ComingSoon title="Demand inbox" icon="mail-unread-outline" />
    </TabScreen>
  );
}
