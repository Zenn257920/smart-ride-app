import { Tabs } from "expo-router";
import CarFront from "lucide-react-native/icons/car-front";
import Compass from "lucide-react-native/icons/compass";
import Tickets from "lucide-react-native/icons/tickets";
import UserRound from "lucide-react-native/icons/user-round";
import Wallet from "lucide-react-native/icons/wallet";
import { useUser } from "../../session";
import { View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { green, muted, mint } from "../../ui";

function tabIcon(Icon: typeof Compass) {
  return function TabIcon({ focused }: { focused: boolean }) {
    return (
      <View
        style={{
          alignItems: "center",
          justifyContent: "center",
          width: 50,
          height: 30,
          borderRadius: 18,
          backgroundColor: focused ? mint : "transparent",
        }}
      >
        <Icon
          size={22}
          color={focused ? green : muted}
          strokeWidth={focused ? 2.4 : 1.9}
        />
      </View>
    );
  };
}

export default function TabLayout() {
  const { bottom } = useSafeAreaInsets();
  const driver = useUser().user_type === "driver";
  const Home = driver ? CarFront : Compass;
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: green,
        tabBarInactiveTintColor: muted,
        tabBarStyle: {
          height: 66 + bottom,
          paddingTop: 5,
          paddingBottom: bottom + 4,
          borderTopColor: "#e6ece9",
          backgroundColor: "white",
          elevation: 0,
        },
        tabBarIconStyle: { height: 32, width: 50 },
        tabBarLabelPosition: "below-icon",
        tabBarHideOnKeyboard: true,
        tabBarLabelStyle: { fontSize: 12, fontWeight: "600" },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: driver ? "Drive" : "Explore",
          tabBarIcon: tabIcon(Home),
        }}
      />
      <Tabs.Screen
        name="trips"
        options={{
          title: "Trips",
          tabBarIcon: tabIcon(Tickets),
        }}
      />
      <Tabs.Screen
        name="wallet"
        options={{
          title: "Wallet",
          tabBarIcon: tabIcon(Wallet),
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: "Account",
          tabBarIcon: tabIcon(UserRound),
        }}
      />
    </Tabs>
  );
}
