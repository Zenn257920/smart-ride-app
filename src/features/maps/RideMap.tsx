"use client";

import { useEffect, useRef, useState } from "react";
import { LocateFixed, Plus, Minus } from "lucide-react";
import { YangonCover } from "@/shared/layout/TripLayout";
import { useLanguage } from "@/shared/i18n/i18n";
import type { LatLng } from "./directions";
import { YANGON } from "./directions";
import {
  fallbackProvider,
  probeProvider,
  selectTileProvider,
  shouldSwapOnMissingLoad,
  shouldSwapOnStall,
  tileProviders,
  type TileProvider,
} from "./map-tiles";

export interface MapMarker {
  lat: number;
  lng: number;
  label?: string;
  color?: "green" | "mint" | "dark";
}

interface RideMapProps {
  center?: LatLng;
  markers?: MapMarker[];
  routeCoordinates?: Array<[number, number]>;
  onPick?: (lat: number, lng: number) => void;
  height?: number;
  planner?: boolean;
  routeLabel?: string;
  // D4: when false, marker updates redraw the markers but do NOT
  // re-fit the viewport — used by the passenger live view, where the
  // driver marker moves every poll and re-fitting would yank the map
  // under the user's fingers. Defaults to true (search / dashboard).
  autoFit?: boolean;
}

