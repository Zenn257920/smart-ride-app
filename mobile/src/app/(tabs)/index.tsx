import { useUser } from "../../session";
import { DriverHome } from "../../rides/DriverHome";
import { PassengerHome } from "../../rides/PassengerHome";

export default function Home() {
  return useUser().user_type === "driver" ? <DriverHome /> : <PassengerHome />;
}
