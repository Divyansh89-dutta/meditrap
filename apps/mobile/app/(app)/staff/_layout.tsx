import { RoleTabs } from "@features/navigation/RoleTabs";

export default function StaffTabs() {
  return (
    <RoleTabs
      tabs={[
        { name: "index", title: "Dashboard", icon: "grid-outline", iconActive: "grid" },
        { name: "profile", title: "Profile", icon: "person-outline", iconActive: "person" },
      ]}
    />
  );
}
