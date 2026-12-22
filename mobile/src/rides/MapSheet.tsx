import {
  createContext,
  useContext,
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  Animated,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { router } from "expo-router";
import Search from "lucide-react-native/icons/search";
import ArrowLeft from "lucide-react-native/icons/arrow-left";
import MapIcon from "lucide-react-native/icons/map";
import List from "lucide-react-native/icons/list";
import { IconButton } from "../components";
import RefreshCw from "lucide-react-native/icons/refresh-cw";
import Plus from "lucide-react-native/icons/plus";
import { get } from "../api";
import { query, type Journey } from "../models";
import { useUser } from "../session";
import { usePanGesture } from "./usePanGesture";
import { green, mint, muted, s } from "../ui";
import { StreetMap } from "./map";
import { nearestStop, sheetStops } from "./mapGeometry";

type Trip = Journey & { routeCoordinates?: [number, number][] | null };
type Mode = "search" | "results" | "offer";
type Props = {
  mode: Mode;
  action: () => void;
  trip?: Trip;
  title: string;
  reload?: () => void;
  refreshing?: boolean;
  listKey?: string;
  toolbar?: ReactNode;
  children: ReactNode;
};

// Fetch road geometry only for the displayed journey. Driver offers may
// already include a polyline, while groups generally only have endpoints.
function useRoad(trip?: Trip) {
  const [road, setRoad] = useState<{
    key: string;
    coordinates: [number, number][];
  }>();
  const supplied = trip?.routeCoordinates?.length
    ? trip.routeCoordinates
    : undefined;
  const key =
    trip && !supplied
      ? query({
          start: `${trip.startLng},${trip.startLat}`,
          end: `${trip.endLng},${trip.endLat}`,
        })
      : "";
  useEffect(() => {
    if (!key) return;
    let active = true;
    const timer = setTimeout(() => {
      get<{ coordinates: [number, number][] }>("route?" + key)
        .then(({ coordinates }) => {
          if (active) setRoad({ key, coordinates });
        })
        .catch(() => {
          /* A dashed line joins the endpoints while offline. */
        });
    }, 300);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [key]);
  return supplied ?? (road?.key === key ? road.coordinates : undefined);
}

const SheetContext = createContext<{
  showRoute: () => void;
} | null>(null);
export function useSheet() {
  return useContext(SheetContext);
}

export function MapSheet({
  mode,
  action,
  trip,
  title,
  reload,
  refreshing,
  listKey,
  toolbar,
  children,
}: Props) {
  const { top } = useSafeAreaInsets();
  const user = useUser();
  const [height, setHeight] = useState(0);
  const [index, setIndex] = useState(1);
  const [sheetHeight] = useState(() => new Animated.Value(0));
  const origin = useRef(0);
  const stops = sheetStops(height, top);
  const rest = stops[index];
  const path = useRoad(trip);
  const routeKey = trip
    ? [trip.startLat, trip.startLng, trip.endLat, trip.endLng].join(",")
    : "yangon";
  const moveTo = useCallback(
    (value: number) => {
      Animated.spring(sheetHeight, {
        toValue: value,
        damping: 28,
        stiffness: 280,
        mass: 0.92,
        overshootClamping: true,
        useNativeDriver: false,
      }).start();
    },
    [sheetHeight],
  );

  useEffect(() => {
    if (height) moveTo(rest);
  }, [height, rest, moveTo]);
  function snap(next: number) {
    if (index === next) moveTo(rest);
    else setIndex(next);
  }
  const drag = usePanGesture({
    onMoveShouldSetPanResponder: (_, g) =>
      Math.abs(g.dy) > 4 && Math.abs(g.dy) > Math.abs(g.dx),
    onPanResponderGrant: () => {
      origin.current = rest;
      sheetHeight.stopAnimation((v) => {
        origin.current = v;
      });
    },
    onPanResponderMove: (_, g) =>
      sheetHeight.setValue(
        Math.max(stops[0], Math.min(stops[2], origin.current - g.dy)),
      ),
    onPanResponderRelease: (_, g) =>
      snap(nearestStop(stops, origin.current - g.dy, g.vy)),
    onPanResponderTerminate: () => moveTo(rest),
  });
  const Icon =
    mode === "results" ? ArrowLeft : mode === "offer" ? Plus : Search;
  const actionLabel =
    mode === "results"
      ? "Edit trip"
      : mode === "offer"
        ? "Offer a ride"
        : "Where to?";
  const initials = (user.name ?? "")
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word[0])
    .join("")
    .toUpperCase();
  return (
    <View
      style={styles.container}
      onLayout={(event) => setHeight(event.nativeEvent.layout.height)}
    >
      {height > 0 && (
        <>
          <StreetMap
            key={routeKey}
            trip={trip}
            path={path}
            interactive
            insetTop={top + 82}
            insetBottom={Math.max(
              0,
              Math.min(stops[Math.min(index, 1)] + 3, height - top - 102),
            )}
          />
          <View style={[styles.floating, { top: top + 12 }]}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={actionLabel}
              onPress={action}
              style={({ pressed }) => [
                styles.search,
                { opacity: pressed ? 0.84 : 1 },
              ]}
            >
              <View style={styles.searchIcon}>
                <Icon size={21} strokeWidth={2.5} color="white" />
              </View>
              <Text
                style={[s.heading, { flex: 1, fontSize: 18 }]}
                numberOfLines={1}
              >
                {actionLabel}
              </Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Open account"
              onPress={() => router.navigate("/profile")}
              style={styles.avatar}
            >
              <Text style={[s.label, { color: green }]}>
                {initials || "SR"}
              </Text>
            </Pressable>
          </View>
          <Animated.View style={[styles.sheet, { height: sheetHeight }]}>
            <View {...drag.panHandlers}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={
                  index === 2 ? "Show map" : "Expand ride options"
                }
                accessibilityState={{ expanded: index === 2 }}
                onPress={() => snap(index === 2 ? 1 : index + 1)}
                style={styles.grab}
              >
                <View style={styles.handle} />
              </Pressable>
              <View style={styles.heading}>
                {toolbar && index !== 0 ? (
                  <View style={{ flex: 1 }}>{toolbar}</View>
                ) : (
                  <Text
                    accessibilityRole="header"
                    style={[s.title, { fontSize: 22, flex: 1 }]}
                  >
                    {title}
                  </Text>
                )}
                {reload && (!toolbar || index === 0) && (
                  <IconButton
                    label="Refresh rides"
                    disabled={refreshing}
                    onPress={reload}
                  >
                    <RefreshCw size={19} color={refreshing ? muted : green} />
                  </IconButton>
                )}
                <IconButton
                  label={index === 0 ? "Show rides" : "Show full map"}
                  onPress={() => snap(index === 0 ? 1 : 0)}
                  background={mint}
                >
                  {index === 0 ? (
                    <List size={21} color={green} />
                  ) : (
                    <MapIcon size={21} color={green} />
                  )}
                </IconButton>
              </View>
            </View>
            <View style={{ flex: 1, display: index === 0 ? "none" : "flex" }}>
              <ScrollView
                key={listKey}
                style={{ flex: 1 }}
                showsVerticalScrollIndicator={false}
                keyboardShouldPersistTaps="handled"
                contentContainerStyle={styles.body}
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
                <SheetContext.Provider value={{ showRoute: () => snap(1) }}>
                  {children}
                </SheetContext.Provider>
              </ScrollView>
            </View>
          </Animated.View>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#e1ece6" },
  floating: {
    position: "absolute",
    left: 16,
    right: 16,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  search: {
    flex: 1,
    minHeight: 56,
    backgroundColor: "white",
    boxShadow: "0 4px 20px #183c3026",
    borderRadius: 20,
    flexDirection: "row",
    alignItems: "center",
    padding: 8,
    paddingRight: 16,
    gap: 12,
  },
  searchIcon: {
    width: 40,
    height: 40,
    borderRadius: 14,
    backgroundColor: green,
    alignItems: "center",
    justifyContent: "center",
  },
  avatar: {
    height: 48,
    width: 48,
    backgroundColor: mint,
    borderColor: "white",
    borderWidth: 3,
    borderRadius: 24,
    alignItems: "center",
    justifyContent: "center",
    boxShadow: "0 3px 14px #183c3030",
  },
  sheet: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: "white",
    borderTopLeftRadius: 30,
    borderTopRightRadius: 30,
    boxShadow: "0 -5px 24px #1d46331c",
    overflow: "hidden",
  },
  grab: { height: 26, alignItems: "center", justifyContent: "center" },
  handle: { backgroundColor: "#cdd7d2", height: 5, width: 42, borderRadius: 5 },
  heading: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    minHeight: 48,
    gap: 10,
    paddingBottom: 4,
  },
  body: { paddingHorizontal: 16, paddingTop: 8, paddingBottom: 26, gap: 12 },
});
