import { Tabs } from "expo-router";
import CarFront from "lucide-react-native/icons/car-front";
import Compass from "lucide-react-native/icons/compass";
import Tickets from "lucide-react-native/icons/tickets";
import UserRound from "lucide-react-native/icons/user-round";
import Wallet from "lucide-react-native/icons/wallet";
import { useUser } from "../../session";
import { green, muted } from "../../ui";

export default function TabLayout() {
  const driver = useUser().user_type === "driver";
  const Home = driver ? CarFront : Compass;
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: green,
        tabBarInactiveTintColor: muted,
        tabBarLabelStyle: { fontSize: 12, fontWeight: "600" },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: driver ? "Drive" : "Explore",
          tabBarIcon: (props) => <Home {...props} />,
        }}
      />
      <Tabs.Screen
        name="trips"
        options={{
          title: "Trips",
          tabBarIcon: (props) => <Tickets {...props} />,
        }}
      />
      <Tabs.Screen
        name="wallet"
        options={{
          title: "Wallet",
          tabBarIcon: (props) => <Wallet {...props} />,
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: "Account",
          tabBarIcon: (props) => <UserRound {...props} />,
        }}
      />
    </Tabs>
  );
}
