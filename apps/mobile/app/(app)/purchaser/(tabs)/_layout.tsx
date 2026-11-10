import { RoleTabs } from "@features/navigation/RoleTabs";

export default function PurchaserTabs() {
  return (
    <RoleTabs
      tabs={[
        { name: "index", title: "Home", icon: "home-outline", iconActive: "home" },
        { name: "urgent", title: "Urgent requests", icon: "flash-outline", iconActive: "flash" },
        { name: "profile", title: "Profile", icon: "person-outline", iconActive: "person" },
      ]}
    />
  );
}
