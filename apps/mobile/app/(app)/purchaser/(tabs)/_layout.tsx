import { needsAttention, subscriptionNotice } from "@features/billing/subscriptionNotice";
import { useAuthStore } from "@store/authStore";
import { RoleTabs } from "@features/navigation/RoleTabs";

export default function PurchaserTabs() {
  const nudge = needsAttention(subscriptionNotice(useAuthStore((s) => s.access))); // dot on Profile while the plan or trial is ending
  return (
    <RoleTabs
      tabs={[
        { name: "index", title: "Home", icon: "home-outline", iconActive: "home" },
        { name: "urgent", title: "Urgent requests", icon: "flash-outline", iconActive: "flash" },
        { name: "profile", title: "Profile", icon: "person-outline", iconActive: "person", dot: nudge },
      ]}
    />
  );
}
