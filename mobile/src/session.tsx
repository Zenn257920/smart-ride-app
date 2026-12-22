import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type PropsWithChildren,
} from "react";
import { ApiError, get, listenForExpiry, message, post } from "./api";
import type { User } from "./models";
import { CityRide } from "./artwork";
import { Feedback, Page } from "./ui";

type Session = {
  user: User | null;
  afterLogin: () => Promise<void>;
  logout: () => Promise<void>;
};
const Context = createContext<Session | null>(null);

export function useSession() {
  const session = useContext(Context);
  if (!session) throw new Error("SessionProvider is missing.");
  return session;
}

export function useUser() {
  const { user } = useSession();
  if (!user) throw new Error("Sign in to continue.");
  return user;
}

async function currentUser() {
  try {
    const data = await get<{ user: User } | null>("auth/get-session");
    return data?.user ?? null;
  } catch (err) {
    if (err instanceof ApiError && err.status === 401) return null;
    throw err;
  }
}

export function SessionProvider({ children }: PropsWithChildren) {
  const [user, setUser] = useState<User | null>();
  const [error, setError] = useState("");
  const restore = useCallback(() => {
    return currentUser().then(setUser, (err: unknown) =>
      setError(message(err)),
    );
  }, []);
  useEffect(() => {
    listenForExpiry(() => setUser(null));
    void restore();
    return () => listenForExpiry();
  }, [restore]);

  async function afterLogin() {
    const account = await currentUser();
    if (!account)
      throw new Error(
        "Your session could not be restored. Please sign in again.",
      );
    setUser(account);
  }

  async function logout() {
    await post("auth/sign-out");
    setUser(null);
  }

  if (user === undefined)
    return (
      <Page>
        <CityRide />
        <Feedback
          error={error}
          loading
          reload={() => {
            setError("");
            void restore();
          }}
        />
      </Page>
    );
  return (
    <Context.Provider
      key={user?.id ?? "guest"}
      value={{ user, afterLogin, logout }}
    >
      {children}
    </Context.Provider>
  );
}
