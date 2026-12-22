import assert from "node:assert/strict";
import { test } from "node:test";
import { journey, money, query } from "../src/models.ts";

process.env.EXPO_PUBLIC_API_URL = "https://test.invalid/";
const { ApiError, get, listenForExpiry, post } = await import("../src/api.ts");

test("ride searches preserve coordinates, Myanmar place names and departure time", () => {
  const trip = journey(
    { label: "လှည်းတန်း & Junction", lat: 16.825, lng: 96.13 },
    { label: "Sule + Downtown", lat: 16.77, lng: 96.15 },
  );
  const departureTime = "2027-01-01T11:00:00+06:30";
  const params = new URLSearchParams(query({ ...trip, departureTime }));
  assert.equal(params.get("startLabel"), "လှည်းတန်း & Junction");
  assert.equal(params.get("endLabel"), "Sule + Downtown");
  assert.equal(params.get("departureTime"), departureTime);
  assert.equal(params.get("startLat"), "16.825");
  assert.equal(params.get("endLng"), "96.15");
  assert.equal(money(-11000), "-11,000 MMK");
});

test("withdrawals include the native session and an idempotency key", async (t) => {
  const fetchMock = t.mock.method(globalThis, "fetch", async () =>
    Response.json({ ok: true }),
  );
  assert.deepEqual(
    await post("wallet/withdraw", { amount: 2500 }, "unique-key"),
    { ok: true },
  );
  const [url, request] = fetchMock.mock.calls[0].arguments;
  assert.equal(url, "https://test.invalid/api/wallet/withdraw");
  assert.equal(request.credentials, "include");
  assert.equal(request.method, "POST");
  assert.equal(request.headers["Idempotency-Key"], "unique-key");
  assert.deepEqual(JSON.parse(request.body), { amount: 2500 });
});

test("a protected 401 ends the session, while a failed login keeps the form open", async (t) => {
  t.mock.method(globalThis, "fetch", async () =>
    Response.json({ error: "Denied" }, { status: 401 }),
  );
  const expired = t.mock.fn();
  listenForExpiry(expired);
  t.after(() => listenForExpiry());
  await assert.rejects(post("auth/phone-login", {}), ApiError);
  assert.equal(expired.mock.callCount(), 0);
  await assert.rejects(get("bookings"), { status: 401, message: "Denied" });
  assert.equal(expired.mock.callCount(), 1);
});

test("unexpected HTML is never treated as a successful payment", async (t) => {
  t.mock.method(
    globalThis,
    "fetch",
    async () => new Response("<html>Maintenance</html>"),
  );
  await assert.rejects(post("wallet/topup", {}), /unexpected response/);
});
