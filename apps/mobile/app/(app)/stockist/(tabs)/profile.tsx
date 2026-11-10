import ProfileScreen from "@features/profile/ProfileScreen";
import { StockistProfileExtras } from "@features/stockist/StockistProfileExtras";

export default function StockistProfile() {
  return <ProfileScreen extras={<StockistProfileExtras />} />;
}
