import { useCallback, useState } from "react";
import { AppState, Text, View } from "react-native";
import { useFocusEffect } from "expo-router";
import * as Location from "expo-location";
import { get, message, post } from "../api";
import { useAction } from "../hooks";
import type { Journey } from "../models";
import Navigation from "lucide-react-native/icons/navigation";
import { Button, green, s } from "../ui";
import { RouteMap } from "./map";

type Live = Journey & {
  driverLat: number | null;
  driverLng: number | null;
  locationFresh: boolean;
  routeCoordinates: [number, number][] | null;
};

function useForegroundPoll(
  enabled: boolean,
  task: (active: () => boolean) => Promise<void>,
) {
  const [error, setError] = useState("");
  useFocusEffect(
    useCallback(() => {
      if (!enabled) return;
      let focused = true;
      let working = false;
      const active = () => focused && AppState.currentState === "active";
      async function tick() {
        if (!active() || working) return;
        working = true;
        try {
          await task(active);
          if (active()) setError("");
        } catch (e) {
          if (active()) setError(message(e));
        } finally {
          working = false;
        }
      }
      void tick();
      const timer = setInterval(tick, 12000);
      return () => {
        focused = false;
        clearInterval(timer);
      };
    }, [enabled, task]),
  );
  return error;
}

export function ShareLocation({ rideId }: { rideId: string }) {
  const [enabled, setEnabled] = useState(false);
  const { busy, run } = useAction();
  const share = useCallback(
    async (active: () => boolean) => {
      const { coords } = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.High,
      });
      if (active())
        await post(`rides/${rideId}/location`, {
          lat: coords.latitude,
          lng: coords.longitude,
        });
    },
    [rideId],
  );
  const error = useForegroundPoll(enabled, share);

  async function toggle() {
    if (enabled) return setEnabled(false);
    const { granted } = await Location.requestForegroundPermissionsAsync();
    if (!granted)
      throw new Error(
        "Allow location access in your phone settings to share your position.",
      );
    setEnabled(true);
  }
  return (
    <>
      <Button
        icon={<Navigation color={green} size={18} />}
        title={enabled ? "Stop sharing" : "Share location with passengers"}
        disabled={busy}
        tone="light"
        onPress={() => run(toggle)}
      />
      <Text style={s.meta}>
        Location sharing only runs while this Trips tab is open in the
        foreground.
      </Text>
      {enabled && error && <Text style={s.error}>{error}</Text>}
    </>
  );
}

export function TrackDriver({ rideId }: { rideId: string }) {
  const [live, setLive] = useState<Live>();
  const load = useCallback(
    async (active: () => boolean) => {
      const result = await get<Live>(`rides/${rideId}/live`);
      if (active()) setLive(result);
    },
    [rideId],
  );
  const error = useForegroundPoll(true, load);
  const driver =
    !error &&
    live?.locationFresh &&
    live.driverLat != null &&
    live.driverLng != null
      ? { lat: live.driverLat, lng: live.driverLng }
      : undefined;
  return (
    <>
      {live && (
        <RouteMap trip={live} driver={driver} path={live.routeCoordinates} />
      )}
      <View style={s.row}>
        {driver && (
          <View
            style={{
              width: 12,
              height: 12,
              borderRadius: 6,
              backgroundColor: "#206bd9",
            }}
          />
        )}
        <Text style={[error ? s.error : s.meta, { flex: 1 }]}>
          {error ||
            (driver ? "Driver location" : "Waiting for the driver’s location…")}
        </Text>
      </View>
    </>
  );
}
