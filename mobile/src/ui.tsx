import type { PropsWithChildren, ReactNode } from "react";
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type TextInputProps,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import type { Journey } from "./models";

export const green = "#08664a";
export const ink = "#132e27";
export const muted = "#536c63";
export const paper = "#f4f7f4";
export const mint = "#ddf3e6";
const border = "#dce5df";

export const s = StyleSheet.create({
  page: { flex: 1, backgroundColor: paper },
  body: {
    padding: 18,
    gap: 16,
    paddingBottom: 42,
    width: "100%",
    maxWidth: 650,
    alignSelf: "center",
  },
  card: {
    backgroundColor: "white",
    borderColor: border,
    borderWidth: 1,
    borderRadius: 22,
    padding: 17,
    gap: 13,
  },
  row: { flexDirection: "row", alignItems: "center", gap: 10 },
  title: { fontSize: 30, fontWeight: "800", color: ink, letterSpacing: -1 },
  heading: { fontSize: 19, fontWeight: "700", color: ink },
  label: { fontSize: 14, color: ink, fontWeight: "600" },
  meta: { fontSize: 14, lineHeight: 21, color: muted },
  caption: {
    color: green,
    fontSize: 12,
    letterSpacing: 1.6,
    fontWeight: "800",
    textTransform: "uppercase",
  },
  input: {
    backgroundColor: "#f9fbfa",
    paddingHorizontal: 14,
    paddingVertical: 12,
    color: ink,
    fontSize: 16,
    borderRadius: 13,
    borderWidth: 1,
    borderColor: border,
    minHeight: 48,
  },
  button: {
    borderRadius: 14,
    paddingVertical: 12,
    paddingHorizontal: 14,
    alignItems: "center",
    justifyContent: "center",
    minHeight: 48,
    flexDirection: "row",
    gap: 8,
  },
  error: { color: "#992d28", lineHeight: 21 },
});

export function Page({
  title,
  subtitle = "SharedRide",
  children,
  reload,
  refreshing,
  footer,
}: PropsWithChildren<{
  title: string;
  subtitle?: string;
  reload?: () => void;
  refreshing?: boolean;
  footer?: ReactNode;
}>) {
  return (
    <SafeAreaView style={s.page} edges={["top", "left", "right"]}>
      <KeyboardAvoidingView
        style={s.page}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={s.body}
          refreshControl={
            reload ? (
              <RefreshControl
                refreshing={!!refreshing}
                onRefresh={reload}
                tintColor={green}
              />
            ) : undefined
          }
        >
          <View style={{ gap: 5 }}>
            <Text style={s.caption}>{subtitle}</Text>
            <Text style={s.title}>{title}</Text>
          </View>
          {children}
        </ScrollView>
        {footer}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

export function Card({ children }: PropsWithChildren) {
  return <View style={s.card}>{children}</View>;
}

export function Button({
  title,
  onPress,
  disabled,
  tone = "primary",
  icon,
}: {
  title: string;
  onPress: () => void;
  disabled?: boolean;
  tone?: "primary" | "light" | "danger";
  icon?: ReactNode;
}) {
  const backgroundColor = { primary: green, light: mint, danger: "#ffedea" }[
    tone
  ];
  const color = { primary: "white", light: green, danger: "#a22f25" }[tone];
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        s.button,
        { backgroundColor, opacity: disabled ? 0.48 : pressed ? 0.72 : 1 },
      ]}
    >
      {icon}
      <Text
        style={{
          color,
          fontWeight: "700",
          fontSize: 15,
          textAlign: "center",
          flexShrink: 1,
        }}
      >
        {title}
      </Text>
    </Pressable>
  );
}

export function Field({ label, ...props }: TextInputProps & { label: string }) {
  return (
    <View style={{ gap: 6 }}>
      <Text style={s.label}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor="#73867e"
        style={s.input}
        autoCorrect={false}
        autoCapitalize="none"
        {...props}
      />
    </View>
  );
}

export function Choice<T extends string>({
  options,
  value,
  change,
}: {
  options: [T, string][];
  value: T;
  change: (value: T) => void;
}) {
  return (
    <View style={s.row}>
      {options.map(([key, label]) => (
        <View key={key} style={{ flex: 1 }}>
          <Button
            title={label}
            tone={value === key ? "primary" : "light"}
            onPress={() => change(key)}
          />
        </View>
      ))}
    </View>
  );
}

export function Route({ trip }: { trip: Journey }) {
  return (
    <View style={{ gap: 6 }}>
      {[trip.startLabel, trip.endLabel].map((label, i) => (
        <View key={i} style={s.row}>
          <View
            style={{
              width: 10,
              height: 10,
              borderRadius: i ? 2 : 6,
              backgroundColor: i ? "#db8133" : green,
            }}
          />
          <Text style={[s.label, { flex: 1 }]}>{label}</Text>
        </View>
      ))}
    </View>
  );
}

export function Feedback({
  error,
  loading,
  reload,
}: {
  error?: string;
  loading?: boolean;
  reload?: () => void;
}) {
  if (error)
    return (
      <Card>
        <Text accessibilityRole="alert" style={s.error}>
          {error}
        </Text>
        {reload && <Button title="Try again" onPress={reload} />}
      </Card>
    );
  return loading ? <ActivityIndicator color={green} /> : null;
}

export function confirmAction(
  title: string,
  detail: string,
  confirm: () => void,
) {
  Alert.alert(title, detail, [
    { text: "Back", style: "cancel" },
    { text: "Confirm", onPress: confirm },
  ]);
}
