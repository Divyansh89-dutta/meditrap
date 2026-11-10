import { useState } from "react";
import { View } from "react-native";
import { useStockists } from "@api/hooks/usePeople";
import { useTheme } from "@theme";
import { useDebounce } from "@utils/useDebounce";
import { Icon, ListItem, SearchBar, Skeleton, Text } from "@ui";

interface Props {
  /** Selected stockist ids. */
  value: string[];
  onChange: (ids: string[]) => void;
  multiple?: boolean;
  label?: string;
}

/** Searchable list of approved stockists to pick from (single or multi). Lives inside a FormSheet. */
export function StockistPicker({ value, onChange, multiple, label = "Stockists" }: Props) {
  const t = useTheme();
  const [q, setQ] = useState("");
  const { items, isPending } = useStockists({ search: useDebounce(q, 300), status: "approved" });
  const toggle = (id: string) => onChange(multiple ? (value.includes(id) ? value.filter((v) => v !== id) : [...value, id]) : [id]);
  return (
    <View style={{ gap: t.spacing.md }}>
      <Text variant="labelLarge">{label}{multiple && value.length ? ` (${value.length} selected)` : ""}</Text>
      <SearchBar value={q} onChangeText={setQ} placeholder="Search stockists" />
      {isPending && <Skeleton height={64} radius={16} />}
      {items.map((s) => (
        <ListItem key={s._id} title={s.name} subtitle={s.address?.city} onPress={() => toggle(s._id)} trailing={value.includes(s._id) ? <Icon name="checkmark-circle" size={22} color="primaryText" /> : <Icon name="ellipse-outline" size={22} color="textSecondary" />} />
      ))}
      {!isPending && items.length === 0 && <Text variant="bodyMedium" color="textSecondary">No approved stockists found.</Text>}
    </View>
  );
}
