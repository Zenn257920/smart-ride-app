import { useCallback, useRef, useState } from "react";
import { Alert } from "react-native";
import { useFocusEffect } from "expo-router";
import { randomUUID } from "expo-crypto";
import { message, post } from "./api";

// Keep the most recent response if a refresh races with a focus change.
export function useResource<T>(load: () => Promise<T>) {
  const sequence = useRef(0);
  const [data, setData] = useState<T>();
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const reload = useCallback(async () => {
    const id = ++sequence.current;
    setLoading(true);
    setError("");
    try {
      const value = await load();
      if (id === sequence.current) setData(value);
    } catch (err) {
      if (id === sequence.current) setError(message(err));
    } finally {
      if (id === sequence.current) setLoading(false);
    }
  }, [load]);
  useFocusEffect(
    useCallback(() => {
      void reload();
      return () => {
        sequence.current++;
      };
    }, [reload]),
  );
  return { data, error, loading, reload };
}

export function useAction() {
  const running = useRef(false);
  const [busy, setBusy] = useState(false);
  async function run(action: () => Promise<void>) {
    if (running.current) return;
    running.current = true;
    setBusy(true);
    try {
      await action();
    } catch (error) {
      Alert.alert("SharedRide", message(error));
    } finally {
      running.current = false;
      setBusy(false);
    }
  }
  return { busy, run };
}

// Keep the same key if a booking or withdrawal times out and the user retries.
export function useIdempotentPost() {
  const keys = useRef(new Map<string, string>());
  return async (path: string, body: object) => {
    const signature = JSON.stringify([path, body]);
    const key = keys.current.get(signature) ?? randomUUID();
    keys.current.set(signature, key);
    await post(path, body, key);
    keys.current.delete(signature);
  };
}
