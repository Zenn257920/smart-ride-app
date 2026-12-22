import { useLayoutEffect, useState } from "react";
import { PanResponder } from "react-native";

type Handlers = Required<
  Pick<
    Parameters<typeof PanResponder.create>[0],
    | "onMoveShouldSetPanResponder"
    | "onPanResponderGrant"
    | "onPanResponderMove"
    | "onPanResponderRelease"
    | "onPanResponderTerminate"
  >
>;

function createGesture(initial: Handlers) {
  let current = initial;
  const responder = PanResponder.create({
    onMoveShouldSetPanResponder: (e, g) =>
      current.onMoveShouldSetPanResponder(e, g),
    onPanResponderGrant: (e, g) => current.onPanResponderGrant(e, g),
    onPanResponderMove: (e, g) => current.onPanResponderMove(e, g),
    onPanResponderRelease: (e, g) => current.onPanResponderRelease(e, g),
    onPanResponderTerminate: (e, g) => current.onPanResponderTerminate(e, g),
  });
  return {
    responder,
    update(handlers: Handlers) {
      current = handlers;
    },
  };
}

// Keep gestures active across renders while using the latest committed
// camera and sheet bounds for each event.
export function usePanGesture(handlers: Handlers) {
  const [{ responder, update }] = useState(() => createGesture(handlers));
  useLayoutEffect(() => update(handlers), [handlers, update]);
  return responder;
}
