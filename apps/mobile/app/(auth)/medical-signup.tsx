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
  medicalName: string; ownerName: string; address: string; contactNo: string;
  drugLicenseNo: string; drugLicenseImage: PickedImage | null; consent: boolean;
}

const schemas = [
  withConfirm({ email }),
  z.object({ medicalName: required("the pharmacy name", 2, 100), ownerName: required("the owner's name", 2, 50), address: required("the address", 5, 200), contactNo: phone }),
  z.object({
    drugLicenseNo: required("your drug licence number", 4, 40),
    drugLicenseImage: z.custom<PickedImage>((v) => !!v, "Add a photo of your drug licence"),
    consent: z.literal(true, { errorMap: () => ({ message: "You must accept to continue" }) }),
  }),
];

export default function MedicalSignup() {
  const router = useRouter();
  const w = useSignupWizard<V>({
    kind: "medical",
    initial: { email: "", password: "", confirm: "", medicalName: "", ownerName: "", address: "", contactNo: "", drugLicenseNo: "", drugLicenseImage: null, consent: false },
    stepSchemas: schemas,
    stepFields: [["email", "password", "confirm"], ["medicalName", "ownerName", "address", "contactNo"], ["drugLicenseNo", "drugLicenseImage"]],
    toPayload: (v) => ({
      fields: { email: v.email.trim(), password: v.password, medicalName: v.medicalName, ownerName: v.ownerName, address: v.address, contactNo: v.contactNo, drugLicenseNo: v.drugLicenseNo },
      files: { drugLicenseImage: v.drugLicenseImage },
    }),
  });

  return (
    <WizardShell
      title="Register your pharmacy"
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
        { title: "Pharmacy details", content: (<>
          <Input label="Pharmacy name" {...w.bind("medicalName")} leftIcon="storefront-outline" />
          <Input label="Owner name" {...w.bind("ownerName")} leftIcon="person-outline" autoComplete="name" />
          <Input label="Address" {...w.bind("address")} leftIcon="location-outline" multiline />
          <Input label="Phone number" {...w.bind("contactNo")} leftIcon="call-outline" keyboardType="phone-pad" autoComplete="tel" />
        </>) },
        { title: "Verification", content: (<>
          <Input label="Drug licence number" {...w.bind("drugLicenseNo")} leftIcon="document-text-outline" autoCapitalize="characters" />
          <ImagePickerField label="Drug licence photo" hint="A clear photo of your licence. Only Meditrap admins can view it." value={w.values.drugLicenseImage} onChange={w.set("drugLicenseImage")} error={w.errors.drugLicenseImage} />
          <ConsentRow value={w.values.consent} onChange={w.set("consent")} error={w.errors.consent} />
        </>) },
      ]}
    />
  );
}
