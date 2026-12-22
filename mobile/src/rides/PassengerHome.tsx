import { useState } from "react";
import { Text } from "react-native";
import { router } from "expo-router";
import { calculatePriceFromCoords } from "../../../src/features/matching/pricing";
import { get } from "../api";
import { useAction } from "../hooks";
import { query, when, type Match, type RideRequest } from "../models";
import { Button, Card, Page, Route, s } from "../ui";
import { fullRoute, type TripPlan } from "./browse";
import { BrowseRides } from "./BrowseRides";
import { RequestButton, RequestChoice, RideChoice } from "./PassengerCards";
import { Planner, type Plan } from "./Planner";

type Results = { matches: Match[]; requestMatches: RideRequest[] };
type Screen = "browse" | "search" | (Results & { plan: TripPlan });

export function PassengerHome() {
  const [screen, setScreen] = useState<Screen>("browse");
  const { busy, run } = useAction();

  async function search(input: Plan) {
    const plan = fullRoute(input);
    const response = await get<Results>("rides/search?" + query({ ...plan }));
    setScreen({ ...response, plan });
  }

  function booked() {
    setScreen("browse");
    router.navigate("/trips");
  }

  if (screen === "browse") {
    return <BrowseRides search={() => setScreen("search")} booked={booked} />;
  }
  if (screen === "search") {
    return (
      <Page key="search" title="Where to?" subtitle="SharedRide • Passenger">
        <Button
          title="Back to Explore"
          tone="light"
          disabled={busy}
          onPress={() => setScreen("browse")}
        />
        <Planner
          label="Find rides"
          submit={(plan) => run(() => search(plan))}
          busy={busy}
        />
      </Page>
    );
  }

  const { plan, matches, requestMatches } = screen;
  const quote = calculatePriceFromCoords(
    plan.startLat,
    plan.startLng,
    plan.endLat,
    plan.endLng,
  );
  return (
    <Page key="results" title="Your options">
      <Card>
        <Route trip={plan} />
        <Text style={s.meta}>{when(plan.departureTime)}</Text>
        <Button
          title="New search"
          tone="light"
          onPress={() => setScreen("search")}
        />
        <Button
          title="Back to Explore"
          tone="light"
          onPress={() => setScreen("browse")}
        />
      </Card>
      {!matches.length && (
        <Text style={s.meta}>
          No drivers match this trip yet. Join a group or request a ride.
        </Text>
      )}
      {matches.map(
        ({ ride, driverName, discountedPrice }) =>
          ride && (
            <RideChoice
              key={ride.id}
              ride={ride}
              driverName={driverName}
              fare={{ min: discountedPrice, max: discountedPrice }}
              plan={plan}
              booked={booked}
            />
          ),
      )}
      {requestMatches.map((request) => (
        <RequestChoice
          key={request.id}
          request={request}
          plan={plan}
          booked={booked}
        />
      ))}
      <Card>
        <Text style={s.heading}>Start a group</Text>
        <Text style={s.meta}>
          Prepay from your wallet. Other passengers can join and split the ride.
        </Text>
        {quote && (
          <RequestButton
            price={quote.passengerCost}
            plan={plan}
            booked={booked}
          />
        )}
      </Card>
    </Page>
  );
}
