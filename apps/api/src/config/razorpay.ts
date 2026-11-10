import Razorpay from "razorpay";
import { need } from "./env.js";

let instance: Razorpay | undefined;
export function getRazorpay(): Razorpay {
  instance ??= new Razorpay({ key_id: need("RAZORPAY_KEY_ID"), key_secret: need("RAZORPAY_KEY_SECRET") });
  return instance;
}
