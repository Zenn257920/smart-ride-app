import { useState } from "react";
import { Linking, Pressable, Text, View } from "react-native";
import { get, post } from "../../api";
import { useAction, useResource } from "../../hooks";
import {
  money,
  when,
  type Booking,
  type Ride,
  type RideRequest,
} from "../../models";
import { dashboard } from "../../rides/DriverHome";
import { ShareLocation, TrackDriver } from "../../rides/Tracking";
import { useUser } from "../../session";
import {
  Button,
  Card,
  confirmAction,
  Feedback,
  green,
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
        <Text style={s.meta}>
          Your bookings and open requests will appear here.
        </Text>
      )}
      {data?.requests.map((request) => {
        const owner = request.passengerId === user.id;
        const action = owner ? "cancel" : "leave";
        const title = owner ? "Cancel request" : "Leave group";
        return (
          <Card key={request.id}>
            <Text style={s.caption}>Waiting for a driver</Text>
            <Route trip={request} />
            <Text style={s.meta}>
              {when(request.departureTime)} • {request.passengers.length}{" "}
              passenger(s)
            </Text>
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
            <Text style={s.caption}>
              {confirmed ? (ride?.tripStatus ?? status) : status}
            </Text>
            {ride && (
              <>
                <Route trip={ride} />
                <Text style={s.meta}>
                  {when(ride.departureTime)}
                  {"\n"}
                  {ride.driverName} • {ride.carModel} {ride.carPlate}
                </Text>
                {confirmed && ride.driverPhone && (
                  <Call name="driver" phone={ride.driverPhone} />
                )}
                {confirmed && ride.tripStatus === "started" && (
                  <TrackDriver rideId={ride.id} />
                )}
              </>
            )}
            <Text style={s.label}>
              {booking.seats} seat(s) • {money(booking.totalPrice)} •{" "}
              {booking.paymentMethod}
            </Text>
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
            accessibilityLabel={stars + " stars"}
            onPress={() => setSelected(stars)}
            style={{
              flex: 1,
              minHeight: 44,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <Text style={{ fontSize: 28, color: green }}>
              {stars <= selected ? "★" : "☆"}
            </Text>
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
      {data === null && (
        <Text style={s.meta}>Register your vehicle in Drive first.</Text>
      )}
      {data && !data.offeredRides.length && (
        <Text style={s.meta}>Offer your first ride from Drive.</Text>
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
      <Text style={s.caption}>
        {active ? tripStatus : ride.status} • {when(ride.departureTime)}
      </Text>
      <Route trip={ride} />
      <Text style={s.meta}>
        {ride.seatsTotal - ride.seatsAvailable} of {ride.seatsTotal} seats
        booked
      </Text>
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
                    absent.includes(p.id) ? "No-show • undo" : "Mark as no-show"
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
                  `${absent.length} booking(s) marked as no-shows. Check these before settling.`,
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
