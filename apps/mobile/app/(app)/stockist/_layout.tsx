import { RoleTabs } from "@features/navigation/RoleTabs";

export default function StockistTabs() {
  return (
    <RoleTabs
      tabs={[
        { name: "index", title: "Dashboard", icon: "grid-outline", iconActive: "grid" },
        { name: "inbox", title: "Demand inbox", icon: "mail-unread-outline", iconActive: "mail-unread" },
        { name: "profile", title: "Profile", icon: "person-outline", iconActive: "person" },
      ]}
    />
  );
}
