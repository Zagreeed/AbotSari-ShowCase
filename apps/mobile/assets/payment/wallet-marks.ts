// The providers' own marks for the two supported e-wallets. A shopper on the payment screen has
// to leave the app, open the right wallet and come back, so the mark's job is recognition: it has
// to match the icon they are about to look for on their home screen. The in-house SVG stand-ins
// that used to live here were close enough to read as "a wallet" and not close enough to read as
// "that wallet".
//
// GCash is a trademark of Mynt (G-Xchange, Inc.) and Maya of Maya Philippines, Inc. Neither is
// ours. They are used here nominatively — to name the payment method the shopper selected — and
// never as a badge of endorsement, partnership or verification. Both providers publish brand
// guidelines that restrict recolouring, rotation and distortion, so `WalletMark` renders them
// undistorted, at a fixed square aspect, with no tint applied.
//
// Both files are the providers' app-icon tiles, which carry their own background (GCash blue,
// Maya black) and therefore need no alpha channel. Downscaled to 144x144 — 48pt at 3x, the
// largest size any call site asks for.
export const walletMarks = {
  gcash: require('./gcash.png') as number,
  maya: require('./maya.png') as number,
};
