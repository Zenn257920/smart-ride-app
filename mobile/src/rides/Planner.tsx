import { useEffect, useMemo, useState } from "react";
import { Platform, Pressable, Text, View } from "react-native";
import * as Location from "expo-location";
import DateTimePicker from "@react-native-community/datetimepicker";
import LocateFixed from "lucide-react-native/icons/locate-fixed";
import { localMatches } from "../../../src/features/maps/yangon-places";
import { get } from "../api";
import { useAction } from "../hooks";
import { journey, query, when, type Journey, type Place } from "../models";
import { Button, Card, Field, green, s } from "../ui";
import { RouteMap } from "./map";

type Road = {
  coordinates: [number, number][];
  distanceKm: number;
  durationMin: number;
};
export type Plan = Journey & {
  departureTime: string;
  routeCoordinates?: [number, number][];
};

function PlaceField({
  label,
  value,
  change,
  pickup,
}: {
  label: string;
  value?: Place;
  change: (place?: Place) => void;
  pickup?: boolean;
}) {
  const [text, setText] = useState("");

  const [remote, setRemote] = useState<{
    query: string;
    places: Place[];
    failed?: boolean;
  }>();
  const { busy, run } = useAction();
  const q = value ? "" : text.trim();
  const local = localMatches(q);
  const current = remote?.query === q ? remote : undefined;
  const results = current?.places.length ? current.places : local;
  const hint =
    q.length < 2 || results.length
      ? ""
      : !current
        ? "Searching…"
        : current.failed
          ? "Place search unavailable. Try a Yangon landmark."
          : "Try a different place name.";

  useEffect(() => {
    if (q.length < 2) return;
    let active = true;
    const timer = setTimeout(async () => {
      try {
        const places = await get<Place[]>("geocode?" + query({ q }));
        if (active) setRemote({ query: q, places });
      } catch {
        if (active) setRemote({ query: q, places: [], failed: true });
      }
    }, 450);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [q]);

  async function locate() {
    const { granted } = await Location.requestForegroundPermissionsAsync();
    if (!granted)
      throw new Error("Location access is off. Type your pickup instead.");
    const { coords } = await Location.getCurrentPositionAsync({
      accuracy: Location.Accuracy.High,
    });
    change({
      lat: coords.latitude,
      lng: coords.longitude,
      label: `GPS ${coords.latitude.toFixed(5)}, ${coords.longitude.toFixed(5)}`,
    });
  }

  return (
    <View style={{ gap: 6 }}>
      <View style={s.row}>
        <View style={{ flex: 1 }}>
          <Field
            label={label}
            value={value?.label ?? text}
            placeholder={pickup ? "e.g. Hledan" : "e.g. Sule Pagoda"}
            selectTextOnFocus={!!value}
            editable={!busy}
            onChangeText={(v) => {
              setText(v);
              change(undefined);
            }}
          />
        </View>
        {pickup && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Use my current location"
            onPress={() => run(locate)}
            disabled={busy}
            style={{ alignSelf: "flex-end", padding: 12 }}
          >
            <LocateFixed size={24} color={green} />
          </Pressable>
        )}
      </View>
      {!value &&
        results.slice(0, 5).map((place, i) => (
          <Pressable
            key={i}
            accessibilityRole="button"
            style={{ padding: 12 }}
            onPress={() => change(place)}
          >
            <Text style={s.label}>{place.label}</Text>
          </Pressable>
        ))}
      {(busy || !!hint) && (
        <Text style={s.meta}>{busy ? "Finding your location…" : hint}</Text>
      )}
    </View>
  );
}

export function Seats({
  value,
  change,
  max = 4,
}: {
  value: number;
  change: (value: number) => void;
  max?: number;
}) {
  return (
    <View style={s.row}>
      <Text style={[s.label, { flex: 1 }]}>Seats</Text>
      <Button
        title="−"
        tone="light"
        disabled={value <= 1}
        onPress={() => change(value - 1)}
      />
      <Text style={s.heading}>{value}</Text>
      <Button
        title="+"
        tone="light"
        disabled={value >= max}
        onPress={() => change(value + 1)}
      />
    </View>
  );
}

export function Planner({
  submit,
  label,
  busy,
  seats,
  onSeats,
}: {
  submit: (plan: Plan) => void;
  label: string;
  busy: boolean;
  seats?: number;
  onSeats?: (n: number) => void;
}) {
  const [start, setStart] = useState<Place>();
  const [end, setEnd] = useState<Place>();
  const [date, setDate] = useState(
    () => new Date(Math.ceil((Date.now() + 3600000) / 900000) * 900000),
  );
  const [mode, setMode] = useState<"date" | "time">();
  const [preview, setPreview] = useState<{ trip: Journey; road: Road }>();
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 15000);
    return () => clearInterval(timer);
  }, []);
  const trip = useMemo(
    () => (start && end ? journey(start, end) : undefined),
    [start, end],
  );
  const road = preview && preview.trip === trip ? preview.road : undefined;
  const invalid =
    trip && trip.startLat === trip.endLat && trip.startLng === trip.endLng;
  useEffect(() => {
    if (!trip || invalid) return;
    let active = true;
    const start = `${trip.startLng},${trip.startLat}`,
      end = `${trip.endLng},${trip.endLat}`;
    get<Road>("route?" + query({ start, end }))
      .then((result) => {
        if (active) setPreview({ trip, road: result });
      })
      .catch(() => {
        /* The route preview can fall back to a dotted line. */
      });
    return () => {
      active = false;
    };
  }, [trip, invalid]);

  return (
    <Card>
      <PlaceField label="Pickup" pickup value={start} change={setStart} />
      <PlaceField label="Destination" value={end} change={setEnd} />
      {invalid && <Text style={s.error}>Choose a different destination.</Text>}
      {trip && !invalid && (
        <>
          <RouteMap trip={trip} path={road?.coordinates} />
          <Text style={s.meta}>
            {road
              ? `${road.distanceKm} km • about ${road.durationMin} min`
              : "Direct line • road route unavailable"}
          </Text>
        </>
      )}
      <Text style={s.label}>Departure • {when(date)}</Text>
      <View style={s.row}>
        <View style={{ flex: 1 }}>
          <Button
            title="Set date"
            tone="light"
            onPress={() => setMode("date")}
          />
        </View>
        <View style={{ flex: 1 }}>
          <Button
            title="Set time"
            tone="light"
            onPress={() => setMode("time")}
          />
        </View>
      </View>
      {mode && (
        <>
          <DateTimePicker
            key={mode}
            mode={mode}
            value={date}
            minimumDate={mode === "date" ? new Date() : undefined}
            display={Platform.OS === "ios" ? "spinner" : "default"}
            onDismiss={() => setMode(undefined)}
            onValueChange={(_, next) => {
              if (Platform.OS !== "ios") setMode(undefined);
              setDate(next);
            }}
          />
          {Platform.OS === "ios" && (
            <Button
              title="Done"
              tone="light"
              onPress={() => setMode(undefined)}
            />
          )}
        </>
      )}
      {onSeats && seats && <Seats value={seats} change={onSeats} />}
      {date.getTime() <= now && (
        <Text style={s.error}>Choose a future departure.</Text>
      )}
      <Button
        title={busy ? "Please wait…" : label}
        disabled={busy || !trip || invalid || date.getTime() <= now}
        onPress={() =>
          trip &&
          submit({
            ...trip,
            departureTime: date.toISOString(),
            routeCoordinates: road?.coordinates,
          })
        }
      />
    </Card>
  );
}
