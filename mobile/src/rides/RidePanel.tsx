import type { ReactNode } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import UsersRound from "lucide-react-native/icons/users-round";
import { Vehicle } from "../artwork";
import { Departure } from "../components";
import type { Journey } from "../models";
import { Route, green, muted, s, border } from "../ui";
import { useSheet } from "./MapSheet";

type Props = {
  name: string;
  detail?: string;
  capacity: string;
  time: string;
  trip: Journey;
  group?: boolean;
  selected?: boolean;
  preview: () => void;
  children: ReactNode;
};
export function RidePanel({
  name,
  detail,
  capacity,
  time,
  trip,
  group,
  selected,
  preview,
  children,
}: Props) {
  const sheet = useSheet();
  return (
    <View style={[styles.panel, selected && styles.selected]}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ selected }}
        accessibilityHint="Show route on the map"
        onPress={() => {
          preview();
          sheet?.showRoute();
        }}
        style={({ pressed }) => ({ gap: 12, opacity: pressed ? 0.65 : 1 })}
      >
        <View
          style={[s.row, { justifyContent: "space-between", flexWrap: "wrap" }]}
        >
          <Departure time={time} />
          <View style={[s.row, { gap: 5 }]}>
            <UsersRound color={group ? "#935412" : green} size={16} />
            <Text
              style={[
                s.label,
                { fontSize: 13, color: group ? "#935412" : green },
              ]}
            >
              {capacity}
            </Text>
          </View>
        </View>
        <Route trip={trip} compact />
        <View style={styles.driver}>
          <Vehicle group={group} width={62} />
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={s.label} numberOfLines={1}>
              {name}
            </Text>
            {!!detail && (
              <Text style={{ fontSize: 13, color: muted }} numberOfLines={1}>
                {detail}
              </Text>
            )}
          </View>
        </View>
      </Pressable>
      {children}
    </View>
  );
}
const styles = StyleSheet.create({
  panel: {
    padding: 15,
    borderRadius: 21,
    gap: 13,
    backgroundColor: "white",
    borderWidth: 1,
    borderColor: border,
  },
  selected: { borderColor: green, boxShadow: "0 3px 12px #00745212" },
  driver: {
    flexDirection: "row",
    gap: 12,
    alignItems: "center",
    borderTopWidth: 1,
    borderColor: border,
    paddingTop: 10,
  },
});
