import { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Platform,
  Pressable,
  Text,
  View,
} from "react-native";
import * as Location from "expo-location";
import DateTimePicker from "@react-native-community/datetimepicker";
import CalendarDays from "lucide-react-native/icons/calendar-days";
import Clock3 from "lucide-react-native/icons/clock-3";
import MapPin from "lucide-react-native/icons/map-pin";
import LocateFixed from "lucide-react-native/icons/locate-fixed";
import ArrowUpDown from "lucide-react-native/icons/arrow-up-down";
import Plus from "lucide-react-native/icons/plus";
import Minus from "lucide-react-native/icons/minus";
import Armchair from "lucide-react-native/icons/armchair";
import Search from "lucide-react-native/icons/search";
import RouteIcon from "lucide-react-native/icons/route";
import { ActionSheet, IconButton } from "../components";
import { dayLabel, timeLabel, placeLabel } from "../presentation";
import {
  localMatches,
  YANGON_PLACES,
} from "../../../src/features/maps/yangon-places";
import { get } from "../api";
import { useAction } from "../hooks";
import { journey, query, type Journey, type Place } from "../models";
import { Button, Card, Field, green, mint, s, ink, muted, border } from "../ui";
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

const landmarks = [
  "Yangon International Airport",
  "Hledan",
  "Myanmar Plaza",
  "Sule Pagoda",
  "Junction City",
  "Yangon Central Railway Station",
].flatMap((name) => {
  const place = YANGON_PLACES.find((p) => p.en === name);
  return place ? [{ label: place.en, lat: place.lat, lng: place.lng }] : [];
});
function PlaceSearch({
  pickup,
  select,
  close,
}: {
  pickup: boolean;
  select: (place: Place) => void;
  close: () => void;
}) {
  const [text, setText] = useState("");

  const [remote, setRemote] = useState<{
    query: string;
    places: Place[];
    failed?: boolean;
  }>();
  const { busy, run } = useAction();
  const q = text.trim();
  const local = localMatches(q);
  const current = remote?.query === q ? remote : undefined;
  const results = !q
    ? landmarks
    : current?.places.length
      ? current.places
      : local;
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

    const [address] = await Location.reverseGeocodeAsync(coords).catch(
      () => [],
    );
    const street = address?.street || address?.name;
    const district = address?.district || address?.city;
    const label = [street, district !== street ? district : undefined]
      .filter(Boolean)
      .join(", ");
    select({
      lat: coords.latitude,
      lng: coords.longitude,
      label: street ? label : "Pinned location",
    });
  }

  return (
    <ActionSheet
      title={pickup ? "Choose pickup" : "Where to?"}
      close={close}
      busy={busy}
      header={
        <Field
          label="Search places"
          icon={<Search color={muted} size={19} />}
          placeholder="Street or landmark"
          value={text}
          onChangeText={setText}
          autoFocus
          autoCapitalize="words"
          clearButtonMode="while-editing"
          editable={!busy}
        />
      }
    >
      {pickup && (
        <Pressable
          accessibilityRole="button"
          onPress={() => run(locate)}
          disabled={busy}
          style={[s.row, { minHeight: 48 }]}
        >
          {busy ? (
            <ActivityIndicator color={green} />
          ) : (
            <LocateFixed color={green} size={21} />
          )}
          <Text style={[s.label, { color: green }]}>
            {busy ? "Finding your location…" : "Use my location"}
          </Text>
        </Pressable>
      )}
      {!q && <Text style={s.caption}>Yangon landmarks</Text>}
      {results.slice(0, 6).map((place, i) => (
        <Pressable
          key={i}
          accessibilityRole="button"
          disabled={busy}
          onPress={() => select(place)}
          style={({ pressed }) => [
            s.row,
            {
              minHeight: 52,
              paddingVertical: 8,
              borderBottomWidth: 1,
              borderColor: border,
              opacity: pressed ? 0.6 : 1,
            },
          ]}
        >
          <View style={{ borderRadius: 18, backgroundColor: mint, padding: 8 }}>
            <MapPin color={green} size={17} />
          </View>
          <Text style={[s.label, { flex: 1 }]}>{place.label}</Text>
        </Pressable>
      ))}
      {hint === "Searching…" ? (
        <ActivityIndicator color={green} />
      ) : (
        !!hint && <Text style={s.meta}>{hint}</Text>
      )}
    </ActionSheet>
  );
}

export function Seats({
  value,
  change,
  max = 4,
}: {
  value: number;
  change: (n: number) => void;
  max?: number;
}) {
  return (
    <View style={s.row}>
      <Armchair size={20} color={muted} />
      <Text style={[s.label, { flex: 1 }]}>Seats</Text>
      <IconButton
        background={mint}
        label="Remove seat"
        disabled={value <= 1}
        onPress={() => change(value - 1)}
      >
        <Minus size={19} color={green} />
      </IconButton>
      <Text style={[s.heading, { minWidth: 26, textAlign: "center" }]}>
        {value}
      </Text>
      <IconButton
        background={mint}
        label="Add seat"
        disabled={value >= max}
        onPress={() => change(value + 1)}
      >
        <Plus size={19} color={green} />
      </IconButton>
    </View>
  );
}

