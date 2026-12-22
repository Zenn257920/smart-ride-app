import { useState } from "react";
import { Alert, Text } from "react-native";
import { recalcRequestBreakdown } from "../../../src/features/ride-requests/ride-requests";
import { MAX_REQUEST_MEMBERS } from "../../../src/features/ride-requests/request-matching";
import { post } from "../api";
import { useAction, useIdempotentPost } from "../hooks";
import { money, when, type Ride, type RideRequest } from "../models";
import { useUser } from "../session";
import { Button, Card, Choice, confirmAction, Route, s } from "../ui";
import { Seats } from "./Planner";
import type { Fare, TripPlan } from "./browse";

type Payment = "cash" | "ewallet";

function estimate({ min, max }: Fare, seats: number) {
  return min === max
    ? money(min * seats)
    : `${money(min * seats).replace(" MMK", "")}–${money(max * seats)}`;
}

function ensureUpcoming(departureTime: string) {
  if (!(Date.parse(departureTime) > Date.now())) {
    throw new Error(
      "This departure has passed. Refresh Explore for upcoming trips.",
    );
  }
}

export function RideChoice({
  ride,
  driverName,
  fare,
  plan,
  booked,
  compact = false,
}: {
  ride: Ride;
  driverName: string;
  fare: Fare;
  plan: TripPlan;
  booked: () => void;
  compact?: boolean;
}) {
  const [expanded, setExpanded] = useState(!compact);
  const [requested, setRequested] = useState(1);
  const [method, setMethod] = useState<Payment>("cash");
  const { busy, run } = useAction();
  const send = useIdempotentPost();
  const max = Math.min(4, ride.seatsAvailable);
  const seats = Math.min(requested, max);
  const total = estimate(fare, seats);

  function book() {
    confirmAction(
      "Confirm booking",
      `${plan.startLabel} → ${plan.endLabel}\n${when(ride.departureTime)} with ${driverName}\n${seats} seat(s) • ${method === "cash" ? "Cash" : "Wallet"}\nEstimated total ${total}. The fare may change as seats fill.`,
      () =>
        run(async () => {
          ensureUpcoming(ride.departureTime);
          await send(`rides/${ride.id}/book`, {
            ...plan,
            seats,
            paymentMethod: method,
          });
          booked();
        }),
    );
  }

  return (
    <Card>
      <Text style={s.caption}>Driver • {when(ride.departureTime)}</Text>
      <Text style={s.heading}>
        {driverName} • {ride.carModel}
      </Text>
      <Route trip={ride} />
      <Text style={s.meta}>
        {ride.seatsAvailable} {ride.seatsAvailable === 1 ? "seat" : "seats"}{" "}
        left • ~{estimate(fare, 1)} per seat
      </Text>
      {expanded && (
        <>
          <Seats value={seats} change={setRequested} max={max} />
          <Choice<Payment>
            value={method}
            change={setMethod}
            options={[
              ["cash", "Cash"],
              ["ewallet", "Wallet"],
            ]}
          />
          <Button
            title={`Book • ~${total}`}
            disabled={busy || max < 1}
            onPress={book}
          />
        </>
      )}
      {compact && (
        <Button
          tone="light"
          title={expanded ? "Close options" : "Choose seats"}
          disabled={busy}
          onPress={() => setExpanded(!expanded)}
        />
      )}
    </Card>
  );
}

export function RequestButton({
  plan,
  price,
  request,
  booked,
}: {
  plan: TripPlan;
  price: number;
  request?: RideRequest;
  booked: () => void;
}) {
  const { busy, run } = useAction();
  const departure = request?.departureTime ?? plan.departureTime;
  function reserve() {
    confirmAction(
      request ? "Join this group?" : "Request a ride?",
      `${plan.startLabel} → ${plan.endLabel}\n${when(departure)}\nEstimated wallet prepayment ${money(price)}. Your share can change as people join or leave. A driver still needs to accept.`,
      () =>
        run(async () => {
          ensureUpcoming(departure);
          const result = await post<{ passenger?: { paidAmount: number } }>(
            request ? `ride-requests/${request.id}/join` : "ride-requests",
            plan,
          );
          if (result.passenger)
            Alert.alert(
              "Request saved",
              `Prepaid ${money(result.passenger.paidAmount)}`,
            );
          booked();
        }),
    );
  }
  return (
    <Button
      title={`${request ? "Join group" : "Request"} • ~${money(price)}`}
      disabled={busy}
      onPress={reserve}
    />
  );
}

export function RequestChoice({
  request,
  plan,
  booked,
}: {
  request: RideRequest;
  plan: TripPlan;
  booked: () => void;
}) {
  const { id } = useUser();
  const share = recalcRequestBreakdown(
    [...request.passengers, { ...plan, passengerId: id }],
    request,
  ).at(-1);
  return (
    <Card>
      <Text style={s.caption}>Group • {when(request.departureTime)}</Text>
      <Route trip={request} />
      <Text style={s.meta}>
        {request.passengers.length} of {MAX_REQUEST_MEMBERS} riders • Waiting
        for a driver
      </Text>
      {share && (
        <RequestButton
          price={share.passengerPrice}
          request={request}
          plan={plan}
          booked={booked}
        />
      )}
    </Card>
  );
}
