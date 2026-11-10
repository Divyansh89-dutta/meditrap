import { RoleTabs } from "@features/navigation/RoleTabs";

export default function AdminTabs() {
  return (
    <RoleTabs
      tabs={[
        { name: "index", title: "Dashboard", icon: "speedometer-outline", iconActive: "speedometer" },
        { name: "users", title: "Users", icon: "people-outline", iconActive: "people" },
        { name: "stockists", title: "Stockists", icon: "cube-outline", iconActive: "cube" },
        { name: "manage", title: "Manage", icon: "options-outline", iconActive: "options" },
        { name: "profile", title: "Profile", icon: "person-outline", iconActive: "person" },
      ]}
    />
  );
}
