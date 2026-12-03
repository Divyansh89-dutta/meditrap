/** Set once shutdown starts, so in-flight responses tell keep-alive clients to reconnect elsewhere. */
let draining = false;
export const isDraining = () => draining;
export const startDraining = () => { draining = true; };
