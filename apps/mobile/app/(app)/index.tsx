import { Redirect } from "expo-router";
import { useAuthStore } from "@store/authStore";

const HOME = { medical_owner: "/medical", stockist: "/stockist", purchaser: "/purchaser", staff: "/staff", admin: "/admin" } as const;

/** "/" for a signed-in user: send them to their role's home. */
export default function AppIndex() {
  const role = useAuthStore((s) => s.role);
  return <Redirect href={role ? HOME[role] : "/"} />;
}
