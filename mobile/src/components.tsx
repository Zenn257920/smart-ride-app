import type { PropsWithChildren, ReactNode } from "react";
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import X from "lucide-react-native/icons/x";
import CalendarDays from "lucide-react-native/icons/calendar-days";
import { dayLabel, timeLabel, statusLabel } from "./presentation";
import { green, ink, mint, muted, paper, s, border } from "./ui";

export function IconButton({
  label,
  onPress,
  children,
  disabled,
  background = paper,
}: {
  label: string;
  onPress: () => void;
  children: ReactNode;
  disabled?: boolean;
  background?: string;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.icon,
        {
          backgroundColor: background,
          opacity: disabled ? 0.45 : pressed ? 0.7 : 1,
        },
      ]}
    >
      {children}
    </Pressable>
  );
}
export function Status({ value }: { value: string }) {
  const [color, backgroundColor] = [
    "cancelled",
    "canceled",
    "no_show",
    "no-show",
    "failed",
  ].includes(value)
    ? ["#a33e31", "#fff0eb"]
    : ["waiting", "pending"].includes(value)
      ? ["#855005", "#fff2d8"]
      : ["started", "arrived"].includes(value)
        ? ["#1553a1", "#e4efff"]
        : ["scheduled", "confirmed", "completed", "full", "open"].includes(
              value,
            )
          ? [green, mint]
          : [muted, paper];
  return (
    <View style={[styles.status, { backgroundColor }]}>
      <View
        style={{ height: 6, width: 6, borderRadius: 3, backgroundColor: color }}
      />
      <Text style={{ color, fontSize: 12, fontWeight: "700", flexShrink: 1 }}>
        {statusLabel(value)}
      </Text>
    </View>
  );
}

export function Departure({ time }: { time: string }) {
  const date = new Date(time);
  return (
    <View style={[s.row, { gap: 5, flexShrink: 1 }]}>
      <CalendarDays color={muted} size={16} />
      <Text style={[s.label, { fontSize: 13, flexShrink: 1 }]}>
        {dayLabel(date)} {timeLabel(date)}
      </Text>
    </View>
  );
}

export function Detail({
  icon,
  label,
  value,
}: {
  icon: ReactNode;
  label: string;
  value: string;
}) {
  return (
    <View style={s.row}>
      {icon}
      <Text style={[s.meta, { flex: 1 }]}>{label}</Text>
      <Text style={[s.label, { textAlign: "right", flexShrink: 1 }]}>
        {value}
      </Text>
    </View>
  );
}

export function EmptyState({
  art,
  title,
  detail,
  children,
}: PropsWithChildren<{ art: ReactNode; title: string; detail?: string }>) {
  return (
    <View style={{ alignItems: "center", gap: 9, padding: 12 }}>
      {art}
      <Text style={[s.heading, { textAlign: "center" }]}>{title}</Text>
      {detail && (
        <Text style={[s.meta, { textAlign: "center", maxWidth: 300 }]}>
          {detail}
        </Text>
      )}
      {children}
    </View>
  );
}

// Use a separate scroll area for long addresses and large text. The final
// action stays in reach when a passenger reviews the fare on a short phone.
export function ActionSheet({
  title,
  close,
  busy,
  children,
  footer,
  header,
}: PropsWithChildren<{
  title: string;
  close: () => void;
  busy?: boolean;
  footer?: ReactNode;
  header?: ReactNode;
}>) {
  const { top, bottom } = useSafeAreaInsets();
  return (
    <Modal
      transparent
      animationType="slide"
      onRequestClose={() => {
        if (!busy) close();
      }}
      statusBarTranslucent
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        style={{ flex: 1, justifyContent: "flex-end", paddingTop: top + 12 }}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Dismiss"
          disabled={busy}
          style={[StyleSheet.absoluteFill, { backgroundColor: "#06251f70" }]}
          onPress={close}
        />
        <View
          accessibilityViewIsModal
          style={[styles.sheet, { paddingBottom: Math.max(16, bottom + 8) }]}
        >
          <View style={[s.row, { paddingHorizontal: 20, paddingVertical: 12 }]}>
            <Text
              accessibilityRole="header"
              style={[s.heading, { flex: 1, fontSize: 22 }]}
            >
              {title}
            </Text>
            <IconButton label="Close" onPress={close} disabled={busy}>
              <X color={ink} size={21} />
            </IconButton>
          </View>
          {header && (
            <View style={{ paddingHorizontal: 20, paddingBottom: 10 }}>
              {header}
            </View>
          )}
          <ScrollView
            style={{ flexGrow: 0, flexShrink: 1 }}
            contentContainerStyle={{
              gap: 17,
              paddingHorizontal: 20,
              paddingBottom: 18,
            }}
            keyboardShouldPersistTaps="handled"
          >
            {children}
          </ScrollView>
          {footer && (
            <View
              style={{
                gap: 12,
                paddingHorizontal: 20,
                paddingTop: 14,
                borderTopWidth: 1,
                borderColor: border,
              }}
            >
              {footer}
            </View>
          )}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
const styles = StyleSheet.create({
  icon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
  },
  status: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderRadius: 15,
    paddingVertical: 6,
    paddingHorizontal: 10,
    alignSelf: "flex-start",
    maxWidth: "100%",
  },
  sheet: {
    flexShrink: 1,
    backgroundColor: "white",
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    maxHeight: "100%",
    width: "100%",
    maxWidth: 650,
    alignSelf: "center",
  },
});
