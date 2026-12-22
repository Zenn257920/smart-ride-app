import { useState } from "react";
import { Alert, Text, View, useWindowDimensions } from "react-native";
import Banknote from "lucide-react-native/icons/banknote";
import Wallet from "lucide-react-native/icons/wallet";
import Info from "lucide-react-native/icons/info";
import ArrowRight from "lucide-react-native/icons/arrow-right";
import { recalcRequestBreakdown } from "../../../src/features/ride-requests/ride-requests";
import { MAX_REQUEST_MEMBERS } from "../../../src/features/ride-requests/request-matching";
import { post } from "../api";
import { ActionSheet, Departure, Detail, Status } from "../components";
import { Vehicle } from "../artwork";
import { useAction, useIdempotentPost } from "../hooks";
import { money, type Ride, type RideRequest } from "../models";
import { countLabel } from "../presentation";
import { useUser } from "../session";
import { Button, Choice, Route, s, green, muted, paper } from "../ui";
import { Seats } from "./Planner";
import type { Fare, TripPlan } from "./browse";
import { RidePanel } from "./RidePanel";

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

function FareRow({
  fare,
  caption,
  title,
  open,
}: {
  fare: string;
  caption: string;
  title: string;
  open: () => void;
}) {
  const { width, fontScale } = useWindowDimensions();
  const stacked = (width - 64) / fontScale < (fare.length > 12 ? 335 : 250);
  return (
    <View
      style={
        stacked
          ? { gap: 10 }
          : [s.row, { justifyContent: "space-between", flexWrap: "wrap" }]
      }
    >
      <View style={{ gap: 3 }}>
        <Text style={[s.heading, { fontSize: 17 }]}>{fare}</Text>
        <Text style={{ color: muted, fontSize: 12 }}>{caption}</Text>
      </View>
      <Button
        title={title}
        onPress={open}
        trailingIcon={<ArrowRight size={16} color="white" />}
      />
    </View>
  );
}

function Total({ label, amount }: { label: string; amount: string }) {
  return (
    <View
      style={[s.row, { justifyContent: "space-between", flexWrap: "wrap" }]}
    >
      <Text style={s.meta}>{label}</Text>
      <Text style={s.heading}>{amount}</Text>
    </View>
  );
}

function FareNotice({ group = false }: { group?: boolean }) {
  return (
    <View
      style={[s.row, { padding: 13, backgroundColor: paper, borderRadius: 14 }]}
    >
      <Info size={18} color={muted} />
      <Text style={[s.meta, { flex: 1, fontSize: 13, lineHeight: 19 }]}>
        {group
          ? "Your wallet is charged now. Your share can change as riders join or leave. A driver still needs to accept."
          : "Your fare may change as other passengers book seats."}
      </Text>
    </View>
  );
}

type Selection = {
  plan: TripPlan;
  booked: () => void;
  selected: boolean;
  preview: () => void;
};

