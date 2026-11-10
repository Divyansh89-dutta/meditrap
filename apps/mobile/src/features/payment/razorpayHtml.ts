export interface CheckoutOptions {
  keyId: string;
  orderId: string;
  /** paise */
  amount: number;
  currency: string;
  name: string;
  description: string;
  prefill: { name?: string; email?: string; contact?: string };
  themeColor: string;
}

/**
 * HTML hosting Razorpay's checkout.js. Server values are injected as JSON (never string-concatenated into
 * script) and `<` is escaped so no value can close the script tag.
 */
export function buildCheckoutHtml(o: CheckoutOptions): string {
  const options = {
    key: o.keyId, order_id: o.orderId, amount: o.amount, currency: o.currency, name: o.name, description: o.description,
    prefill: o.prefill, theme: { color: o.themeColor },
  };
  const json = JSON.stringify(options).replace(/</g, "\\u003c");
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<style>html,body{margin:0;height:100%;background:transparent}</style></head><body>
<script src="https://checkout.razorpay.com/v1/checkout.js"></script>
<script>
(function(){
  function post(m){ window.ReactNativeWebView.postMessage(JSON.stringify(m)); }
  var o = ${json};
  o.handler = function(r){ post({ type: "success", razorpay_payment_id: r.razorpay_payment_id, razorpay_order_id: r.razorpay_order_id, razorpay_signature: r.razorpay_signature }); };
  o.modal = { ondismiss: function(){ post({ type: "dismiss" }); }, confirm_close: true };
  var rz = new Razorpay(o);
  rz.on("payment.failed", function(r){ post({ type: "failed", description: (r.error && r.error.description) || "Payment failed" }); });
  rz.open();
})();
</script></body></html>`;
}

export type CheckoutMessage =
  | { type: "success"; razorpay_payment_id: string; razorpay_order_id: string; razorpay_signature: string }
  | { type: "failed"; description: string }
  | { type: "dismiss" };

/** Parses and validates a WebView message. Anything malformed is ignored. */
export function parseCheckoutMessage(raw: string, expectedOrderId: string): CheckoutMessage | null {
  try {
    const m = JSON.parse(raw) as Record<string, unknown>;
    if (m.type === "dismiss") return { type: "dismiss" };
    if (m.type === "failed") return { type: "failed", description: typeof m.description === "string" ? m.description : "Payment failed" };
    if (m.type === "success" && typeof m.razorpay_payment_id === "string" && typeof m.razorpay_signature === "string" && m.razorpay_order_id === expectedOrderId)
      return { type: "success", razorpay_payment_id: m.razorpay_payment_id, razorpay_order_id: m.razorpay_order_id, razorpay_signature: m.razorpay_signature };
  } catch {
    /* not ours */
  }
  return null;
}

/** Schemes the checkout opens to hand off to UPI/bank apps. Everything else non-https is blocked. */
export const EXTERNAL_APP_SCHEMES = /^(upi|intent|tez|phonepe|paytmmp|gpay|credpay|bhim|whatsapp):/i;
