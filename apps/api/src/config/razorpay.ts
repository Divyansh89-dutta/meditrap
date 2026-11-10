import Razorpay from "razorpay";
import { need } from "./env.js";

let instance: Razorpay | undefined;
export function getRazorpay(): Razorpay {
  instance ??= new Razorpay({ key_id: need("RAZORPAY_KEY_ID"), key_secret: need("RAZORPAY_KEY_SECRET") });
  return instance;
}

/** Test seam: inject a fake client so tests never hit the network. */
export const __setRazorpayForTests = (client: unknown) => {
  instance = client as Razorpay;
};
