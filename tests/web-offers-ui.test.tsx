// @vitest-environment jsdom
import * as React from "react";
import { createRoot } from "react-dom/client";
import { afterEach, expect, it, vi } from "vitest";
import DriverOffers from "../src/features/rides/DriverOffers";
import { LanguageProvider } from "../src/shared/i18n/i18n";

afterEach(() => {
  vi.unstubAllGlobals();
});

it("shows driver offers without searching and passes the selected offer to booking", async () => {
  vi.stubGlobal("React", React);
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("localStorage", { getItem: () => null, setItem: vi.fn() });
  const ride = {
    id: "open-ride", driverName: "May", carModel: "Sedan",
    startLabel: "Hledan", endLabel: "Sule", seatsAvailable: 2,
    departureTime: "2028-03-08T08:00:00Z", totalPrice: 6300,
  };
  const fetchOffers = vi.fn().mockResolvedValueOnce({
    ok: true, json: async () => ({ rides: [ride] }),
  }).mockResolvedValueOnce({
    ok: true, json: async () => ({ rides: [] }),
  });
  vi.stubGlobal("fetch", fetchOffers);
  const node = document.createElement("div");
  const root = createRoot(node);
  const onBook = vi.fn();
  try {
    await React.act(async () => {
      root.render(
        <LanguageProvider>
          <DriverOffers onBook={onBook} />
        </LanguageProvider>,
      );
    });
    expect(fetchOffers.mock.calls[0][0]).toBe("/api/rides/available");
    expect(node.textContent).toContain("Available driver offers");
    expect(node.textContent).toContain("Hledan → Sule");
    expect(node.textContent).toContain("6,300");
    expect(node.textContent).toContain("2 seats left");
    const button = (label: string) =>
      Array.from(node.querySelectorAll("button")).find((b) => b.textContent === label)!;
    await React.act(async () => button("Book now").click());
    expect(onBook).toHaveBeenCalledWith(ride);
    await React.act(async () => button("Refresh").click());
    expect(node.textContent).toContain("No upcoming driver offers");
    expect(node.textContent).not.toContain("Hledan");
  } finally {
    await React.act(async () => root.unmount());
  }
});
