import { Ionicons } from "@expo/vector-icons";
import { Tabs } from "expo-router";
import type { IconName } from "@ui";
import { TabBar } from "@ui";

export interface TabDef {
  name: string;
  title: string;
  icon: IconName;
  /** Filled variant shown when active. */
  iconActive: IconName;
  /** Red dot on the tab: something here needs the user (e.g. the subscription is ending). */
  dot?: boolean;
}

/** Floating animated tab bar for one role's tab group. */
export function RoleTabs({ tabs }: { tabs: TabDef[] }) {
  return (
    <Tabs tabBar={(p) => <TabBar {...p} />} screenOptions={{ headerShown: false, lazy: true, animation: "fade" }}>
      {tabs.map((t) => (
        <Tabs.Screen
          key={t.name}
          name={t.name}
          options={{ title: t.title, tabBarBadge: t.dot ? "" : undefined, tabBarIcon: ({ color, size, focused }) => <Ionicons name={focused ? t.iconActive : t.icon} size={size} color={color} /> }}
        />
      ))}
    </Tabs>
  );
}
