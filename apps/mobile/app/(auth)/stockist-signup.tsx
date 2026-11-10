import { useRouter } from "expo-router";
import { z } from "zod";
import type { PickedImage } from "@api/form";
import { ConsentRow } from "@features/auth/ConsentRow";
import { ImagePickerField } from "@features/auth/ImagePickerField";
import { SuccessPanel } from "@features/auth/SuccessPanel";
import { useSignupWizard } from "@features/auth/useSignupWizard";
import { email, phone, required, withConfirm } from "@features/auth/validation";
import { WizardShell } from "@features/auth/WizardShell";
import { Input } from "@ui";

interface V extends Record<string, unknown> {
  name: string; contactPerson: string; phone: string; licenseNumber: string;
  street: string; city: string; state: string; pincode: string;
  email: string; password: string; confirm: string;
  licenseImage: PickedImage | null; consent: boolean;
}

const schemas = [
  z.object({ name: required("the business name", 2, 120), contactPerson: z.string().trim().max(120), phone, licenseNumber: required("your licence number", 4, 60) }),
  z.object({ street: z.string().trim().max(200), city: required("the city", 2, 120), state: required("the state", 2, 120), pincode: z.string().trim().regex(/^([0-9]{4,10})?$/, "Enter a valid pincode") }),
  withConfirm({ email }).and(z.object({ consent: z.literal(true, { errorMap: () => ({ message: "You must accept to continue" }) }) })),
];

export default function StockistSignup() {
  const router = useRouter();
  const w = useSignupWizard<V>({
    kind: "stockist",
    initial: { name: "", contactPerson: "", phone: "", licenseNumber: "", street: "", city: "", state: "", pincode: "", email: "", password: "", confirm: "", licenseImage: null, consent: false },
    stepSchemas: schemas,
    stepFields: [["name", "contactPerson", "phone", "licenseNumber"], ["street", "city", "state", "pincode"], ["email", "password", "confirm"]],
    toPayload: (v) => ({
      fields: { name: v.name, contactPerson: v.contactPerson, phone: v.phone, licenseNumber: v.licenseNumber, street: v.street, city: v.city, state: v.state, pincode: v.pincode, email: v.email.trim(), password: v.password },
      files: { licenseImage: v.licenseImage },
    }),
  });

  if (w.done) return <SuccessPanel title="Registration received" message={w.done.message} onDone={() => router.replace("/")} />;

  return (
    <WizardShell
      title="Register as stockist"
      step={w.step}
      onStepChange={w.setStep}
      validateStep={w.validateStep}
      onSubmit={w.submit}
      submitting={w.submitting}
      submitLabel="Submit for approval"
      onExit={() => router.back()}
      steps={[
        { title: "Your business", content: (<>
          <Input label="Business name" {...w.bind("name")} leftIcon="business-outline" />
          <Input label="Contact person" {...w.bind("contactPerson")} leftIcon="person-outline" autoComplete="name" />
          <Input label="Phone number" {...w.bind("phone")} leftIcon="call-outline" keyboardType="phone-pad" autoComplete="tel" />
          <Input label="Drug licence number" {...w.bind("licenseNumber")} leftIcon="document-text-outline" autoCapitalize="characters" />
        </>) },
        { title: "Location", content: (<>
          <Input label="Street address" {...w.bind("street")} leftIcon="location-outline" />
          <Input label="City" {...w.bind("city")} leftIcon="map-outline" />
          <Input label="State" {...w.bind("state")} leftIcon="flag-outline" />
          <Input label="Pincode" {...w.bind("pincode")} leftIcon="pin-outline" keyboardType="number-pad" />
        </>) },
        { title: "Account", content: (<>
          <Input label="Email" {...w.bind("email")} leftIcon="mail-outline" keyboardType="email-address" autoCapitalize="none" autoComplete="email" />
          <Input label="Password" {...w.bind("password")} leftIcon="lock-closed-outline" secureTextEntry helper="At least 8 characters" autoComplete="new-password" />
          <Input label="Confirm password" {...w.bind("confirm")} leftIcon="lock-closed-outline" secureTextEntry />
          <ImagePickerField label="Licence photo (optional)" hint="Speeds up approval. Only Meditrap admins can view it." value={w.values.licenseImage} onChange={w.set("licenseImage")} />
          <ConsentRow value={w.values.consent} onChange={w.set("consent")} error={w.errors.consent} />
        </>) },
      ]}
    />
  );
}
