import { canOrderHandler } from "../../canOrderHandler";

// Tilgangssjekk for GeoID. Ansattporten har egen rute under order-restricted,
// der ztoperator legger på tokenet.
export const GET = canOrderHandler("geoid");
