import { useRouter } from "expo-router";
import { z } from "zod";
import type { PickedImage } from "@api/form";
import { ConsentRow } from "@features/auth/ConsentRow";
import { ImagePickerField } from "@features/auth/ImagePickerField";
import { useSignupWizard } from "@features/auth/useSignupWizard";
import { email, phone, required, withConfirm } from "@features/auth/validation";
import { WizardShell } from "@features/auth/WizardShell";
import { Input } from "@ui";

interface V extends Record<string, unknown> {
  email: string; password: string; confirm: string;
  fullName: string; address: string; contactNo: string;
  aadharImage: PickedImage | null; photo: PickedImage | null; consent: boolean;
}

const schemas = [
  withConfirm({ email }),
  z.object({ fullName: required("your full name", 2, 100), address: required("your address", 5, 200), contactNo: phone }),
  z.object({
    aadharImage: z.custom<PickedImage>((v) => !!v, "Add a photo of your ID"),
    photo: z.custom<PickedImage>((v) => !!v, "Add a photo of yourself"),
    consent: z.literal(true, { errorMap: () => ({ message: "You must accept to continue" }) }),
  }),
];

export default function PurchaserSignup() {
  const router = useRouter();
  const w = useSignupWizard<V>({
    kind: "purchaser",
    initial: { email: "", password: "", confirm: "", fullName: "", address: "", contactNo: "", aadharImage: null, photo: null, consent: false },
    stepSchemas: schemas,
    stepFields: [["email", "password", "confirm"], ["fullName", "address", "contactNo"], ["aadharImage", "photo"]],
    toPayload: (v) => ({
      fields: { email: v.email.trim(), password: v.password, fullName: v.fullName, address: v.address, contactNo: v.contactNo },
      files: { aadharImage: v.aadharImage, photo: v.photo },
    }),
  });

  return (
    <WizardShell
      title="Become a purchaser"
      step={w.step}
      onStepChange={w.setStep}
      validateStep={w.validateStep}
      onSubmit={w.submit}
      submitting={w.submitting}
      onExit={() => router.back()}
      steps={[
        { title: "Your account", content: (<>
          <Input label="Email" {...w.bind("email")} leftIcon="mail-outline" keyboardType="email-address" autoCapitalize="none" autoComplete="email" />
          <Input label="Password" {...w.bind("password")} leftIcon="lock-closed-outline" secureTextEntry helper="At least 8 characters" autoComplete="new-password" />
          <Input label="Confirm password" {...w.bind("confirm")} leftIcon="lock-closed-outline" secureTextEntry />
        </>) },
        { title: "About you", content: (<>
          <Input label="Full name" {...w.bind("fullName")} leftIcon="person-outline" autoComplete="name" />
          <Input label="Address" {...w.bind("address")} leftIcon="location-outline" multiline />
          <Input label="Phone number" {...w.bind("contactNo")} leftIcon="call-outline" keyboardType="phone-pad" autoComplete="tel" />
        </>) },
        { title: "Verification", content: (<>
          <ImagePickerField label="ID document photo" hint="Aadhaar or another government ID. Only Meditrap admins can view it." camera value={w.values.aadharImage} onChange={w.set("aadharImage")} error={w.errors.aadharImage} />
          <ImagePickerField label="Your photo" hint="A clear picture of your face." value={w.values.photo} onChange={w.set("photo")} error={w.errors.photo} />
          <ConsentRow value={w.values.consent} onChange={w.set("consent")} error={w.errors.consent} />
        </>) },
      ]}
    />
  );
}
