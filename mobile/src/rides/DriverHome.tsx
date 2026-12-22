import { useState } from "react";
import { Text } from "react-native";
import { router } from "expo-router";
import { ApiError, get, post } from "../api";
import { useAction, useResource } from "../hooks";
import { money, when, type DriverData, type RideRequest } from "../models";
import {
  Button,
  Card,
  confirmAction,
  Feedback,
  Field,
  Page,
  Route,
  s,
} from "../ui";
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
  const [planning, setPlanning] = useState(false);
  const [seats, setSeats] = useState(3);
  const { busy, run } = useAction();

  function offer(plan: Plan) {
    confirmAction(
      "Publish this ride?",
      `${plan.startLabel} to ${plan.endLabel} • ${when(plan.departureTime)} • ${seats} seats`,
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
      `${request.passengers.length} passenger(s) • ${when(request.departureTime)}`,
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
      <Page title="Offer a ride">
        <Planner
          label="Publish ride"
          submit={offer}
          seats={seats}
          onSeats={setSeats}
          busy={busy}
        />
        <Button
          title="Back to dashboard"
          tone="light"
          disabled={busy}
          onPress={() => setPlanning(false)}
        />
      </Page>
    );

  return (
    <Page title="Driver dashboard" reload={reload} refreshing={loading}>
      <Feedback error={error} loading={loading && !data} reload={reload} />
      {data === null && <Register reload={reload} />}
      {data && (
        <>
          <Card>
            <Text style={s.caption}>Total earnings</Text>
            <Text style={s.title}>{money(data.stats.totalEarnings)}</Text>
            <Text style={s.meta}>
              {data.stats.activeRides} active rides •{" "}
              {money(data.cashToCollect.total)} cash to collect
            </Text>
            <Button title="Offer a ride" onPress={() => setPlanning(true)} />
          </Card>
          <Text style={s.heading}>Passenger requests</Text>
          {!data.pendingRequests.length && (
            <Text style={s.meta}>
              No requests waiting. Pull down to refresh.
            </Text>
          )}
          {data.pendingRequests.map((request) => (
            <Card key={request.id}>
              <Text style={s.caption}>{when(request.departureTime)}</Text>
              <Route trip={request} />
              <Text style={s.meta}>
                {request.passengers.length} passenger(s)
              </Text>
              <Button
                title="Accept"
                disabled={busy}
                onPress={() => respond(request, "accept")}
              />
              <Button
                title="Decline"
                disabled={busy}
                tone="light"
                onPress={() => respond(request, "reject")}
              />
            </Card>
          ))}
        </>
      )}
    </Page>
  );
}
