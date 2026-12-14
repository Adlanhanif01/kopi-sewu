import { test } from "node:test";
import assert from "node:assert/strict";
import { getAdminCartPosition } from "../src/lib/adminMap.js";

test("outlet always uses its fixed home location instead of staff GPS", () => {
  const cart = {
    unit_type: "outlet_tetap",
    home_location_id: "LOC-01",
    current_latitude: "1.3",
    current_longitude: "104.3",
  };
  const locations = [
    { location_id: "LOC-01", latitude: 1.1, longitude: 104.1 },
  ];

  assert.deepEqual(getAdminCartPosition(cart, locations), [1.1, 104.1]);
});

test("mobile cart uses staff GPS when available", () => {
  assert.deepEqual(
    getAdminCartPosition(
      {
        unit_type: "gerobak_keliling",
        current_latitude: "1.3",
        current_longitude: "104.3",
        current_location_latitude: 1.2,
        current_location_longitude: 104.2,
      },
      [],
    ),
    [1.3, 104.3],
  );
});

test("mobile cart without GPS does not show its default or selected location", () => {
  const locations = [
    {
      location_id: "LOC-01",
      location_name: "Home",
      latitude: "1.4",
      longitude: "104.4",
    },
  ];

  assert.equal(
    getAdminCartPosition(
      {
        unit_type: "gerobak_keliling",
        home_location_id: "LOC-01",
        current_location_latitude: "1.5",
        current_location_longitude: "104.5",
      },
      locations,
    ),
    null,
  );
});

test("outlet with no matching location and mobile cart with invalid GPS are hidden", () => {
  assert.equal(
    getAdminCartPosition(
      { unit_type: "outlet_tetap", home_location_id: "missing" },
      [],
    ),
    null,
  );
  assert.equal(
    getAdminCartPosition(
      {
        unit_type: "gerobak_keliling",
        current_latitude: "NaN",
        current_longitude: "104.4",
      },
      [],
    ),
    null,
  );
});
