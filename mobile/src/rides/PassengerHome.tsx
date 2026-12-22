import { useState } from "react";
import { Text, View } from "react-native";
import { router } from "expo-router";
import { calculatePriceFromCoords } from "../../../src/features/matching/pricing";
import { get } from "../api";
import { useAction } from "../hooks";
import UsersRound from "lucide-react-native/icons/users-round";
import { Departure } from "../components";
import { query, type Match, type RideRequest } from "../models";
import { Button, Card, Page, Route, s, green } from "../ui";
import { fullRoute, type TripPlan } from "./browse";
import { MapSheet } from "./MapSheet";
import { BrowseRides } from "./BrowseRides";
import { RequestButton, RequestChoice, RideChoice } from "./PassengerCards";
import { Planner, type Plan } from "./Planner";

type Results = { matches: Match[]; requestMatches: RideRequest[] };
type Screen = "browse" | "search" | (Results & { plan: TripPlan });

export function PassengerHome() {
  const [draft, setDraft] = useState<Plan>();
  const [focus, setFocus] = useState<string>();
  const [screen, setScreen] = useState<Screen>("browse");
  const { busy, run } = useAction();

  async function search(input: Plan) {
    const plan = fullRoute(input);
    const response = await get<Results>("rides/search?" + query({ ...plan }));
    setDraft(input);
    setFocus(undefined);
    setScreen({ ...response, plan });
  }

  function booked() {
    setScreen("browse");
    router.navigate("/trips");
  }

  if (screen === "browse") {
    return (
      <BrowseRides
        search={() => {
          setDraft(undefined);
          setScreen("search");
        }}
        booked={booked}
      />
    );
  }
  if (screen === "search") {
    return (
      <Page
        key="search"
        title="Where to?"
        onBack={busy ? undefined : () => setScreen("browse")}
      >
        <Planner
          initial={draft}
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
  const selection =
    matches.find((m) => m.ride?.id === focus)?.ride ??
    requestMatches.find((r) => r.id === focus);
  return (
    <MapSheet
      key="results"
      title="Your options"
      mode="results"
      trip={selection ?? draft ?? plan}
      action={() => setScreen("search")}
    >
      <Card>
        <Route trip={plan} />
        <Departure time={plan.departureTime} />
      </Card>
      {matches.some((m) => m.ride) && (
        <Text style={s.heading}>Driver offers</Text>
      )}
      {matches.map(
        ({ ride, driverName, discountedPrice }) =>
          ride && (
            <RideChoice
              key={ride.id}
              ride={ride}
              preview={() => setFocus(ride.id)}
              selected={focus === ride.id}
              driverName={driverName}
              fare={{ min: discountedPrice, max: discountedPrice }}
              plan={plan}
              booked={booked}
            />
          ),
      )}
      {!!requestMatches.length && <Text style={s.heading}>Open groups</Text>}
      {requestMatches.map((request) => (
        <RequestChoice
          key={request.id}
          request={request}
          preview={() => setFocus(request.id)}
          selected={focus === request.id}
          plan={plan}
          booked={booked}
        />
      ))}
      <Card>
        <View style={s.row}>
          <UsersRound color={green} size={23} />
          <Text style={s.heading}>Start a group</Text>
        </View>
        <Text style={s.meta}>
          {matches.some((m) => m.ride) || requestMatches.length
            ? "Others can join and share the fare."
            : "No matches yet. Request a ride for this route."}
        </Text>
        {quote && (
          <RequestButton
            price={quote.passengerCost}
            plan={plan}
            booked={booked}
          />
        )}
      </Card>
      <Button
        title="Back to Explore"
        tone="light"
        onPress={() => setScreen("browse")}
      />
    </MapSheet>
  );
}
