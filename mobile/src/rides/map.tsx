import { useState } from "react";
import { Image, StyleSheet, Text, View } from "react-native";
import Svg, { Circle, Polyline } from "react-native-svg";
import type { Journey, Point } from "../models";
import { green, ink } from "../ui";

const height = 205;
const tileSize = 256;

function project({ lat, lng }: Point) {
  const latitude = (Math.max(-85, Math.min(85, lat)) * Math.PI) / 180;
  return {
    x: (lng + 180) / 360,
    y: (1 - Math.asinh(Math.tan(latitude)) / Math.PI) / 2,
  };
}

export function RouteMap({
  trip,
  path,
  driver,
}: {
  trip: Journey;
  path?: [number, number][] | null;
  driver?: Point;
}) {
  const [width, setWidth] = useState(0);
  const start = project({ lat: trip.startLat, lng: trip.startLng });
  const end = project({ lat: trip.endLat, lng: trip.endLng });
  const line = path?.length
    ? path.map(([lat, lng]) => project({ lat, lng }))
    : [start, end];
  const points = [start, end, ...line];
  if (driver) points.push(project(driver));

  // Fit the full route in Web Mercator space with a margin around each pin.
  const xs = points.map((p) => p.x);
  const ys = points.map((p) => p.y);
  const left = Math.min(...xs),
    top = Math.min(...ys);
  const dx = Math.max(...xs) - left,
    dy = Math.max(...ys) - top;
  const scale = Math.min(Math.max(1, width - 56) / dx, (height - 64) / dy);
  const zoom = Math.max(
    1,
    Math.min(16, Math.floor(Math.log2(scale / tileSize))),
  );
  const size = tileSize * 2 ** zoom;
  const x0 = (left + dx / 2) * size - width / 2,
    y0 = (top + dy / 2) * size - height / 2;
  const tiles = [];
  for (let x = Math.floor(x0 / tileSize); x * tileSize < x0 + width; x++) {
    for (let y = Math.floor(y0 / tileSize); y * tileSize < y0 + height; y++) {
      const uri = `https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/${zoom}/${y}/${x}`;
      tiles.push(
        <Image
          key={uri}
          source={{ uri }}
          style={{
            position: "absolute",
            left: x * tileSize - x0,
            top: y * tileSize - y0,
            width: tileSize,
            height: tileSize,
          }}
        />,
      );
    }
  }
  const pins = driver ? [start, end, project(driver)] : [start, end];
  return (
    <View style={{ gap: 4 }}>
      <View
        onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
        style={{
          height,
          overflow: "hidden",
          borderRadius: 16,
          backgroundColor: "#e1ece6",
        }}
      >
        {width > 0 && (
          <>
            {tiles}
            <Svg width={width} height={height} style={StyleSheet.absoluteFill}>
              <Polyline
                points={line
                  .map((p) => `${p.x * size - x0},${p.y * size - y0}`)
                  .join(" ")}
                stroke={green}
                strokeWidth={4}
                strokeLinejoin="round"
                fill="none"
                strokeDasharray={path?.length ? undefined : [6, 5]}
              />
              {pins.map((p, index) => (
                <Circle
                  key={index}
                  cx={p.x * size - x0}
                  cy={p.y * size - y0}
                  r={8}
                  fill={[green, "#db8133", "#2462cc"][index]}
                  stroke="white"
                  strokeWidth={3}
                />
              ))}
            </Svg>
          </>
        )}
      </View>
      <Text style={{ color: ink, fontSize: 10 }}>
        Esri, HERE, Garmin, OpenStreetMap contributors, and the GIS user
        community
      </Text>
    </View>
  );
}