export default function RideMap({
  center = YANGON,
  markers = [],
  routeCoordinates,
  onPick,
  height = 320,
  planner = false,
  routeLabel,
  autoFit = true,
}: RideMapProps) {
  const [tiles, setTiles] = useState<"waiting" | "ready" | "failed">("waiting");
  const [attempt, setAttempt] = useState(0);
  const divRef = useRef<HTMLDivElement>(null);
  const { t } = useLanguage();
  const mapRef = useRef<import("leaflet").Map | null>(null);
  const drawRef = useRef<((fit: boolean) => void) | null>(null);
  const propsRef = useRef({ center, markers, routeCoordinates, onPick, routeLabel });
  propsRef.current = { center, markers, routeCoordinates, onPick, routeLabel };

  useEffect(() => {
    let cancelled = false;
    let map: import("leaflet").Map | null = null;
    let layer: import("leaflet").LayerGroup | null = null;
    let tileLayer: import("leaflet").TileLayer | null = null;
    let Lmod: typeof import("leaflet") | null = null;
    // Tile-provider fallback state: providers in priority order, the
    // index of the one in use, and the current consecutive-error streak
    // (a successful tile load resets it).
    const providers = tileProviders();
    let providerIndex = 0;
    let consecutiveErrors = 0;
    // Stall watchdog state: how many tiles are still outstanding and
    // when the last one made any progress. Hung requests never fire
    // `tileerror`, so the error-based fallback above cannot see a
    // stalled provider — the watchdog below swaps on zero progress.
    let pendingTiles = 0;
    let lastProgressAt = 0;
    let swapping = false;
    // Missing-load watchdog state: when the current tile layer was
    // added and whether its `load` event has ever fired. The pending
    // counter can be blinded (a layer added while its container had
    // zero area requests no tiles, so pending sits at 0 and `load`
    // never fires) — see shouldSwapOnMissingLoad in map-tiles.ts.
    let layerAddedAt = 0;
    let loadFired = false;

    // Adds (or swaps in) a tile layer for one provider. Removing the
    // old layer also drops its attribution — Leaflet's attribution
    // control re-reads attributions from the layers on the map.
    function addTileLayer(provider: TileProvider) {
      if (!Lmod || !map) return;
      const L = Lmod;
      if (tileLayer) {
        map.removeLayer(tileLayer);
        tileLayer = null;
      }
      consecutiveErrors = 0;
      // A fresh grace period starts with each layer.
      pendingTiles = 0;
      lastProgressAt = Date.now();
      layerAddedAt = Date.now();
      loadFired = false;
      const options: import("leaflet").TileLayerOptions = {
        attribution: provider.attribution,
        maxZoom: 19,
      };
      if (provider.id === "carto") options.subdomains = "abcd";
      tileLayer = L.tileLayer(provider.url, options);
      tileLayer.on("tileloadstart", () => {
        pendingTiles += 1;
      });
      tileLayer.on("tileerror", () => {
        pendingTiles = Math.max(0, pendingTiles - 1);
        lastProgressAt = Date.now();
        consecutiveErrors += 1;
        if (!cancelled && providerIndex === providers.length - 1) {
          setTiles(status => status === "waiting" ? "failed" : status);
        }
        const next = fallbackProvider(
          providers,
          providerIndex,
          consecutiveErrors,
        );
        if (next && !cancelled) {
          providerIndex += 1;
          addTileLayer(next);
        }
      });
      tileLayer.on("tileload", () => {
        if (!cancelled) setTiles("ready");
        pendingTiles = Math.max(0, pendingTiles - 1);
        lastProgressAt = Date.now();
        consecutiveErrors = 0;
      });
      tileLayer.on("load", () => {
        // Authoritative: the visible tile set is complete. Also resets
        // any pending count leaked by tiles pruned mid-flight (pan/zoom
        // removes them without a load/error event).
        pendingTiles = 0;
        lastProgressAt = Date.now();
        loadFired = true;
      });
      tileLayer.addTo(map);
    }

    // Stall watchdog: if tiles are outstanding but nothing has loaded
    // or errored for TILE_STALL_SWAP_MS, the provider is hung — probe
    // the next providers in order and swap to the first one whose
    // probe tile loads. A provider whose probe fails (e.g. OSM blocked
    // in Myanmar) is never selected, so a slow-but-working provider is
    // never abandoned for a blocked one; when nothing better answers
    // we stay put and re-arm, so the map recovers on its own when
    // connectivity returns. The second trigger covers a layer whose
    // `load` event never fired at all (pending counter blinded — e.g.
    // added while the container had zero area): a healthy layer fires
    // `load` within seconds, so 20s without it means the visible set
    // never completed. Once `load` has fired, the visible set is
    // complete and no swap is needed.
    async function checkStall() {
      if (cancelled || swapping || !map || !tileLayer) return;
      const stalled =
        shouldSwapOnStall(pendingTiles, Date.now() - lastProgressAt) ||
        shouldSwapOnMissingLoad(Date.now() - layerAddedAt, loadFired);
      if (!stalled) {
        return;
      }
      swapping = true;
      try {
        for (let i = providerIndex + 1; i < providers.length; i++) {
          if (cancelled) return;
          if (await probeProvider(providers[i])) {
            if (cancelled || !map) return;
            providerIndex = i;
            addTileLayer(providers[i]);
            return;
          }
        }
        // Nothing better answered: stay, and re-arm both grace periods
        // so we don't probe in a tight loop.
        lastProgressAt = Date.now();
        layerAddedAt = Date.now();
      } finally {
        swapping = false;
      }
    }
    const stallTimer = setInterval(() => {
      void checkStall();
    }, 5000);

    // ResizeObserver on the map container: the container can grow long
    // after mount (dynamic import + auth gating + font/layout shifts),
    // and the WINDOW never resizes — only the container grows. Leaflet
    // only requests tiles for the size it sees at layer-add, so a
    // later growth fires no Leaflet event and the map stays half-blank
    // with its small tile set already `load`ed (which also blinds the
    // stall watchdog — pendingTiles is 0). A 500ms timer missed the
    // growth when layout settled later than 500ms, so the observer —
    // which fires on every container-size change, whenever it happens
    // — replaces it. invalidateSize is a no-op when the size did not
    // change, so the callback is harmless on correctly-sized mounts.
    // Observed from effect setup so growth during the probe delay is
    // caught too; the callback guards on `map` (null until Leaflet
    // loads) and `cancelled`.
    let resizeObserver: ResizeObserver | null = null;
    if (divRef.current && typeof ResizeObserver !== "undefined") {
      resizeObserver = new ResizeObserver(() => {
        if (!cancelled && map) map.invalidateSize();
        if (planner && !cancelled) draw(true);
      });
      resizeObserver.observe(divRef.current);
    }

    (async () => {
      const L = await import("leaflet");
      if (cancelled || !divRef.current) return;
      Lmod = L;
      map = L.map(divRef.current, { scrollWheelZoom: true, zoomControl: !planner, zoomSnap: planner ? 0.1 : 1 }).setView(
        [propsRef.current.center.lat, propsRef.current.center.lng],
        13,
      );
      layer = L.layerGroup().addTo(map);
      mapRef.current = map;
      drawRef.current = draw;
      if (planner || propsRef.current.onPick) {
        map.on("click", (e: import("leaflet").LeafletMouseEvent) => {
          propsRef.current.onPick?.(e.latlng.lat, e.latlng.lng);
        });
      }
      draw(true);
      // Tiles: tile.openstreetmap.org is unreachable from Myanmar ISPs
      // without a VPN, so probe the providers in order and use the
      // first one that answers. Markers/route above are already drawn —
      // only the tiles wait on the probe.
      const provider = await selectTileProvider();
      if (cancelled || !map) return;
      providerIndex = Math.max(
        0,
        providers.findIndex((p) => p.id === provider.id),
      );
      addTileLayer(provider);
      // The container may have grown while the probe was running —
      // re-read its size now so Leaflet requests the full tile set
      // for the final layout, not the size at creation time. Any
      // later growth is caught by the ResizeObserver above;
      // invalidateSize is a no-op when the size did not change.
      map.invalidateSize();
    })();


    function draw(fit: boolean) {
      if (!Lmod || !map || !layer) return;
      const L = Lmod;
      layer.clearLayers();
      const { markers: points, routeCoordinates: route, center: origin, routeLabel: caption } = propsRef.current;
      const bounds: Array<[number, number]> = [];
      if (route && route.length > 1) {
        const style = { interactive: false, lineJoin: "round" as const };
        L.polyline(route, { ...style, color: "white", weight: 10 }).addTo(layer);
        const line = L.polyline(route, { ...style, color: "#087655", weight: 6 }).addTo(layer);
        if (planner && caption) {
          const text = document.createElement("span");
          text.textContent = caption;
          line.bindTooltip(text, { permanent: true, direction: "left", offset: [-10,0], opacity: 1, className: "sr-time" });
        }
        bounds.push(...route);
      } else if (planner && points.length === 2) {
        L.polyline(points.map(p => [p.lat, p.lng] as [number, number]), {
          color: "#087655", weight: 4, dashArray: "6 9", interactive: false,
        }).addTo(layer);
      }
      for (const point of points) {
        const drop = point.color === "dark";
        const pin = document.createElement("span");
        pin.className = drop ? "sr-end" : point.color === "mint" ? "sr-driver" : "sr-start";
        const icon = L.divIcon({ className: "sr-pin", html: pin, iconSize: [26,26], iconAnchor: [13,13] });
        const marker = L.marker([point.lat, point.lng], { icon }).addTo(layer);
        if (point.label) {
          const label = document.createElement("span");
          label.textContent = point.label;
          marker.bindTooltip(label, {
            direction: drop ? "bottom" : "top", offset: [0, drop ? 9 : -22],
            permanent: planner && point.color !== "mint", opacity: 1, className: "sr-map-label",
          });
        }
        bounds.push([point.lat,point.lng]);
      }
      if (!fit) return;
      const panel = planner ? divRef.current?.closest(".sr-workspace")?.querySelector(".sr-panel") : null;
      const left = panel && window.innerWidth >= 768 ? panel.getBoundingClientRect().right : 0;
      const pad = planner ? Math.min(95,map.getSize().x * .15) : 24;
      const vertical = planner ? Math.min(94, map.getSize().y * .26) : 24;
      if (bounds.length) {
        map.fitBounds(bounds, {
          paddingTopLeft: [left + pad,vertical],
          paddingBottomRight: [pad,vertical],
          maxZoom: bounds.length === 1 ? 14 : 17,
          animate: false,
        });
      } else {
        map.setView([origin.lat, origin.lng], 13);
      }
    }

    return () => {
      cancelled = true;
      clearInterval(stallTimer);
      if (resizeObserver) resizeObserver.disconnect();
      map?.remove();
      mapRef.current = null;
      drawRef.current = null;
    };
  }, [planner, attempt]);

  useEffect(() => {
    drawRef.current?.(autoFit);
  }, [markers, routeCoordinates, routeLabel, autoFit]);

  return (
    <div className={planner ? "sr-map" : "min-w-0 overflow-hidden rounded-[20px] ring-1 ring-forest/10 dark:ring-mint/10"}>
      <div ref={divRef} style={{ height: planner ? "100%" : height }} className="w-full" aria-label="Map" />
      {planner && tiles !== "ready" && (
        <div className="sr-tile-loader">
          <YangonCover />
          <div role="status">
            {tiles === "failed" ? (
              <button type="button" onClick={() => { setTiles("waiting"); setAttempt(n => n + 1); }}>
                {t("plan.map")} · {t("common.retry")}
              </button>
            ) : t("common.loading")}
          </div>
        </div>
      )}
      {planner ? (
        <div className="sr-tools">
          <div>
            <button type="button" onClick={() => mapRef.current?.zoomIn()} aria-label="Zoom in"><Plus /></button>
            <button type="button" onClick={() => mapRef.current?.zoomOut()} aria-label="Zoom out"><Minus /></button>
          </div>
          <button type="button" onClick={() => drawRef.current?.(true)} aria-label={t("plan.recenter")}><LocateFixed /></button>
        </div>
      ) : onPick ? (
        <p className="bg-mint-soft px-4 py-2 text-xs text-forest dark:bg-[#1E1E1E] dark:text-mint">{t("find.pickOnMap")}</p>
      ) : null}
    </div>
  );
}
