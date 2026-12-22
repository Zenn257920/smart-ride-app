import { useState } from "react";
import { Linking, Pressable, Text, View } from "react-native";
import { router } from "expo-router";
import Star from "lucide-react-native/icons/star";
import Phone from "lucide-react-native/icons/phone";
import Armchair from "lucide-react-native/icons/armchair";
import Banknote from "lucide-react-native/icons/banknote";
import UsersRound from "lucide-react-native/icons/users-round";
import { CityRide, Vehicle } from "../../artwork";
import { Departure, Detail, EmptyState, Status } from "../../components";
import { countLabel, paymentName } from "../../presentation";
import { get, post } from "../../api";
import { useAction, useResource } from "../../hooks";
import { money, type Booking, type Ride, type RideRequest } from "../../models";
import { dashboard } from "../../rides/DriverHome";
import { ShareLocation, TrackDriver } from "../../rides/Tracking";
import { useUser } from "../../session";
import {
  Button,
  Card,
  confirmAction,
  Feedback,
  green,
  muted,
  Page,
  Route,
  s,
} from "../../ui";

export default function Trips() {
  return useUser().user_type === "driver" ? (
    <DriverTrips />
  ) : (
    <PassengerTrips />
  );
}

function Call({ phone, name }: { phone: string; name: string }) {
  const { run } = useAction();
  return (
    <Button
      icon={<Phone size={18} color={green} />}
      title={`Call ${name}`}
      tone="light"
      onPress={() =>
        run(async () => {
          await Linking.openURL("tel:" + phone.replace(/[^+0-9]/g, ""));
        })
      }
    />
  );
}

async function passengerTrips() {
  const [{ bookings }, { requests }] = await Promise.all([
    get<{ bookings: Booking[] }>("bookings"),
    get<{ requests: RideRequest[] }>("ride-requests?mine=1"),
  ]);
  return { bookings, requests: requests.filter((r) => r.status === "open") };
}

function PassengerTrips() {
  const user = useUser();
  const { data, reload, loading, error } = useResource(passengerTrips);
  const { busy, run } = useAction();
  function cancel(path: string, title: string, detail: string) {
    confirmAction(title, detail, () =>
      run(async () => {
        await post(path);
        await reload();
      }),
    );
  }
  return (
    <Page title="My trips" reload={reload} refreshing={loading}>
      <Feedback error={error} loading={!data && loading} reload={reload} />
      {data && !data.bookings.length && !data.requests.length && (
        <Card>
          <EmptyState title="No trips yet" art={<CityRide height={142} />} />
          <Button title="Explore rides" onPress={() => router.navigate("/")} />
        </Card>
      )}
      {data?.requests.map((request) => {
        const owner = request.passengerId === user.id;
        const action = owner ? "cancel" : "leave";
        const title = owner ? "Cancel request" : "Leave group";
        return (
          <Card key={request.id}>
            <TripHeader status="waiting" time={request.departureTime} />
            <Route trip={request} />
            <Detail
              icon={<UsersRound color={muted} size={18} />}
              label="Group"
              value={countLabel(request.passengers.length, "passenger")}
            />
            <Button
              title={title}
              tone="danger"
              disabled={busy}
              onPress={() =>
                cancel(
                  `ride-requests/${request.id}/${action}`,
                  title + "?",
                  owner
                    ? "This cancels the request for everyone."
                    : "Your seat will be released.",
                )
              }
            />
          </Card>
        );
      })}
      {data?.bookings.map((booking) => {
        const { ride, status } = booking;
        const confirmed = status === "confirmed";
        return (
          <Card key={booking.id}>
            <TripHeader
              status={confirmed ? (ride?.tripStatus ?? status) : status}
              time={ride?.departureTime}
            />
            {ride && (
              <>
                <Route trip={ride} />
                <View style={s.row}>
                  <Vehicle width={65} />
                  <View style={{ flex: 1, gap: 3 }}>
                    <Text style={s.label}>{ride.driverName || "Driver"}</Text>
                    <Text style={s.meta}>{ride.carModel}</Text>
                  </View>
                  {!!ride.carPlate && (
                    <Text
                      style={[
                        s.label,
                        {
                          backgroundColor: "#fff1cf",
                          borderRadius: 6,
                          padding: 6,
                          flexShrink: 1,
                        },
                      ]}
                    >
                      {ride.carPlate}
                    </Text>
                  )}
                </View>
                {confirmed && ride.driverPhone && (
                  <Call name="driver" phone={ride.driverPhone} />
                )}
                {confirmed && ride.tripStatus === "started" && (
                  <TrackDriver rideId={ride.id} />
                )}
              </>
            )}
            <Detail
              icon={<Armchair color={muted} size={18} />}
              label="Seats"
              value={String(booking.seats)}
            />
            <Detail
              icon={<Banknote color={muted} size={18} />}
              label={paymentName(booking.paymentMethod)}
              value={money(booking.totalPrice)}
            />
            {confirmed && ride?.tripStatus === "scheduled" && (
              <Button
                title="Cancel booking"
                tone="danger"
                disabled={busy}
                onPress={() =>
                  cancel(
                    `bookings/${booking.id}/cancel`,
                    "Cancel booking?",
                    "Late cancellations may receive only a partial refund. This releases your seats.",
                  )
                }
              />
            )}
            {status === "completed" && <Rating bookingId={booking.id} />}
          </Card>
        );
      })}
    </Page>
  );
}

