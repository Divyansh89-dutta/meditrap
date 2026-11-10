import { Stack } from "expo-router";
import { useTheme } from "@theme";

/** Each role's root: its tab bar plus any full-screen detail/form screens pushed on top of it. */
export function RoleStack() {
  const t = useTheme();
  return <Stack screenOptions={{ headerShown: false, animation: "slide_from_right", contentStyle: { backgroundColor: t.colors.background } }} />;
}
