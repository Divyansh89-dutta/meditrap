import { needsAttention, subscriptionNotice } from "@features/billing/subscriptionNotice";
import { useAuthStore } from "@store/authStore";
import { RoleTabs } from "@features/navigation/RoleTabs";

export default function MedicalTabs() {
  const nudge = needsAttention(subscriptionNotice(useAuthStore((s) => s.access))); // dot on Profile while the plan or trial is ending
  return (
    <RoleTabs
      tabs={[
        { name: "index", title: "Home", icon: "home-outline", iconActive: "home" },
        { name: "demands", title: "Demands", icon: "document-text-outline", iconActive: "document-text" },
        { name: "urgent", title: "Urgent", icon: "flash-outline", iconActive: "flash" },
        { name: "profile", title: "Profile", icon: "person-outline", iconActive: "person", dot: nudge },
      ]}
    />
  );
}
