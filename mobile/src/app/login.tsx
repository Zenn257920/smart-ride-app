import { useState } from "react";
import {
  KeyboardAvoidingView,
  Linking,
  Pressable,
  Text,
  View,
  ScrollView,
  Platform,
  useWindowDimensions,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { CityRide } from "../artwork";
import CarFront from "lucide-react-native/icons/car-front";
import Mail from "lucide-react-native/icons/mail";
import UserRound from "lucide-react-native/icons/user-round";
import LockKeyhole from "lucide-react-native/icons/lock-keyhole";
import Phone from "lucide-react-native/icons/phone";
import Route from "lucide-react-native/icons/route";
import { origin, post } from "../api";
import { useAction } from "../hooks";
import type { Role } from "../models";
import { useSession } from "../session";
import { Button, Choice, Field, green, muted, s } from "../ui";

type Step = "login" | "email" | "verify" | "details";

export default function Login() {
  const { top, bottom } = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const { afterLogin } = useSession();
  const { busy, run } = useAction();
  const [step, setStep] = useState<Step>("login");
  const [contact, setContact] = useState("");
  const [password, setPassword] = useState("");
  const [otp, setOtp] = useState("");
  const [token, setToken] = useState("");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [role, setRole] = useState<Role>("passenger");
  const email = contact.trim().toLowerCase();

  function switchTo(next: Step) {
    setPassword("");
    setToken("");
    setOtp("");
    setStep(next);
  }

  async function submit() {
    switch (step) {
      case "login":
        if (email.includes("@"))
          await post("auth/sign-in/email", { email, password });
        else
          await post("auth/phone-login", { phone: contact.trim(), password });
        break;
      case "email":
        await post("auth/otp/send", { email });
        return setStep("verify");
      case "verify": {
        const verified = await post<{ token: string }>("auth/otp/verify", {
          email,
          otp,
        });
        setToken(verified.token);
        return setStep("details");
      }
      case "details":
        await post("auth/otp/complete-signup", {
          email,
          token,
          name: name.trim(),
          phone: phone.trim(),
          password,
          role,
        });
        break;
    }
    await afterLogin();
  }

  const login = step === "login";
  const actions = {
    login: "Sign in",
    email: "Send code",
    verify: "Verify code",
    details: "Create account",
  };
  const disabled =
    !email ||
    (login && !password) ||
    (step === "verify" && otp.length !== 6) ||
    (step === "details" && (!name.trim() || !phone.trim() || !password));
  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: "#def6ee" }}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <ScrollView
        key={step}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ flexGrow: 1, paddingTop: top + 12 }}
      >
        <View
          style={[
            s.row,
            { justifyContent: "center", gap: 7, paddingBottom: login ? 0 : 24 },
          ]}
        >
          <View
            style={{ backgroundColor: green, borderRadius: 13, padding: 8 }}
          >
            <Route size={23} strokeWidth={2.5} color="white" />
          </View>
          <Text style={[s.title, { fontSize: 25 }]}>SharedRide</Text>
        </View>
        {login && (
          <CityRide
            height={Math.min((width * 190) / 390, height * 0.26, 235)}
          />
        )}
        <View
          style={{
            flexGrow: 1,
            backgroundColor: "white",
            borderTopLeftRadius: 28,
            borderTopRightRadius: 28,
            marginTop: login ? -7 : 0,
            paddingBottom: bottom + 16,
          }}
        >
          <View
            style={{
              gap: 18,
              width: "100%",
              maxWidth: 510,
              alignSelf: "center",
              padding: 24,
            }}
          >
            <Text accessibilityRole="header" style={s.title}>
              {login
                ? "Welcome back"
                : step === "verify"
                  ? "Check your email"
                  : step === "details"
                    ? "Your details"
                    : "Join SharedRide"}
            </Text>
            {(login || step === "email") && (
              <Field
                icon={
                  login ? (
                    <UserRound size={19} color={muted} />
                  ) : (
                    <Mail size={19} color={muted} />
                  )
                }
                label={login ? "Email or phone" : "Email"}
                keyboardType="email-address"
                value={contact}
                onChangeText={setContact}
                autoComplete={login ? "username" : "email"}
                autoFocus={!login}
              />
            )}
            {step === "verify" && (
              <>
                <View style={s.row}>
                  <Mail color={green} size={21} />
                  <Text style={[s.meta, { flex: 1 }]}>
                    Enter the code sent to {email}.
                  </Text>
                </View>
                <Field
                  label="Six-digit code"
                  value={otp}
                  onChangeText={(v) => setOtp(v.replace(/\D/g, ""))}
                  maxLength={6}
                  style={{
                    fontSize: 23,
                    letterSpacing: 8,
                    textAlign: "center",
                  }}
                  keyboardType="number-pad"
                  autoComplete="one-time-code"
                  autoFocus
                />
                <Button
                  title="Change email or resend"
                  tone="light"
                  disabled={busy}
                  onPress={() => switchTo("email")}
                />
              </>
            )}
            {step === "details" && (
              <>
                <Choice<Role>
                  value={role}
                  change={setRole}
                  options={[
                    [
                      "passenger",
                      "Passenger",
                      <UserRound key="rider" size={18} color={green} />,
                    ],
                    [
                      "driver",
                      "Driver",
                      <CarFront key="car" size={18} color={green} />,
                    ],
                  ]}
                />
                <Field
                  label="Full name"
                  icon={<UserRound size={19} color={muted} />}
                  autoCapitalize="words"
                  value={name}
                  onChangeText={setName}
                />
                <Field
                  label="Phone"
                  icon={<Phone size={19} color={muted} />}
                  keyboardType="phone-pad"
                  value={phone}
                  onChangeText={setPhone}
                />
              </>
            )}
            {(login || step === "details") && (
              <Field
                label="Password"
                icon={<LockKeyhole size={19} color={muted} />}
                secureTextEntry
                value={password}
                autoComplete={login ? "current-password" : "new-password"}
                onChangeText={setPassword}
                returnKeyType="done"
                onSubmitEditing={() => {
                  if (!busy && !disabled) void run(submit);
                }}
              />
            )}
            {login && (
              <Pressable
                accessibilityRole="link"
                style={{
                  alignSelf: "flex-end",
                  minHeight: 44,
                  justifyContent: "center",
                  marginVertical: -12,
                }}
                onPress={() =>
                  run(async () => {
                    await Linking.openURL(origin + "/forgot-password");
                  })
                }
              >
                <Text style={[s.label, { color: green }]}>
                  Forgot password?
                </Text>
              </Pressable>
            )}
            <Button
              title={actions[step]}
              loading={busy}
              onPress={() => run(submit)}
              disabled={disabled}
            />
            <Pressable
              accessibilityRole="button"
              onPress={() => switchTo(login ? "email" : "login")}
              disabled={busy}
              style={{
                minHeight: 44,
                justifyContent: "center",
                alignItems: "center",
              }}
            >
              <View
                style={[
                  s.row,
                  { gap: 6, flexWrap: "wrap", justifyContent: "center" },
                ]}
              >
                {login && <Text style={s.meta}>New here?</Text>}
                <Text style={[s.label, { color: green }]}>
                  {login ? "Create account" : "Back to sign in"}
                </Text>
              </View>
            </Pressable>
          </View>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
