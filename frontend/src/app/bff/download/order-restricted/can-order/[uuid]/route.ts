import { canOrderHandler } from "../../../canOrderHandler";

// Tilgangssjekk for Ansattporten. Ligger under order-restricted fordi ztoperator
// bare legger på tokenet der.
export const GET = canOrderHandler("ansattporten");
