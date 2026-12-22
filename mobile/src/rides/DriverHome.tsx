import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import Banknote from "lucide-react-native/icons/banknote";
import Wallet from "lucide-react-native/icons/wallet";
import CarFront from "lucide-react-native/icons/car-front";
import ChevronRight from "lucide-react-native/icons/chevron-right";
import { Vehicle } from "../artwork";
import { countLabel, placeLabel } from "../presentation";
import { EmptyState } from "../components";
import { router } from "expo-router";
import { MapSheet } from "./MapSheet";
import { RidePanel } from "./RidePanel";
import { ApiError, get, post } from "../api";
import { useAction, useResource } from "../hooks";
import { money, when, type DriverData, type RideRequest } from "../models";
import { Button, Card, confirmAction, Feedback, Field, Page, s } from "../ui";
import { Planner, type Plan } from "./Planner";

export async function dashboard() {
  try {
    return await get<DriverData>("driver/dashboard");
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) return null;
    throw err;
  }
}

function Register({ reload }: { reload: () => Promise<void> }) {
  const [fields, setFields] = useState({
    licenseNumber: "",
    nrcNumber: "",
    carModel: "",
    carPlate: "",
    carColor: "",
  });
  const { busy, run } = useAction();
  const labels = {
    licenseNumber: "Driving licence",
    nrcNumber: "NRC number",
    carModel: "Vehicle model",
    carPlate: "Plate number",
    carColor: "Colour",
  };
  return (
    <Card>
      <Vehicle width={100} />
      <Text style={s.heading}>Register your vehicle</Text>
      {(Object.keys(labels) as (keyof typeof labels)[]).map((k) => (
        <Field
          key={k}
          label={labels[k]}
          value={fields[k]}
          onChangeText={(value) => setFields({ ...fields, [k]: value })}
        />
      ))}
      <Button
        title="Register"
        disabled={busy || Object.values(fields).some((v) => !v.trim())}
        onPress={() =>
          run(async () => {
            await post("driver/register", fields);
            await reload();
          })
        }
      />
    </Card>
  );
}

export function DriverHome() {
  const { data, loading, error, reload } = useResource(dashboard);
  const [focus, setFocus] = useState<string>();
  const [planning, setPlanning] = useState(false);
  const [seats, setSeats] = useState(3);
  const { busy, run } = useAction();

  function offer(plan: Plan) {
    confirmAction(
      "Publish this ride?",
      `${placeLabel(plan.startLabel)} to ${placeLabel(plan.endLabel)}\n${when(plan.departureTime)}\n${countLabel(seats, "seat")}`,
      () =>
        run(async () => {
          await post("rides", { ...plan, seatsTotal: seats });
          setPlanning(false);
          router.navigate("/trips");
        }),
    );
  }

  function respond(request: RideRequest, action: "accept" | "reject") {
    confirmAction(
      action === "accept" ? "Accept this group?" : "Decline this group?",
      `${countLabel(request.passengers.length, "passenger")}\n${when(request.departureTime)}`,
      () =>
        run(async () => {
          await post(`ride-requests/${request.id}/${action}`);
          if (action === "accept") router.navigate("/trips");
          else await reload();
        }),
    );
  }

  if (planning)
    return (
      <Page
        title="Offer a ride"
        onBack={busy ? undefined : () => setPlanning(false)}
      >
        <Planner
          label="Publish ride"
          submit={offer}
          seats={seats}
          onSeats={setSeats}
          busy={busy}
        />
      </Page>
    );

  if (!data)
    return (
      <Page title="Drive">
        <Feedback error={error} loading={loading} reload={reload} />
        {data === null && <Register reload={reload} />}
      </Page>
    );

  const selected =
    data.pendingRequests.find((r) => r.id === focus) ?? data.pendingRequests[0];
  return (
    <MapSheet
      mode="offer"
      action={() => setPlanning(true)}
      title="Drive"
      trip={selected}
      reload={reload}
      refreshing={loading}
    >
      <Feedback error={error} reload={reload} />
      <View
        style={{
          backgroundColor: "#075448",
          padding: 17,
          borderRadius: 20,
          gap: 12,
        }}
      >
        <View style={[s.row, { justifyContent: "space-between" }]}>
          <Wallet size={18} color="#b8f8d9" />
          <Text
            style={{
              flex: 1,
              color: "#d6ffea",
              fontSize: 14,
              fontWeight: "600",
            }}
          >
            Total earnings
          </Text>
          <CarFront size={19} color="white" />
          <Text style={{ color: "white", fontWeight: "600" }}>
            {data.stats.activeRides} active
          </Text>
        </View>
        <Text style={[s.title, { color: "white", fontSize: 26 }]}>
          {money(data.stats.totalEarnings)}
        </Text>
        <Pressable
          accessibilityRole="button"
          onPress={() => router.navigate("/trips")}
          style={[
            s.row,
            {
              justifyContent: "space-between",
              paddingTop: 10,
              borderTopColor: "#ffffff35",
              borderTopWidth: 1,
            },
          ]}
        >
          <Banknote size={19} color="white" />
          <Text style={{ color: "white", flex: 1 }}>
            {money(data.cashToCollect.total)} to collect
          </Text>
          <Text style={{ color: "white", fontWeight: "700" }}>My rides</Text>
          <ChevronRight size={17} color="white" />
        </Pressable>
      </View>
      {!data.pendingRequests.length ? (
        <EmptyState art={<Vehicle group />} title="No pending requests" />
      ) : (
        <Text style={s.heading}>Passenger requests</Text>
      )}
      {data.pendingRequests.map((request) => (
        <RidePanel
          key={request.id}
          trip={request}
          time={request.departureTime}
          group
          name="Ride request"
          capacity={countLabel(request.passengers.length, "passenger")}
          preview={() => setFocus(request.id)}
          selected={selected?.id === request.id}
        >
          <View style={s.row}>
            <View style={{ flex: 1 }}>
              <Button
                title="Decline"
                disabled={busy}
                tone="light"
                onPress={() => respond(request, "reject")}
              />
            </View>
            <View style={{ flex: 1 }}>
              <Button
                title="Accept"
                disabled={busy}
                onPress={() => respond(request, "accept")}
              />
            </View>
          </View>
        </RidePanel>
      ))}
    </MapSheet>
  );
}
