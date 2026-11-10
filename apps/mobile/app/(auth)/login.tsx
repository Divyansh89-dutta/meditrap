import { useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import { Pressable, View } from "react-native";
import Animated, { FadeInDown } from "react-native-reanimated";
import { errorMessage, isApiError } from "@api/errors";
import { useLogin } from "@api/hooks/useAuth";
import { AuthLayout } from "@features/auth/AuthLayout";
import { ROLE_META, isRole } from "@features/auth/roles";
import { loginSchema, validate } from "@features/auth/validation";
import { useStepForm } from "@features/auth/useStepForm";
import { useTheme } from "@theme";
import { Button, Card, Icon, Input, Text, toast } from "@ui";

const BLOCKED = new Set(["pending_approval", "account_declined", "account_rejected"]);

export default function Login() {
  const t = useTheme();
  const router = useRouter();
  const params = useLocalSearchParams<{ role?: string }>();
  const role = isRole(params.role) ? params.role : "medical_owner";
  const meta = ROLE_META[role];
  const { values, errors, set, setErrors } = useStepForm({ email: "", password: "" });
  const [notice, setNotice] = useState<string | null>(null);
  const login = useLogin();

  const submit = () => {
    setNotice(null);
    const errs = validate(loginSchema, values);
    setErrors(errs);
    if (Object.keys(errs).length) return;
    login.mutate({ ...values, role }, {
      onSuccess: ({ gate }) => { if (gate === "payment") toast.info("Subscription needed", { message: "Choose a plan to continue." }); },
      onError: (e) => {
        if (isApiError(e) && e.code === "invalid_credentials") setErrors({ password: "Incorrect email or password" });
        else if (isApiError(e) && BLOCKED.has(e.code)) setNotice(e.message);
        else if (isApiError(e) && e.code === "validation_error") setErrors(e.fieldErrors);
        else toast.error("Couldn't sign in", { message: errorMessage(e) });
      },
    });
  };

  return (
    <AuthLayout title="Welcome back" subtitle={`Sign in as ${meta.label.toLowerCase()}`} onBack={() => router.back()}>
      {notice && (
        <Animated.View entering={FadeInDown}>
          <Card variant="outline" style={{ borderColor: t.colors.warning }} accessibilityLabel={notice}>
            <View style={{ flexDirection: "row", gap: t.spacing.md, alignItems: "flex-start" }}>
              <Icon name="information-circle" size={22} color="warningText" />
              <Text variant="bodyMedium" style={{ flex: 1 }}>{notice}</Text>
            </View>
          </Card>
        </Animated.View>
      )}
      <Input label="Email" value={values.email} onChangeText={set("email")} error={errors.email} leftIcon="mail-outline" keyboardType="email-address" autoCapitalize="none" autoComplete="email" textContentType="emailAddress" returnKeyType="next" />
      <Input label="Password" value={values.password} onChangeText={set("password")} error={errors.password} leftIcon="lock-closed-outline" secureTextEntry autoComplete="current-password" textContentType="password" returnKeyType="go" onSubmitEditing={submit} />
      <Pressable accessibilityRole="link" hitSlop={12} onPress={() => router.push({ pathname: "/forgot-password", params: { role } })} style={{ alignSelf: "flex-end" }}>
        <Text variant="labelLarge" color="primaryText">Forgot password?</Text>
      </Pressable>
      <Button label="Sign in" onPress={submit} loading={login.isPending} size="lg" />
      {meta.signup && (
        <View style={{ flexDirection: "row", justifyContent: "center", gap: 6, marginTop: t.spacing.sm }}>
          <Text variant="bodyMedium" color="textSecondary">New to Meditrap?</Text>
          <Pressable accessibilityRole="link" hitSlop={12} onPress={() => router.push(meta.signup!)}>
            <Text variant="labelLarge" color="primaryText">Create an account</Text>
          </Pressable>
        </View>
      )}
    </AuthLayout>
  );
}