function TripHeader({ status, time }: { status: string; time?: string }) {
  return (
    <View
      style={[s.row, { justifyContent: "space-between", flexWrap: "wrap" }]}
    >
      <Status value={status} />
      {time && <Departure time={time} />}
    </View>
  );
}

function Rating({ bookingId }: { bookingId: string }) {
  const { busy, run } = useAction();
  const [rating, setRating] = useState<number>();
  const [selected, setSelected] = useState(0);
  return (
    <>
      <Text style={s.label}>{rating ? "Rating saved" : "Rate driver"}</Text>
      <View style={s.row}>
        {[1, 2, 3, 4, 5].map((stars) => (
          <Pressable
            key={stars}
            accessibilityRole="button"
            accessibilityLabel={countLabel(stars, "star")}
            accessibilityState={{ selected: stars <= selected }}
            onPress={() => setSelected(stars)}
            style={{
              flex: 1,
              minHeight: 44,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <Star
              size={27}
              color={stars <= selected ? "#ba7309" : "#96a89f"}
              fill={stars <= selected ? "#ffcb55" : "transparent"}
            />
          </Pressable>
        ))}
      </View>
      {!!selected && selected !== rating && (
        <Button
          title="Save rating"
          disabled={busy}
          tone="light"
          onPress={() =>
            run(async () => {
              await post("ratings", { bookingId, stars: selected });
              setRating(selected);
            })
          }
        />
      )}
    </>
  );
}

function DriverTrips() {
  const { data, reload, loading, error } = useResource(dashboard);
  return (
    <Page title="My rides" reload={reload} refreshing={loading}>
      <Feedback error={error} loading={loading && !data} reload={reload} />
      {(data === null || (data && !data.offeredRides.length)) && (
        <Card>
          <EmptyState
            art={<CityRide height={140} />}
            title={data ? "No rides yet" : "Register your vehicle"}
          />
          <Button title="Go to Drive" onPress={() => router.navigate("/")} />
        </Card>
      )}
      {data?.offeredRides.map((ride) => (
        <DriverRide key={ride.id} ride={ride} reload={reload} />
      ))}
    </Page>
  );
}

function DriverRide({
  ride,
  reload,
}: {
  ride: Ride;
  reload: () => Promise<void>;
}) {
  const { busy, run } = useAction();
  const [absent, setAbsent] = useState<string[]>([]);
  const active = ["open", "full"].includes(ride.status);
  const { tripStatus } = ride;
  function transition(
    title: string,
    detail: string,
    endpoint: string,
    body = {},
  ) {
    confirmAction(title, detail, () =>
      run(async () => {
        await post(`rides/${ride.id}/${endpoint}`, body);
        await reload();
      }),
    );
  }
  return (
    <Card>
      <TripHeader
        status={active ? tripStatus : ride.status}
        time={ride.departureTime}
      />
      <Route trip={ride} />
      <Detail
        icon={<Armchair color={green} size={19} />}
        label="Seats booked"
        value={`${ride.seatsTotal - ride.seatsAvailable} of ${ride.seatsTotal}`}
      />
      {active && (
        <>
          {ride.passengers?.map((p) => (
            <Card key={p.id}>
              <Text style={s.label}>{p.passengerName}</Text>
              {p.passengerPhone && (
                <Call name={p.passengerName} phone={p.passengerPhone} />
              )}
              {tripStatus === "arrived" && (
                <Button
                  tone={absent.includes(p.id) ? "danger" : "light"}
                  title={
                    absent.includes(p.id) ? "Undo no-show" : "Mark as no-show"
                  }
                  onPress={() =>
                    setAbsent((ids) =>
                      ids.includes(p.id)
                        ? ids.filter((id) => id !== p.id)
                        : [...ids, p.id],
                    )
                  }
                />
              )}
            </Card>
          ))}
          {tripStatus === "scheduled" && (
            <>
              <Button
                title="Start trip"
                disabled={busy}
                onPress={() =>
                  transition(
                    "Start trip?",
                    "Passengers will be notified.",
                    "trip",
                    { action: "start" },
                  )
                }
              />
              <Button
                title="Cancel ride"
                tone="danger"
                disabled={busy}
                onPress={() =>
                  transition(
                    "Cancel this ride?",
                    "This affects all passengers.",
                    "cancel",
                  )
                }
              />
            </>
          )}
          {tripStatus === "started" && (
            <>
              <ShareLocation rideId={ride.id} />
              <Button
                title="Mark arrived"
                disabled={busy}
                onPress={() =>
                  transition(
                    "Arrived at destination?",
                    "This ends location sharing.",
                    "trip",
                    { action: "arrive" },
                  )
                }
              />
            </>
          )}
          {tripStatus === "arrived" && (
            <Button
              title="Complete ride"
              disabled={busy}
              onPress={() =>
                transition(
                  "Settle this ride?",
                  `${countLabel(absent.length, "booking")} marked as no-shows. Check before settling.`,
                  "complete",
                  { noShowBookingIds: absent },
                )
              }
            />
          )}
        </>
      )}
    </Card>
  );
}
