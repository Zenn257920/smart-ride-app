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
import ArrowLeft from "lucide-react-native/icons/arrow-left";
import { useState } from "react";
import Eye from "lucide-react-native/icons/eye";
import EyeOff from "lucide-react-native/icons/eye-off";
import CircleAlert from "lucide-react-native/icons/circle-alert";
import { placeLabel } from "./presentation";
import type { Journey } from "./models";

export const green = "#007a54";
export const ink = "#102b26";
export const muted = "#566962";
export const paper = "#f5f7f6";
export const mint = "#dff6eb";
export const border = "#e1e8e5";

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
    borderWidth: StyleSheet.hairlineWidth,
    boxShadow: "0 3px 12px #123a2b0a",
    borderRadius: 22,
    padding: 17,
    gap: 16,
  },
  row: { flexDirection: "row", alignItems: "center", gap: 10 },
  title: { fontSize: 30, fontWeight: "800", color: ink, letterSpacing: -1 },
  heading: { fontSize: 19, fontWeight: "700", color: ink },
  label: { fontSize: 14, color: ink, fontWeight: "600" },
  meta: { fontSize: 14, lineHeight: 21, color: muted },
  caption: {
    color: green,
    fontSize: 12,
    letterSpacing: 1.1,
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
    minHeight: 50,
  },
  button: {
    borderRadius: 16,
    paddingVertical: 12,
    paddingHorizontal: 14,
    alignItems: "center",
    justifyContent: "center",
    minHeight: 50,
    flexDirection: "row",
    gap: 8,
  },
  error: { color: "#992d28", lineHeight: 21 },
});

export function Page({
  title,
  subtitle,
  onBack,
  children,
  reload,
  refreshing,
  footer,
}: PropsWithChildren<{
  title?: string;
  onBack?: () => void;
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
          {title && (
            <View style={s.row}>
              {onBack && (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Back"
                  onPress={onBack}
                  style={{
                    width: 44,
                    height: 44,
                    borderRadius: 22,
                    backgroundColor: "white",
                    justifyContent: "center",
                    alignItems: "center",
                  }}
                >
                  <ArrowLeft color={ink} size={23} />
                </Pressable>
              )}
              <View style={{ gap: 4, flex: 1 }}>
                {subtitle && <Text style={s.caption}>{subtitle}</Text>}
                <Text accessibilityRole="header" style={s.title}>
                  {title}
                </Text>
              </View>
            </View>
          )}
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
  trailingIcon,
  loading = false,
}: {
  title: string;
  onPress: () => void;
  disabled?: boolean;
  tone?: "primary" | "light" | "danger";
  icon?: ReactNode;
  trailingIcon?: ReactNode;
  loading?: boolean;
}) {
  const backgroundColor = { primary: green, light: mint, danger: "#ffedea" }[
    tone
  ];
  const inactive = disabled && !loading;
  const color = inactive
    ? "#4a6259"
    : { primary: "white", light: green, danger: "#a22f25" }[tone];
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled || loading}
      accessibilityState={{ disabled: disabled || loading, busy: loading }}
      onPress={onPress}
      style={({ pressed }) => [
        s.button,
        {
          backgroundColor: inactive ? "#e0ebe6" : backgroundColor,
          opacity: pressed ? 0.72 : 1,
        },
      ]}
    >
      {loading ? <ActivityIndicator color={color} /> : icon}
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
      {!loading && trailingIcon}
    </Pressable>
  );
}

export function Field({
  label,
  icon,
  onFocus,
  onBlur,
  style,
  secureTextEntry,
  ...props
}: TextInputProps & { label: string; icon?: ReactNode }) {
  const [focused, setFocused] = useState(false);
  const [visible, setVisible] = useState(false);
  const Toggle = visible ? EyeOff : Eye;
  return (
    <View style={{ gap: 7 }}>
      <Text style={s.label}>{label}</Text>
      <View
        style={[
          s.input,
          s.row,
          { paddingVertical: 0, paddingRight: secureTextEntry ? 3 : 14 },
          focused && { borderColor: green, backgroundColor: "white" },
        ]}
      >
        {icon}
        <TextInput
          accessibilityLabel={label}
          placeholderTextColor="#73867e"
          style={[
            {
              color: ink,
              flex: 1,
              fontSize: 16,
              paddingVertical: 12,
              paddingHorizontal: 0,
              minHeight: 48,
            },
            style,
          ]}
          onFocus={(e) => {
            setFocused(true);
            onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            onBlur?.(e);
          }}
          autoCorrect={false}
          autoCapitalize="none"
          secureTextEntry={secureTextEntry && !visible}
          {...props}
        />
        {secureTextEntry && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={visible ? "Hide password" : "Show password"}
            style={{
              height: 44,
              width: 44,
              alignItems: "center",
              justifyContent: "center",
            }}
            onPress={() => setVisible(!visible)}
          >
            <Toggle size={20} color={muted} />
          </Pressable>
        )}
      </View>
    </View>
  );
}

export function Choice<T extends string>({
  options,
  value,
  change,
}: {
  options: [T, string, ReactNode?][];
  value: T;
  change: (value: T) => void;
}) {
  return (
    <View
      style={{
        flexDirection: "row",
        padding: 4,
        borderRadius: 17,
        backgroundColor: "#eff3f1",
      }}
    >
      {options.map(([key, label, icon]) => {
        const active = value === key;
        return (
          <Pressable
            key={key}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
            onPress={() => change(key)}
            style={({ pressed }) => [
              {
                flex: 1,
                alignItems: "center",
                justifyContent: "center",
                padding: 5,
                minHeight: 44,
                flexDirection: "row",
                gap: 6,
                borderRadius: 13,
                opacity: pressed ? 0.65 : 1,
              },
              active && {
                backgroundColor: "white",
                boxShadow: "0 2px 5px #1b372a14",
              },
            ]}
          >
            {icon}
            <Text
              style={[
                s.label,
                { flexShrink: 1 },
                {
                  textAlign: "center",
                  color: active ? green : muted,
                  fontWeight: active ? "700" : "500",
                },
              ]}
            >
              {label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function Route({
  trip,
  compact = false,
}: {
  trip: Journey;
  compact?: boolean;
}) {
  return (
    <View style={{ gap: compact ? 5 : 9 }}>
      <View
        style={{
          position: "absolute",
          top: 11,
          bottom: 11,
          width: 2,
          left: 5,
          backgroundColor: "#d3dfda",
        }}
      />
      {[trip.startLabel, trip.endLabel].map((label, i) => (
        <View key={i} style={[s.row, { alignItems: "flex-start" }]}>
          <View
            style={{
              width: 12,
              height: 12,
              marginTop: 5,
              borderRadius: i ? 3 : 6,
              backgroundColor: i ? ink : "white",
              borderWidth: 3,
              borderColor: i ? ink : green,
            }}
          />
          <Text
            accessibilityLabel={
              (i ? "Destination, " : "Pickup, ") + placeLabel(label)
            }
            numberOfLines={compact ? 1 : undefined}
            style={[
              s.label,
              { flex: 1, lineHeight: 21, fontSize: compact ? 14 : 15 },
            ]}
          >
            {placeLabel(label)}
          </Text>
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
        <View style={s.row}>
          <CircleAlert color="#a22f25" size={22} />
          <Text accessibilityRole="alert" style={[s.error, { flex: 1 }]}>
            {error}
          </Text>
        </View>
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