export function Planner({
  initial,
  submit,
  label,
  busy,
  seats,
  onSeats,
}: {
  initial?: Plan;
  submit: (plan: Plan) => void;
  label: string;
  busy: boolean;
  seats?: number;
  onSeats?: (n: number) => void;
}) {
  const [start, setStart] = useState<Place | undefined>(
    () =>
      initial && {
        lat: initial.startLat,
        lng: initial.startLng,
        label: initial.startLabel,
      },
  );
  const [end, setEnd] = useState<Place | undefined>(
    () =>
      initial && {
        lat: initial.endLat,
        lng: initial.endLng,
        label: initial.endLabel,
      },
  );
  const [editing, setEditing] = useState<"Pickup" | "Destination">();
  const [date, setDate] = useState(() =>
    initial
      ? new Date(initial.departureTime)
      : new Date(Math.ceil((Date.now() + 3600000) / 900000) * 900000),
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
    <>
      <Card>
        <View style={s.row}>
          <View style={{ flex: 1 }}>
            {(["Pickup", "Destination"] as const).map((label, i) => {
              const place = i ? end : start;
              return (
                <Pressable
                  key={label}
                  disabled={busy}
                  accessibilityRole="button"
                  onPress={() => setEditing(label)}
                  style={({ pressed }) => [
                    s.row,
                    {
                      paddingVertical: 12,
                      borderBottomWidth: i ? 0 : 1,
                      borderColor: border,
                      opacity: pressed ? 0.6 : 1,
                    },
                  ]}
                >
                  <View
                    style={{
                      width: 13,
                      height: 13,
                      borderRadius: i ? 3 : 7,
                      backgroundColor: i ? ink : "white",
                      borderWidth: 3,
                      borderColor: i ? ink : green,
                    }}
                  />
                  <View style={{ flex: 1, gap: 4 }}>
                    <Text style={{ fontSize: 12, color: muted }}>{label}</Text>
                    <Text
                      style={[
                        s.label,
                        { fontSize: 16, color: place ? ink : green },
                      ]}
                    >
                      {place
                        ? placeLabel(place.label)
                        : i
                          ? "Where to?"
                          : "Set pickup"}
                    </Text>
                  </View>
                </Pressable>
              );
            })}
          </View>
          <IconButton
            label="Swap pickup and destination"
            background={mint}
            disabled={busy || (!start && !end)}
            onPress={() => {
              setStart(end);
              setEnd(start);
            }}
          >
            <ArrowUpDown size={19} color={green} />
          </IconButton>
        </View>
        {editing && (
          <PlaceSearch
            pickup={editing === "Pickup"}
            close={() => setEditing(undefined)}
            select={(place) => {
              if (editing === "Pickup") setStart(place);
              else setEnd(place);
              setEditing(undefined);
            }}
          />
        )}
        {invalid && (
          <Text accessibilityRole="alert" style={s.error}>
            Choose a different destination.
          </Text>
        )}
        <Text style={s.label}>Departure</Text>
        <View style={s.row}>
          {(["date", "time"] as const).map((type) => {
            const Icon = type === "date" ? CalendarDays : Clock3;
            const value =
              type === "date" ? dayLabel(date, new Date(now)) : timeLabel(date);
            return (
              <Pressable
                key={type}
                accessibilityRole="button"
                disabled={busy}
                accessibilityLabel={"Change " + type + ", " + value}
                onPress={() => setMode(type)}
                style={({ pressed }) => [
                  s.row,
                  {
                    flex: 1,
                    backgroundColor: mint,
                    gap: 7,
                    borderRadius: 15,
                    minHeight: 50,
                    padding: 10,
                    justifyContent: "center",
                    opacity: pressed ? 0.7 : 1,
                  },
                ]}
              >
                <Icon size={19} color={green} />
                <Text style={[s.label, { color: green, flexShrink: 1 }]}>
                  {value}
                </Text>
              </Pressable>
            );
          })}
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
      </Card>
      {trip && !invalid && (
        <Card>
          <RouteMap trip={trip} path={road?.coordinates} />
          <View style={s.row}>
            <RouteIcon size={19} color={green} />
            {road ? (
              <>
                <Text style={[s.label, { flex: 1 }]}>{road.distanceKm} km</Text>
                <Clock3 size={17} color={muted} />
                <Text style={s.label}>{road.durationMin} min</Text>
              </>
            ) : (
              <Text style={s.meta}>Approximate route</Text>
            )}
          </View>
        </Card>
      )}
      <Button
        title={label}
        loading={busy}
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
    </>
  );
}
