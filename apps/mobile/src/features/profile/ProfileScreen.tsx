import { useRouter } from "expo-router";
import { useState, type ReactNode } from "react";
import { View } from "react-native";
import { errorMessage } from "@api/errors";
import { useLogout } from "@api/hooks/useAuth";
import { useDeleteAccount } from "@api/hooks/useUser";
import { displayName } from "@api/types";
import { ROLE_META } from "@features/auth/roles";
import { AccountStatusCard } from "@features/home/AccountStatusCard";
import { TabScreen } from "@features/navigation/TabScreen";
import { useAuthStore } from "@store/authStore";
import { useThemeStore, type ThemePreference } from "@store/themeStore";
import { useTheme } from "@theme";
import { Avatar, Badge, Button, Card, Chip, Input, Modal, Text, toast } from "@ui";

const THEMES: { key: ThemePreference; label: string }[] = [{ key: "system", label: "System" }, { key: "light", label: "Light" }, { key: "dark", label: "Dark" }];

export default function ProfileScreen({ extras }: { extras?: ReactNode }) {
  const t = useTheme();
  const router = useRouter();
  const user = useAuthStore((s) => s.user);
  const role = useAuthStore((s) => s.role);
  const { preference, setPreference } = useThemeStore();
  const logout = useLogout();
  const del = useDeleteAccount();
  const [confirmOut, setConfirmOut] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [pw, setPw] = useState("");
  const [pwError, setPwError] = useState<string | null>(null);
  const subscriber = role === "medical_owner" || role === "purchaser";
  const name = displayName(user);

  const deleteAccount = () => {
    if (!pw) return setPwError("Enter your password to confirm");
    del.mutate(pw, {
      onSuccess: () => toast.success("Account deleted", { message: "Your data has been removed." }),
      onError: (e) => setPwError(errorMessage(e)),
    });
  };

  return (
    <TabScreen title="Profile">
      <Card variant="glass">
        <View style={{ flexDirection: "row", alignItems: "center", gap: t.spacing.lg }}>
          <Avatar name={name} size={64} />
          <View style={{ flex: 1, gap: 4 }}>
            <Text variant="titleLarge" numberOfLines={1}>{name}</Text>
            {user?.email && <Text variant="bodyMedium" color="textSecondary" numberOfLines={1}>{user.email}</Text>}
            {role && <Badge label={ROLE_META[role].label} tone="primary" />}
          </View>
        </View>
      </Card>

      {extras}

      {subscriber && (
        <>
          <AccountStatusCard />
          <Button label="Manage subscription" variant="outline" leftIcon="card-outline" onPress={() => router.push("/subscription-plans")} />
        </>
      )}

      <View style={{ gap: t.spacing.md }}>
        <Text variant="labelSmall" color="textSecondary">Appearance</Text>
        <View style={{ flexDirection: "row", gap: t.spacing.sm }}>
          {THEMES.map((o) => <Chip key={o.key} label={o.label} selected={preference === o.key} onPress={() => setPreference(o.key)} />)}
        </View>
      </View>

      <View style={{ gap: t.spacing.md, marginTop: t.spacing.md }}>
        <Button label="Sign out" variant="secondary" leftIcon="log-out-outline" onPress={() => setConfirmOut(true)} />
        <Button label="Delete my account" variant="ghost" leftIcon="trash-outline" onPress={() => { setPw(""); setPwError(null); setConfirmDelete(true); }} />
      </View>

      <Modal visible={confirmOut} onClose={() => setConfirmOut(false)} title="Sign out?" message="You'll need to sign in again to use Meditrap.">
        <View style={{ gap: t.spacing.sm, marginTop: t.spacing.sm }}>
          <Button label="Sign out" loading={logout.isPending} onPress={() => logout.mutate()} />
          <Button label="Cancel" variant="ghost" onPress={() => setConfirmOut(false)} />
        </View>
      </Modal>

      <Modal visible={confirmDelete} onClose={() => setConfirmDelete(false)} title="Delete your account?" message="This permanently removes your profile, documents and sign-in. Payment records are kept for accounting. This cannot be undone.">
        <View style={{ gap: t.spacing.md, marginTop: t.spacing.sm }}>
          <Input label="Confirm with your password" value={pw} onChangeText={(v) => { setPw(v); setPwError(null); }} error={pwError} secureTextEntry />
          <Button label="Delete permanently" variant="danger" loading={del.isPending} onPress={deleteAccount} />
          <Button label="Cancel" variant="ghost" onPress={() => setConfirmDelete(false)} />
        </View>
      </Modal>
    </TabScreen>
  );
}
