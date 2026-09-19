import assert from "node:assert/strict";
import { ListingRequest } from "./marketplace_image_service.js";

const accepted = ListingRequest.safeParse({ orderId: "o-1", courseTitle: "Algebra", buyerName: "Lee", style: "quiet-study" });
assert.equal(accepted.success, true);
const rejected = ListingRequest.safeParse({ orderId: "o-1", courseTitle: "Algebra", buyerName: "Lee", style: "neon" });
assert.equal(rejected.success, false);
console.log("request boundary: valid course order accepted; unknown visual style rejected");
