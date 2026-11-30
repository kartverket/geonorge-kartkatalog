// Egen sti for Ansattporten/mock slik at ztoperator kan kreve innlogging og legge på tokenet,
// uten at det stenger ute anonyme og GeoID-brukere på /bff/download/order.
export { POST } from "../order/route";
