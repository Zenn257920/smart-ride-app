import { useCallback, useState, type ReactNode } from "react";

import { MapSheet } from "./MapSheet";
import { get } from "../api";
import { useResource } from "../hooks";
import type { Booking, RideRequest } from "../models";
import { useUser } from "../session";
import UsersRound from "lucide-react-native/icons/users-round";
import ArrowRight from "lucide-react-native/icons/arrow-right";
import { CityRide } from "../artwork";
import { EmptyState } from "../components";
import CarFront from "lucide-react-native/icons/car-front";
import { Button, Feedback, Choice, green, muted } from "../ui";
import {
  availableOffers,
  fullRoute,
  fullRouteFare,
  joinableRequests,
  type DriverOffer,
} from "./browse";
import { RequestChoice, RideChoice } from "./PassengerCards";

async function loadOffers(userId: string) {
  const [{ rides }, { bookings }] = await Promise.all([
    get<{ rides: DriverOffer[] }>("rides"),
    get<{ bookings: Booking[] }>("bookings"),
  ]);
  return availableOffers(rides, bookings, userId, Date.now());
}

async function loadGroups(userId: string) {
  const { requests } = await get<{ requests: RideRequest[] }>("ride-requests");
  return joinableRequests(requests, userId, Date.now());
}

function Listings<T>({
  empty,
  resource,
  render,
}: {
  empty: ReactNode;
  resource: ReturnType<typeof useResource<T[]>>;
  render: (item: T) => ReactNode;
}) {
  const { data, loading, error, reload } = resource;
  const [limit, setLimit] = useState(3);
  return (
    <>
      <Feedback loading={loading && !data} error={error} reload={reload} />
      {data && !error && (
        <>
          {!data.length && empty}
          {data.slice(0, limit).map(render)}
          {data.length > limit && (
            <Button
              title={`Show more (${data.length - limit} remaining)`}
              tone="light"
              onPress={() => setLimit(limit + 5)}
            />
          )}
          {limit > 3 && data.length > 3 && (
            <Button
              title="Show fewer"
              tone="light"
              onPress={() => setLimit(3)}
            />
          )}
        </>
      )}
    </>
  );
}

export function BrowseRides({
  search,
  booked,
}: {
  search: () => void;
  booked: () => void;
}) {
  const { id } = useUser();
  const offers = useResource(useCallback(() => loadOffers(id), [id]));
  const groups = useResource(useCallback(() => loadGroups(id), [id]));
  function refresh() {
    void offers.reload();
    void groups.reload();
  }

  const [kind, setKind] = useState<"offers" | "groups">("offers");
  const [focus, setFocus] = useState<string>();
  const list = kind === "offers" ? offers.data : groups.data;
  const selected = list?.find((item) => item.id === focus) ?? list?.[0];

  return (
    <MapSheet
      listKey={kind}
      title="Explore rides"
      mode="search"
      action={search}
      trip={selected}
      reload={refresh}
      refreshing={offers.loading || groups.loading}
      toolbar={
        <RideTabs
          value={kind}
          change={(k) => {
            setKind(k);
            setFocus(undefined);
          }}
        />
      }
    >
      {kind === "offers" ? (
        <Listings
          key="offers"
          resource={offers}
          empty={<EmptyRides search={search} />}
          render={(ride) => (
            <RideChoice
              key={ride.id}
              ride={ride}
              driverName={ride.driverName}
              fare={fullRouteFare(ride)}
              plan={fullRoute(ride)}
              booked={booked}
              selected={selected?.id === ride.id}
              preview={() => setFocus(ride.id)}
            />
          )}
        />
      ) : (
        <Listings
          key="groups"
          resource={groups}
          empty={<EmptyRides groups search={search} />}
          render={(request) => (
            <RequestChoice
              key={request.id}
              request={request}
              plan={fullRoute(request)}
              booked={booked}
              selected={selected?.id === request.id}
              preview={() => setFocus(request.id)}
            />
          )}
        />
      )}
    </MapSheet>
  );
}

function RideTabs({
  value,
  change,
}: {
  value: "offers" | "groups";
  change: (v: "offers" | "groups") => void;
}) {
  return (
    <Choice<"offers" | "groups">
      value={value}
      change={change}
      options={[
        [
          "offers",
          "Driver offers",
          <CarFront
            key="offers"
            size={18}
            color={value === "offers" ? green : muted}
          />,
        ],
        [
          "groups",
          "Groups",
          <UsersRound
            key="groups"
            size={18}
            color={value === "groups" ? green : muted}
          />,
        ],
      ]}
    />
  );
}

function EmptyRides({
  groups,
  search,
}: {
  groups?: boolean;
  search: () => void;
}) {
  return (
    <EmptyState
      art={<CityRide height={94} />}
      title={groups ? "No open groups" : "No driver offers yet"}
    >
      <Button
        title="Plan a ride"
        trailingIcon={<ArrowRight size={18} color="white" />}
        onPress={search}
      />
    </EmptyState>
  );
}
