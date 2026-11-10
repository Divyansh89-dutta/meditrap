import { Redirect, useRouter } from "expo-router";
import { useState, type ReactNode } from "react";
import { View } from "react-native";
import Animated, { useAnimatedScrollHandler, useSharedValue } from "react-native-reanimated";
import { useTheme } from "@theme";
import { useThemeStore, type ThemePreference } from "@store/themeStore";
import {
  AnimatedList, Avatar, Badge, BottomSheet, Button, Card, Chip, Divider, EmptyState, Header, IconButton, Input, ListItem,
  Modal, PlanCard, ProgressBar, SearchBar, Skeleton, SkeletonRow, SkeletonText, StatCard, StatusBadge, Text, toast,
} from "@ui";

/** Living documentation of the design system. Dev builds only. */
export default function Gallery() {
  if (!__DEV__) return <Redirect href="/" />;
  return <GalleryScreen />;
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  const t = useTheme();
  return (
    <View style={{ gap: t.spacing.md }}>
      <Text variant="labelSmall" color="textSecondary">{title}</Text>
      {children}
    </View>
  );
}

function GalleryScreen() {
  const t = useTheme();
  const router = useRouter();
  const scrollY = useSharedValue(0);
  const onScroll = useAnimatedScrollHandler((e) => { scrollY.value = e.contentOffset.y; });
  const { preference, setPreference } = useThemeStore();

  const [email, setEmail] = useState("");
  const [pw, setPw] = useState("");
  const [showError, setShowError] = useState(false);
  const [q, setQ] = useState("");
  const [plan, setPlan] = useState("yearly");
  const [role, setRole] = useState("Medical owner");
  const [modal, setModal] = useState(false);
  const [sheet, setSheet] = useState(false);
  const [items, setItems] = useState(["Dolo 650", "Paracetamol 500", "Insulin glargine"]);

  return (
    <View style={{ flex: 1 }}>
      <Header title="Design system" subtitle="Components, tokens & motion" onBack={() => router.back()} scrollY={scrollY} right={<IconButton icon={t.isDark ? "sunny" : "moon"} accessibilityLabel="Toggle theme" onPress={() => setPreference(t.isDark ? "light" : "dark")} />} />
      <Animated.ScrollView onScroll={onScroll} scrollEventThrottle={16} contentContainerStyle={{ padding: t.spacing.lg, gap: t.spacing.xxl, paddingBottom: 96 }} keyboardShouldPersistTaps="handled">
        <Section title="Theme">
          <View style={{ flexDirection: "row", gap: t.spacing.sm }}>
            {(["system", "light", "dark"] as ThemePreference[]).map((p) => <Chip key={p} label={p} selected={preference === p} onPress={() => setPreference(p)} />)}
          </View>
        </Section>

        <Section title="Typography">
          <Text variant="displayLarge">Display large</Text>
          <Text variant="headlineLarge">Headline large</Text>
          <Text variant="titleLarge">Title large</Text>
          <Text variant="bodyLarge">Body large — the quick brown fox jumps over the lazy dog.</Text>
          <Text variant="bodyMedium" color="textSecondary">Body medium secondary — supporting copy.</Text>
          <Text variant="labelSmall" color="primaryText">Label small</Text>
        </Section>

        <Section title="Buttons">
          <Button label="Create demand" leftIcon="add" />
          <Button label="Secondary" variant="secondary" />
          <Button label="Outline" variant="outline" />
          <View style={{ flexDirection: "row", gap: t.spacing.md }}>
            <Button label="Ghost" variant="ghost" fullWidth={false} size="sm" />
            <Button label="Delete" variant="danger" fullWidth={false} size="sm" leftIcon="trash-outline" />
            <Button label="Loading" loading fullWidth={false} size="sm" />
            <Button label="Disabled" disabled fullWidth={false} size="sm" />
          </View>
          <View style={{ flexDirection: "row", gap: t.spacing.md }}>
            <IconButton icon="notifications-outline" accessibilityLabel="Notifications" variant="tonal" />
            <IconButton icon="add" accessibilityLabel="Add" variant="filled" />
            <IconButton icon="settings-outline" accessibilityLabel="Settings" />
          </View>
        </Section>

        <Section title="Inputs">
          <Input label="Email" value={email} onChangeText={setEmail} leftIcon="mail-outline" keyboardType="email-address" autoCapitalize="none" error={showError ? "Enter a valid email address" : null} />
          <Input label="Password" value={pw} onChangeText={setPw} leftIcon="lock-closed-outline" secureTextEntry helper="At least 8 characters" />
          <Button label={showError ? "Clear error" : "Trigger error (shake)"} variant="outline" size="sm" onPress={() => setShowError((v) => !v)} />
          <SearchBar value={q} onChangeText={setQ} placeholder="Search medicines" />
        </Section>

        <Section title="Chips, badges & avatars">
          <View style={{ flexDirection: "row", gap: t.spacing.sm, flexWrap: "wrap" }}>
            {["Medical owner", "Stockist", "Purchaser", "Staff"].map((r) => <Chip key={r} label={r} selected={role === r} onPress={() => setRole(r)} icon={role === r ? "checkmark" : undefined} />)}
          </View>
          <View style={{ flexDirection: "row", gap: t.spacing.sm, flexWrap: "wrap" }}>
            <StatusBadge status="active" /><StatusBadge status="pending" /><StatusBadge status="dispatched" /><StatusBadge status="declined" /><StatusBadge status="pending_admin_verification" /><StatusBadge status="refunded" />
            <Badge label="Live" tone="success" pulse />
          </View>
          <View style={{ flexDirection: "row", gap: t.spacing.lg }}>
            <Avatar name="Asha Kumar" online />
            <Avatar name="City Pharmacy" online={false} />
            <Avatar name="Ravi" size={56} />
            <Avatar name="Wholesale Co" size={32} />
          </View>
        </Section>

        <Section title="Cards & stats">
          <View style={{ flexDirection: "row", gap: t.spacing.md }}>
            <StatCard label="Demands" value={128} icon="document-text-outline" index={0} />
            <StatCard label="Revenue" value={48200} prefix="₹" icon="cash-outline" index={1} />
          </View>
          <Card variant="glass"><Text variant="titleMedium">Glass card</Text><Text variant="bodyMedium" color="textSecondary">Translucent surface with a teal border.</Text></Card>
          <Card variant="outline" onPress={() => toast.info("Card pressed")}><Text variant="titleMedium">Tappable outline card</Text><Text variant="bodyMedium" color="textSecondary">Springs on press.</Text></Card>
        </Section>

        <Section title="Progress & loading">
          <ProgressBar progress={0.72} accessibilityLabel="Trial used" />
          <ProgressBar progress={0.15} tone="warning" />
          <SkeletonRow /><SkeletonRow />
          <Skeleton height={96} radius={16} />
          <SkeletonText />
        </Section>

        <Section title="Swipeable list (swipe left)">
          <AnimatedList
            scrollEnabled={false}
            data={items}
            keyExtractor={(i) => i}
            contentContainerStyle={{ padding: 0 }}
            renderItem={({ item }) => (
              <ListItem
                title={item}
                subtitle="Sent to 2 stockists"
                leading={<Avatar name={item} size={40} />}
                trailing={<StatusBadge status="sent" />}
                chevron
                rightActions={[
                  { label: "Accept", icon: "checkmark", tone: "success", onPress: () => toast.success(`Accepted ${item}`) },
                  { label: "Remove", icon: "trash-outline", tone: "error", onPress: () => setItems((l) => l.filter((x) => x !== item)) },
                ]}
              />
            )}
          />
        </Section>

        <Section title="Plans">
          <PlanCard label="1 Month" price="₹300" selected={plan === "monthly"} onSelect={() => setPlan("monthly")} index={0} />
          <PlanCard label="3 Months" price="₹600" perMonth="₹200 / month" selected={plan === "quarterly"} onSelect={() => setPlan("quarterly")} index={1} />
          <PlanCard label="12 Months" price="₹1,200" perMonth="₹100 / month" badge="Best value" selected={plan === "yearly"} onSelect={() => setPlan("yearly")} index={2} />
        </Section>

        <Section title="Feedback">
          <View style={{ flexDirection: "row", gap: t.spacing.sm, flexWrap: "wrap" }}>
            <Button label="Success" size="sm" fullWidth={false} variant="secondary" onPress={() => toast.success("Demand sent", { message: "2 stockists notified" })} />
            <Button label="Error" size="sm" fullWidth={false} variant="secondary" onPress={() => toast.error("Payment failed", { message: "Your bank declined the payment." })} />
            <Button label="Warning" size="sm" fullWidth={false} variant="secondary" onPress={() => toast.warning("Trial ends in 3 days")} />
            <Button label="Dialog" size="sm" fullWidth={false} variant="outline" onPress={() => setModal(true)} />
            <Button label="Sheet" size="sm" fullWidth={false} variant="outline" onPress={() => setSheet(true)} />
          </View>
          <Divider label="or" />
          <Card variant="outline"><EmptyState title="No demands yet" message="Create your first demand and we'll match it with stockists." action={{ label: "Create demand", onPress: () => toast.info("Create demand") }} /></Card>
        </Section>
      </Animated.ScrollView>

      <Modal visible={modal} onClose={() => setModal(false)} title="Delete account?" message="This permanently removes your data. This cannot be undone.">
        <View style={{ gap: t.spacing.sm, marginTop: t.spacing.sm }}>
          <Button label="Delete my account" variant="danger" onPress={() => { setModal(false); toast.error("Account deleted"); }} />
          <Button label="Cancel" variant="ghost" onPress={() => setModal(false)} />
        </View>
      </Modal>
      <BottomSheet visible={sheet} onClose={() => setSheet(false)} title="Filters" snapPoints={[0.4, 0.8]}>
        <View style={{ gap: t.spacing.md }}>
          <Text variant="bodyMedium" color="textSecondary">Drag the handle to resize, or fling it down to close.</Text>
          <View style={{ flexDirection: "row", gap: t.spacing.sm, flexWrap: "wrap" }}>{["Pending", "Accepted", "Dispatched", "Completed"].map((s) => <Chip key={s} label={s} />)}</View>
          <Button label="Apply filters" onPress={() => setSheet(false)} />
        </View>
      </BottomSheet>
    </View>
  );
}
