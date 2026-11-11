import { useEffect, useState } from "react";
import { Pressable, View } from "react-native";
import Animated, { FadeInDown, FadeOutRight, LinearTransition } from "react-native-reanimated";
import { useMedicines } from "@api/hooks/useCatalog";
import { useTheme } from "@theme";
import { haptic } from "@utils/haptics";
import { analytics, AnalyticsEvents } from "@utils/analytics";
import { useDebounce } from "@utils/useDebounce";
import { Button, Icon, IconButton, Input, Text } from "@ui";

export interface EditorItem { id: string; name: string; qty: number; description?: string }
export const newItem = (): EditorItem => ({ id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, name: "", qty: 1 });

function Suggestions({ query, onPick }: { query: string; onPick: (name: string) => void }) {
  const t = useTheme();
  const q = useDebounce(query.trim(), 300);
  const settled = useDebounce(query.trim(), 1000); // analytics only: one event per finished search, not per pause
  useEffect(() => { if (settled.length >= 2) analytics.track(AnalyticsEvents.SEARCH_MEDICINE, { query: settled.toLowerCase() }); }, [settled]);
  const { items } = useMedicines(q, { enabled: q.length >= 2, limit: 6 });
  if (q.length < 2 || items.length === 0) return null;
  return (
    <View style={{ borderRadius: t.radius.md, borderWidth: 1, borderColor: t.colors.border, backgroundColor: t.colors.surface, overflow: "hidden" }} accessibilityLabel="Medicine suggestions">
      {items.map((m) => (
        <Pressable key={m._id} accessibilityRole="button" accessibilityLabel={`Use ${m.name}`} onPress={() => { haptic.selection(); onPick(m.name); }} style={{ paddingVertical: 10, paddingHorizontal: t.spacing.lg, flexDirection: "row", alignItems: "center", gap: t.spacing.sm }}>
          <Icon name="medkit-outline" size={16} color="primaryText" />
          <View style={{ flex: 1 }}>
            <Text variant="bodyLarge" numberOfLines={1}>{m.name}</Text>
            {(m.genericName || m.companyName) && <Text variant="bodySmall" color="textSecondary" numberOfLines={1}>{[m.genericName, m.companyName].filter(Boolean).join(" · ")}</Text>}
          </View>
        </Pressable>
      ))}
    </View>
  );
}

interface Props {
  items: EditorItem[];
  onChange: (items: EditorItem[]) => void;
  errors?: Record<string, string>;
  withDescription?: boolean;
  /** Suggest catalogue medicines as you type. */
  autocomplete?: boolean;
  nameLabel?: string;
  max?: number;
}

/** Add/remove rows (animated), each with a name (+ suggestions), quantity stepper, and optional note. */
export function ItemsEditor({ items, onChange, errors = {}, withDescription, autocomplete, nameLabel = "Medicine name", max = 50 }: Props) {
  const t = useTheme();
  const [focused, setFocused] = useState<string | null>(null);
  const patch = (id: string, p: Partial<EditorItem>) => onChange(items.map((i) => (i.id === id ? { ...i, ...p } : i)));

  return (
    <View style={{ gap: t.spacing.md }}>
      {items.map((it, idx) => (
        <Animated.View
          key={it.id}
          entering={FadeInDown.springify().damping(18)}
          exiting={FadeOutRight.duration(180)}
          layout={LinearTransition.springify().damping(20)}
          style={{ gap: t.spacing.sm, padding: t.spacing.md, borderRadius: t.radius.lg, borderWidth: 1, borderColor: t.colors.border, backgroundColor: t.colors.surface }}
        >
          <Input label={`${nameLabel} ${idx + 1}`} value={it.name} onChangeText={(name) => patch(it.id, { name })} error={errors[`${it.id}.name`]} onFocus={() => setFocused(it.id)} onBlur={() => setTimeout(() => setFocused((f) => (f === it.id ? null : f)), 200)} autoCapitalize="words" />
          {autocomplete && focused === it.id && <Suggestions query={it.name} onPick={(name) => { patch(it.id, { name }); setFocused(null); }} />}
          {withDescription && <Input label="Details (optional)" value={it.description ?? ""} onChangeText={(description) => patch(it.id, { description })} />}
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: t.spacing.sm }} accessibilityRole="adjustable" accessibilityLabel={`Quantity ${it.qty}`} accessibilityValue={{ now: it.qty, min: 1 }}>
              <IconButton icon="remove" variant="tonal" size={40} accessibilityLabel="Decrease quantity" onPress={() => patch(it.id, { qty: Math.max(1, it.qty - 1) })} disabled={it.qty <= 1} />
              <Text variant="titleLarge" style={{ minWidth: 44, textAlign: "center" }}>{it.qty}</Text>
              <IconButton icon="add" variant="tonal" size={40} accessibilityLabel="Increase quantity" onPress={() => patch(it.id, { qty: Math.min(100_000, it.qty + 1) })} />
            </View>
            {items.length > 1 && <IconButton icon="trash-outline" accessibilityLabel={`Remove item ${idx + 1}`} size={40} onPress={() => onChange(items.filter((i) => i.id !== it.id))} />}
          </View>
        </Animated.View>
      ))}
      {items.length < max && <Button label="Add another" leftIcon="add" variant="outline" size="sm" fullWidth={false} onPress={() => onChange([...items, newItem()])} />}
    </View>
  );
}
