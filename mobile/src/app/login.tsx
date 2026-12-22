import { useState } from "react";
import { Image, Linking, Text, View } from "react-native";
import { origin, post } from "../api";
import { useAction } from "../hooks";
import type { Role } from "../models";
import { useSession } from "../session";
import { Button, Card, Choice, Field, Page, s } from "../ui";

type Step = "login" | "email" | "verify" | "details";

export default function Login() {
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
  return (
    <Page title="SharedRide" subtitle="Yangon • Carpooling">
      <View style={s.row}>
        <Image
          source={require("../../assets/icon.png")}
          style={{ width: 66, height: 66, borderRadius: 18 }}
        />
        <Text style={[s.heading, { flex: 1 }]}>
          {login ? "Welcome back" : "Join SharedRide"}
        </Text>
      </View>
      <Card>
        {(login || step === "email") && (
          <Field
            label={login ? "Email or phone" : "Email"}
            keyboardType="email-address"
            value={contact}
            onChangeText={setContact}
            autoComplete={login ? "username" : "email"}
          />
        )}
        {step === "verify" && (
          <>
            <Text style={s.meta}>Enter the code sent to {email}.</Text>
            <Field
              label="Six-digit code"
              value={otp}
              onChangeText={setOtp}
              maxLength={6}
              keyboardType="number-pad"
              autoComplete="one-time-code"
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
                ["passenger", "Passenger"],
                ["driver", "Driver"],
              ]}
            />
            <Field
              label="Full name"
              autoCapitalize="words"
              value={name}
              onChangeText={setName}
            />
            <Field
              label="Phone"
              keyboardType="phone-pad"
              value={phone}
              onChangeText={setPhone}
            />
          </>
        )}
        {(login || step === "details") && (
          <Field
            label="Password"
            secureTextEntry
            value={password}
            autoComplete={login ? "current-password" : "new-password"}
            onChangeText={setPassword}
          />
        )}
        <Button
          title={busy ? "Please wait…" : actions[step]}
          onPress={() => run(submit)}
          disabled={busy || !email}
        />
        {login && (
          <Button
            tone="light"
            title="Forgot password?"
            onPress={() =>
              run(async () => {
                await Linking.openURL(origin + "/forgot-password");
              })
            }
          />
        )}
      </Card>
      <Button
        title={login ? "Create a new account" : "Back to sign in"}
        disabled={busy}
        tone="light"
        onPress={() => switchTo(login ? "email" : "login")}
      />
    </Page>
  );
}
