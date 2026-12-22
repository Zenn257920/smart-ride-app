import { useMemo, useRef, useState } from "react";
import {
  Animated,
  Image,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import Svg, { Circle, Polyline } from "react-native-svg";
import LocateFixed from "lucide-react-native/icons/locate-fixed";
import Plus from "lucide-react-native/icons/plus";
import Minus from "lucide-react-native/icons/minus";
import { placeLabel } from "../presentation";
import type { Journey, Point } from "../models";
import { usePanGesture } from "./usePanGesture";
import { green, ink } from "../ui";
import { fitRoute, project, TILE, type Pixel } from "./mapGeometry";

type MapProps = {
  trip?: Journey;
  path?: [number, number][] | null;
  driver?: Point;
  insetTop?: number;
  insetBottom?: number;
  interactive?: boolean;
};
const attribution =
  "Esri, HERE, Garmin, OpenStreetMap contributors, and the GIS user community";

function Tile({
  x,
  y,
  zoom,
  left,
  top,
}: {
  x: number;
  y: number;
  zoom: number;
  left: number;
  top: number;
}) {
  const [failed, setFailed] = useState(false);
  const uri = failed
    ? `https://tile.openstreetmap.org/${zoom}/${x}/${y}.png`
    : `https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/${zoom}/${y}/${x}`;
  return (
    <Image
      source={{
        uri,
        headers: { "User-Agent": "SharedRide/1.0 (com.innovix.sharedride)" },
      }}
      onError={() => setFailed(true)}
      fadeDuration={100}
      style={{
        position: "absolute",
        top,
        left,
        width: TILE + 0.5,
        height: TILE + 0.5,
      }}
    />
  );
}

function Pin({
  point,
  finish,
  label,
  rightEdge,
}: {
  point: Pixel;
  finish: boolean;
  label?: string;
  rightEdge: number;
}) {
  const color = finish ? "#172b27" : green;
  return (
    <View style={[styles.pin, { left: point.x - 16, top: point.y - 39 }]}>
      {label && (
        <View
          style={[
            styles.callout,
            point.x > rightEdge / 2 ? { right: 36 } : { left: 36 },
            { maxWidth: Math.min(158, rightEdge / 2 - 34) },
          ]}
        >
          <Text
            numberOfLines={1}
            style={{ fontSize: 12, fontWeight: "700", color: ink }}
          >
            {placeLabel(label)}
          </Text>
        </View>
      )}
      <View style={[styles.stem, { backgroundColor: color }]} />
      <View style={[styles.marker, { backgroundColor: color }]}>
        <View
          style={{
            width: 11,
            height: 11,
            borderRadius: finish ? 2 : 7,
            backgroundColor: "white",
          }}
        />
      </View>
    </View>
  );
}

export function StreetMap({
  trip,
  path,
  driver,
  insetTop = 0,
  insetBottom = 0,
  interactive = false,
}: MapProps) {
  const [layout, setLayout] = useState({ width: 0, height: 0 });
  const { width, height } = layout;
  const [camera, setCamera] = useState<{ center: Pixel; zoom: number }>();
  const [offset] = useState(() => new Animated.ValueXY());
  const pinch = useRef(0);
  const line = useMemo(
    () => path?.map(([lat, lng]) => project({ lat, lng })) ?? [],
    [path],
  );
  const pins = trip
    ? [
        project({ lat: trip.startLat, lng: trip.startLng }),
        project({ lat: trip.endLat, lng: trip.endLng }),
      ]
    : [];
  const live = driver ? project(driver) : null;
  const visible = Math.max(1, height - insetBottom - insetTop);
  const controls = interactive && visible >= 143;
  const right = controls ? 55 : 0;
  const { center, zoom } =
    camera ??
    fitRoute(
      [...pins, ...line, ...(live ? [live] : [])],
      width - right - 72,
      visible - 92,
    );
  const size = TILE * 2 ** zoom;
  const x0 = center.x * size - (width - right) / 2,
    y0 = center.y * size - (insetTop + visible / 2 + 8);
  const screen = (p: Pixel) => ({ x: p.x * size - x0, y: p.y * size - y0 });
  const points = (line.length > 1 ? line : pins)
    .map(screen)
    .map((p) => `${p.x},${p.y}`)
    .join(" ");
  const markers = pins.map(screen);
  // Keep callouts off closely spaced pins and map controls.
  const showLabels =
    interactive &&
    markers.length === 2 &&
    width - right >= 242 &&
    Math.abs(markers[0].y - markers[1].y) > 56;
  const tiles = [];
  if (width > 0 && height > 0) {
    // Keep the map underneath the moving sheet filled while dragging.
    for (
      let x = Math.floor((x0 - 48) / TILE);
      x * TILE < x0 + width + 48;
      x++
    ) {
      for (
        let y = Math.floor((y0 - 48) / TILE);
        y * TILE < y0 + height + 48;
        y++
      ) {
        if (x < 0 || y < 0 || x >= 2 ** zoom || y >= 2 ** zoom) continue;
        tiles.push(
          <Tile
            key={`${zoom}-${x}-${y}`}
            x={x}
            y={y}
            zoom={zoom}
            left={x * TILE - x0}
            top={y * TILE - y0}
          />,
        );
      }
    }
  }

  function adjust(step: number) {
    setCamera({ center, zoom: Math.max(2, Math.min(18, zoom + step)) });
  }
  function resetDrag() {
    offset.setValue({ x: 0, y: 0 });
    pinch.current = 0;
  }
  const pan = usePanGesture({
    onMoveShouldSetPanResponder: (_, g) =>
      interactive && (g.numberActiveTouches > 1 || Math.hypot(g.dx, g.dy) > 5),
    onPanResponderGrant: resetDrag,
    onPanResponderMove: (event, g) => {
      const [a, b] = event.nativeEvent.touches;
      if (a && b) {
        const d = Math.hypot(a.pageX - b.pageX, a.pageY - b.pageY);
        if (
          pinch.current &&
          (d > pinch.current * 1.45 || d < pinch.current * 0.69)
        ) {
          adjust(d > pinch.current ? 1 : -1);
          pinch.current = d;
        }
        if (!pinch.current) pinch.current = d;
      } else if (!pinch.current) offset.setValue({ x: g.dx, y: g.dy });
    },
    onPanResponderRelease: (_, g) => {
      if (!pinch.current) {
        const clamp = (v: number) => Math.max(0, Math.min(1, v));
        setCamera({
          zoom,
          center: {
            x: clamp(center.x - g.dx / size),
            y: clamp(center.y - g.dy / size),
          },
        });
      }
      resetDrag();
    },
    onPanResponderTerminate: resetDrag,
  });
  return (
    <View
      style={styles.map}
      onLayout={({ nativeEvent }) => setLayout(nativeEvent.layout)}
    >
      <Animated.View
        style={[
          StyleSheet.absoluteFill,
          { transform: offset.getTranslateTransform() },
        ]}
        {...(interactive ? pan.panHandlers : {})}
      >
        {tiles}
        <View
          pointerEvents="none"
          style={[
            StyleSheet.absoluteFill,
            { backgroundColor: "rgba(245,249,244,0.18)" },
          ]}
        />
        <Svg
          pointerEvents="none"
          width={width}
          height={height}
          style={StyleSheet.absoluteFill}
        >
          {!!points && (
            <>
              <Polyline
                points={points}
                stroke="white"
                strokeWidth={9}
                strokeLinejoin="round"
                fill="none"
              />
              <Polyline
                points={points}
                stroke={green}
                strokeWidth={5}
                strokeLinejoin="round"
                strokeLinecap="round"
                fill="none"
                strokeDasharray={line.length > 1 ? undefined : [5, 9]}
              />
            </>
          )}
          {live && (
            <Circle
              cx={screen(live).x}
              cy={screen(live).y}
              r={9}
              fill="#206bd9"
              stroke="white"
              strokeWidth={3}
            />
          )}
        </Svg>
        {markers.map((pin, i) => (
          <Pin
            key={i}
            point={pin}
            finish={i === 1}
            rightEdge={width - right}
            label={
              showLabels ? (i ? trip?.endLabel : trip?.startLabel) : undefined
            }
          />
        ))}
      </Animated.View>
      {controls && (
        <View
          style={[styles.controls, { top: insetTop + (visible - 132) / 2 }]}
        >
          {(
            [
              ["Zoom in", Plus, () => adjust(1)],
              ["Zoom out", Minus, () => adjust(-1)],
              ["Fit route", LocateFixed, () => setCamera(undefined)],
            ] as const
          ).map(([label, Icon, action]) => (
            <Pressable
              key={label}
              accessibilityLabel={label}
              accessibilityRole="button"
              onPress={action}
              style={({ pressed }) => [
                styles.control,
                { opacity: pressed ? 0.5 : 1 },
              ]}
            >
              <Icon size={20} color={ink} />
            </Pressable>
          ))}
        </View>
      )}
      <Text
        pointerEvents="none"
        style={[styles.credit, { bottom: insetBottom + 3 }]}
      >
        {attribution}
      </Text>
    </View>
  );
}

export function RouteMap(props: MapProps) {
  return (
    <View style={{ height: 205, borderRadius: 18, overflow: "hidden" }}>
      <StreetMap {...props} />
    </View>
  );
}

const styles = StyleSheet.create({
  map: { flex: 1, backgroundColor: "#dce9df", overflow: "hidden" },
  credit: {
    position: "absolute",
    left: 5,
    maxWidth: "95%",
    fontSize: 9,
    color: ink,
    backgroundColor: "#ffffffed",
    padding: 2,
    borderRadius: 4,
  },
  controls: {
    position: "absolute",
    right: 14,
    borderRadius: 22,
    backgroundColor: "white",
    boxShadow: "0 3px 14px #122d2729",
  },
  control: {
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
  },
  callout: {
    position: "absolute",
    top: 1,
    backgroundColor: "white",
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 12,
    boxShadow: "0 2px 8px #1c382928",
  },
  pin: { position: "absolute", width: 32, height: 39, alignItems: "center" },
  stem: {
    position: "absolute",
    height: 17,
    width: 4,
    bottom: 0,
    borderRadius: 3,
  },
  marker: {
    width: 32,
    height: 32,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 3,
    borderColor: "white",
    borderRadius: 16,
    boxShadow: "0 3px 7px #10282042",
  },
});
