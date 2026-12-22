import { useCallback, useState, type ReactNode } from "react";
import { Text } from "react-native";
import { get } from "../api";
import { useResource } from "../hooks";
import type { Booking, RideRequest } from "../models";
import { useUser } from "../session";
import { Button, Feedback, Page, s } from "../ui";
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
  title,
  empty,
  resource,
  render,
}: {
  title: string;
  empty: string;
  resource: ReturnType<typeof useResource<T[]>>;
  render: (item: T) => ReactNode;
}) {
  const { data, loading, error, reload } = resource;
  const [limit, setLimit] = useState(3);
  return (
    <>
      <Text accessibilityRole="header" style={s.heading}>
        {title}
        {data && !error ? ` (${data.length})` : ""}
      </Text>
      <Feedback loading={loading && !data} error={error} reload={reload} />
      {data && !error && (
        <>
          {!data.length && <Text style={s.meta}>{empty}</Text>}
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

  return (
    <Page
      title="Explore"
      subtitle="SharedRide • Passenger"
      reload={refresh}
      refreshing={
        !!(offers.data || groups.data) && (offers.loading || groups.loading)
      }
    >
      <Button title="Find a ride" onPress={search} />
      <Text style={s.meta}>
        Browse full routes below or search with your own pickup and destination.
        Pull down to refresh.
      </Text>
      <Listings
        title="Available driver offers"
        resource={offers}
        empty="No open rides with seats available right now."
        render={(ride) => (
          <RideChoice
            key={ride.id}
            ride={ride}
            driverName={ride.driverName}
            fare={fullRouteFare(ride)}
            plan={fullRoute(ride)}
            compact
            booked={booked}
          />
        )}
      />
      <Listings
        title="Shared passenger requests"
        resource={groups}
        empty="No groups are looking for more passengers right now."
        render={(request) => (
          <RequestChoice
            key={request.id}
            request={request}
            plan={fullRoute(request)}
            booked={booked}
          />
        )}
      />
    </Page>
  );
}
