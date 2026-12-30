/** price colour for a signed number: red above zero, green below */
export const signTone = (v: number) => (v > 0 ? "text-price-up" : v < 0 ? "text-price-down" : "text-price-flat");
export const signBar = (v: number) => (v >= 0 ? "bg-price-up" : "bg-price-down");
