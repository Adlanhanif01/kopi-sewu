const validCoordinate = (value) =>
  value !== null &&
  value !== undefined &&
  value !== "" &&
  Number.isFinite(Number(value));

const coordinatePair = (latitude, longitude) =>
  validCoordinate(latitude) && validCoordinate(longitude)
    ? [Number(latitude), Number(longitude)]
    : null;

export function getAdminCartPosition(cart, locations) {
  if (cart.unit_type !== "outlet_tetap") {
    return coordinatePair(cart.current_latitude, cart.current_longitude);
  }

  const location = locations.find(
    (item) =>
      item.location_id === cart.home_location_id ||
      item.location_name === cart.home_location_name,
  );
  return location
    ? coordinatePair(location.latitude, location.longitude)
    : null;
}
