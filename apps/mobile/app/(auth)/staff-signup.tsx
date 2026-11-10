import { useRouter } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { z } from "zod";
import type { PickedImage } from "@api/form";
import { useWorkplaces } from "@api/hooks/useWorkplaces";
import { ConsentRow } from "@features/auth/ConsentRow";
import { ImagePickerField } from "@features/auth/ImagePickerField";
import { SuccessPanel } from "@features/auth/SuccessPanel";
import { useSignupWizard } from "@features/auth/useSignupWizard";
import { email, phone, required, withConfirm } from "@features/auth/validation";
import { WizardShell } from "@features/auth/WizardShell";
import { useTheme } from "@theme";
import { useDebounce } from "@utils/useDebounce";
import { Chip, Icon, Input, ListItem, SearchBar, Skeleton, Text } from "@ui";

interface V extends Record<string, unknown> {
  workForType: "stockist" | "medical"; workForId: string; workForName: string;
  fullName: string; contact: string; address: string; currentWorkingPlace: string;
  email: string; password: string; confirm: string;
  image: PickedImage | null; aadharCard: PickedImage | null; consent: boolean;
}

const schemas = [
  z.object({ workForId: z.string().min(1, "Pick your workplace from the list") }),
  withConfirm({ email, fullName: required("your full name", 2, 120), contact: phone }),
  z.object({
    image: z.custom<PickedImage>((v) => !!v, "Add your photo"),
    aadharCard: z.custom<PickedImage>((v) => !!v, "Add a photo of your ID"),
    consent: z.literal(true, { errorMap: () => ({ message: "You must accept to continue" }) }),
  }),
];

function WorkplacePicker({ type, value, onPick, error }: { type: V["workForType"]; value: string; onPick: (id: string, name: string) => void; error?: string }) {
  const t = useTheme();
  const [q, setQ] = useState("");
  const query = useDebounce(q, 350);
  const { data, isFetching } = useWorkplaces(type, query);
  return (
    <View style={{ gap: t.spacing.md }}>
      <SearchBar value={q} onChangeText={setQ} placeholder={type === "stockist" ? "Search your stockist" : "Search your pharmacy"} />
      {query.trim().length < 2 && <Text variant="bodySmall" color="textSecondary">Type at least 2 letters of the name.</Text>}
      {isFetching && <Skeleton height={64} radius={16} />}
      {data?.length === 0 && !isFetching && <Text variant="bodyMedium" color="textSecondary">No approved {type === "stockist" ? "stockists" : "pharmacies"} found. Ask them to register first.</Text>}
      {data?.map((w) => (
        <ListItem key={w._id} title={w.name} subtitle={w.city} onPress={() => onPick(w._id, w.name)} trailing={value === w._id ? <Icon name="checkmark-circle" size={22} color="primaryText" /> : undefined} />
      ))}
      {error && <Text variant="bodySmall" color="errorText" accessibilityLiveRegion="polite">{error}</Text>}
    </View>
  );
}

export default function StaffSignup() {
  const router = useRouter();
  const t = useTheme();
  const w = useSignupWizard<V>({
    kind: "staff",
    initial: { workForType: "stockist", workForId: "", workForName: "", fullName: "", contact: "", address: "", currentWorkingPlace: "", email: "", password: "", confirm: "", image: null, aadharCard: null, consent: false },
    stepSchemas: schemas,
    stepFields: [["workForId"], ["fullName", "contact", "email", "password", "confirm"], ["image", "aadharCard"]],
    toPayload: (v) => ({
      fields: { workForType: v.workForType, workForId: v.workForId, fullName: v.fullName, contact: v.contact, address: v.address, currentWorkingPlace: v.currentWorkingPlace, email: v.email.trim(), password: v.password },
      files: { image: v.image, aadharCard: v.aadharCard },
    }),
  });

  if (w.done) return <SuccessPanel title="Request sent" message={w.done.message} onDone={() => router.replace("/")} />;

  return (
    <WizardShell
      title="Join as staff"
      step={w.step}
      onStepChange={w.setStep}
      validateStep={w.validateStep}
      onSubmit={w.submit}
      submitting={w.submitting}
      submitLabel="Send request"
      onExit={() => router.back()}
      steps={[
        { title: "Where do you work?", content: (<>
          <View style={{ flexDirection: "row", gap: t.spacing.sm }}>
            <Chip label="Stockist" selected={w.values.workForType === "stockist"} onPress={() => { w.set("workForType")("stockist"); w.set("workForId")(""); }} />
            <Chip label="Pharmacy" selected={w.values.workForType === "medical"} onPress={() => { w.set("workForType")("medical"); w.set("workForId")(""); }} />
          </View>
          <WorkplacePicker type={w.values.workForType} value={w.values.workForId} error={w.errors.workForId} onPick={(id, name) => { w.set("workForId")(id); w.set("workForName")(name); }} />
        </>) },
        { title: "Your details", content: (<>
          <Input label="Full name" {...w.bind("fullName")} leftIcon="person-outline" autoComplete="name" />
          <Input label="Phone number" {...w.bind("contact")} leftIcon="call-outline" keyboardType="phone-pad" autoComplete="tel" />
          <Input label="Email" {...w.bind("email")} leftIcon="mail-outline" keyboardType="email-address" autoCapitalize="none" autoComplete="email" />
          <Input label="Password" {...w.bind("password")} leftIcon="lock-closed-outline" secureTextEntry helper="At least 8 characters" autoComplete="new-password" />
          <Input label="Confirm password" {...w.bind("confirm")} leftIcon="lock-closed-outline" secureTextEntry />
        </>) },
        { title: "Verification", content: (<>
          <ImagePickerField label="Your photo" value={w.values.image} onChange={w.set("image")} error={w.errors.image} />
          <ImagePickerField label="ID document photo" hint="Only Meditrap admins can view it." value={w.values.aadharCard} onChange={w.set("aadharCard")} error={w.errors.aadharCard} />
          <ConsentRow value={w.values.consent} onChange={w.set("consent")} error={w.errors.consent} />
        </>) },
      ]}
    />
  );
}
