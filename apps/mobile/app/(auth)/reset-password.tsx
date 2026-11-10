import { useLocalSearchParams, useRouter } from "expo-router";
import { z } from "zod";
import { errorMessage } from "@api/errors";
import { useResetPassword } from "@api/hooks/useAuth";
import { AuthLayout } from "@features/auth/AuthLayout";
import { isRole } from "@features/auth/roles";
import { useStepForm } from "@features/auth/useStepForm";
import { validate, withConfirm } from "@features/auth/validation";
import { Button, Input, Text, toast } from "@ui";

/** Opened by the emailed link: meditrapapp://reset-password?token=…&role=… */
export default function ResetPassword() {
  const router = useRouter();
  const { token, role } = useLocalSearchParams<{ token?: string; role?: string }>();
  const { values, errors, set, setErrors } = useStepForm({ password: "", confirm: "" });
  const reset = useResetPassword();
  const valid = !!token && isRole(role);

  const submit = () => {
    const errs = validate(withConfirm({}) as z.ZodTypeAny, values);
    setErrors(errs);
    if (Object.keys(errs).length || !valid) return;
    reset.mutate({ token: token!, role: role as never, newPassword: values.password }, {
      onSuccess: () => { toast.success("Password updated", { message: "Sign in with your new password." }); router.replace({ pathname: "/login", params: { role } }); },
      onError: (e) => toast.error("Couldn't reset password", { message: errorMessage(e, "This link is invalid or has expired.") }),
    });
  };

  return (
    <AuthLayout title="New password" subtitle="Choose a strong password" onBack={() => router.replace("/")}>
      {!valid ? (
        <Text variant="bodyLarge" color="errorText">This reset link is incomplete. Request a new one from the sign-in screen.</Text>
      ) : (
        <>
          <Input label="New password" value={values.password} onChangeText={set("password")} error={errors.password} leftIcon="lock-closed-outline" secureTextEntry helper="At least 8 characters" />
          <Input label="Confirm password" value={values.confirm} onChangeText={set("confirm")} error={errors.confirm} leftIcon="lock-closed-outline" secureTextEntry onSubmitEditing={submit} />
          <Button label="Update password" onPress={submit} loading={reset.isPending} size="lg" />
        </>
      )}
    </AuthLayout>
  );
}
