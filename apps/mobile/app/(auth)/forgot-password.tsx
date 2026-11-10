import { useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import { errorMessage } from "@api/errors";
import { useForgotPassword } from "@api/hooks/useAuth";
import { AuthLayout } from "@features/auth/AuthLayout";
import { ROLE_META, isRole } from "@features/auth/roles";
import { email as emailRule, validate } from "@features/auth/validation";
import { z } from "zod";
import { Button, EmptyState, Input, Text, toast } from "@ui";

export default function ForgotPassword() {
  const router = useRouter();
  const params = useLocalSearchParams<{ role?: string }>();
  const role = isRole(params.role) ? params.role : "medical_owner";
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const forgot = useForgotPassword();

  const submit = () => {
    const errs = validate(z.object({ email: emailRule }), { email });
    if (errs.email) return setError(errs.email);
    forgot.mutate({ email, role }, { onSuccess: () => setSent(true), onError: (e) => toast.error("Couldn't send the link", { message: errorMessage(e) }) });
  };

  return (
    <AuthLayout title="Reset password" subtitle={`${ROLE_META[role].label} account`} onBack={() => router.back()} footer={sent ? <Button label="Back to sign in" onPress={() => router.back()} /> : undefined}>
      {sent ? (
        <EmptyState animation="success" fallbackIcon="mail" title="Check your email" message="If an account exists for that address, we've sent a link to reset your password. It expires in 30 minutes." />
      ) : (
        <>
          <Text variant="bodyLarge" color="textSecondary">Enter the email you registered with and we will send you a reset link.</Text>
          <Input label="Email" value={email} onChangeText={(v) => { setEmail(v); setError(null); }} error={error} leftIcon="mail-outline" keyboardType="email-address" autoCapitalize="none" autoComplete="email" onSubmitEditing={submit} returnKeyType="send" />
          <Button label="Send reset link" onPress={submit} loading={forgot.isPending} size="lg" />
        </>
      )}
    </AuthLayout>
  );
}