export function RideChoice({
  ride,
  driverName,
  fare,
  plan,
  booked,
  selected,
  preview,
}: Selection & { ride: Ride; driverName: string; fare: Fare }) {
  const [review, setReview] = useState(false);
  const [requested, setRequested] = useState(1);
  const [method, setMethod] = useState<Payment>("cash");
  const { busy, run } = useAction();
  const send = useIdempotentPost();
  const max = Math.min(4, ride.seatsAvailable);
  const seats = Math.min(requested, max);
  async function book() {
    ensureUpcoming(ride.departureTime);
    await send(`rides/${ride.id}/book`, {
      ...plan,
      seats,
      paymentMethod: method,
    });
    setReview(false);
    booked();
  }

  return (
    <RidePanel
      name={driverName}
      detail={ride.carModel}
      capacity={countLabel(ride.seatsAvailable, "seat") + " left"}
      time={ride.departureTime}
      trip={ride}
      preview={preview}
      selected={selected}
    >
      <FareRow
        fare={estimate(fare, 1)}
        caption="Estimate per seat"
        title="Choose seats"
        open={() => {
          preview();
          setReview(true);
        }}
      />
      {review && (
        <ActionSheet
          title="Review ride"
          close={() => setReview(false)}
          busy={busy}
          footer={
            <>
              <Total label="Estimated total" amount={estimate(fare, seats)} />
              <Button
                title="Confirm booking"
                loading={busy}
                disabled={max < 1}
                onPress={() => run(book)}
              />
            </>
          }
        >
          <View style={s.row}>
            <Vehicle width={80} />
            <View style={{ gap: 3, flex: 1 }}>
              <Text style={s.heading}>{driverName}</Text>
              {!!ride.carModel && <Text style={s.meta}>{ride.carModel}</Text>}
            </View>
          </View>
          <Departure time={ride.departureTime} />
          <Route trip={plan} />
          <Seats value={seats} change={setRequested} max={max} />
          <View style={{ gap: 8 }}>
            <Text style={s.label}>Payment</Text>
            <Choice<Payment>
              value={method}
              change={setMethod}
              options={[
                [
                  "cash",
                  "Cash",
                  <Banknote
                    key="cash"
                    color={method === "cash" ? green : muted}
                    size={20}
                  />,
                ],
                [
                  "ewallet",
                  "Wallet",
                  <Wallet
                    key="wallet"
                    color={method === "ewallet" ? green : muted}
                    size={19}
                  />,
                ],
              ]}
            />
          </View>
          <FareNotice />
        </ActionSheet>
      )}
    </RidePanel>
  );
}

export function RequestButton({
  plan,
  price,
  request,
  booked,
  preview,
}: {
  plan: TripPlan;
  price: number;
  request?: RideRequest;
  booked: () => void;
  preview?: () => void;
}) {
  const [review, setReview] = useState(false);
  const { busy, run } = useAction();
  const departure = request?.departureTime ?? plan.departureTime;
  async function reserve() {
    ensureUpcoming(departure);
    const receipt = await post<{ passenger?: { paidAmount: number } }>(
      request ? `ride-requests/${request.id}/join` : "ride-requests",
      plan,
    );
    setReview(false);
    booked();
    if (receipt?.passenger)
      Alert.alert(
        "Request saved",
        "Wallet prepayment " + money(receipt.passenger.paidAmount),
      );
  }
  return (
    <>
      <FareRow
        fare={money(price)}
        caption="Est. prepayment"
        title={request ? "Join group" : "Request ride"}
        open={() => {
          preview?.();
          setReview(true);
        }}
      />
      {review && (
        <ActionSheet
          title={request ? "Join group" : "Request ride"}
          busy={busy}
          close={() => setReview(false)}
          footer={
            <>
              <Total label="Est. prepayment" amount={money(price)} />
              <Button
                title={request ? "Confirm and join" : "Confirm request"}
                loading={busy}
                onPress={() => run(reserve)}
              />
            </>
          }
        >
          <Status value="waiting" />
          <Departure time={departure} />
          <Route trip={plan} />
          <Detail
            label="Payment"
            icon={<Wallet size={19} color={green} />}
            value="Wallet"
          />
          <FareNotice group />
        </ActionSheet>
      )}
    </>
  );
}

export function RequestChoice({
  request,
  plan,
  booked,
  selected,
  preview,
}: Selection & { request: RideRequest }) {
  const { id } = useUser();
  const share = recalcRequestBreakdown(
    [...request.passengers, { ...plan, passengerId: id }],
    request,
  ).at(-1);
  return (
    <RidePanel
      group
      name="Waiting for driver"
      capacity={`${request.passengers.length} of ${MAX_REQUEST_MEMBERS} riders`}
      trip={request}
      time={request.departureTime}
      selected={selected}
      preview={preview}
    >
      {share && (
        <RequestButton
          price={share.passengerPrice}
          request={request}
          plan={plan}
          booked={booked}
          preview={preview}
        />
      )}
    </RidePanel>
  );
}
