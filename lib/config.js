// Game rules and network settings, shared by the website and the server.
import deployments from "../deployments.json";

export const CHAINS = {
  31337: { name: "Local practice chain", short: "Local", coin: "POL", rpc: ["http://127.0.0.1:8545"], explorer: "" },
  80002: { name: "Polygon Amoy Testnet", short: "Amoy testnet", coin: "POL", rpc: ["https://polygon-amoy.drpc.org", "https://rpc-amoy.polygon.technology"], explorer: "https://amoy.polygonscan.com" },
  137: { name: "Polygon Mainnet", short: "Polygon", coin: "POL", rpc: ["https://polygon.drpc.org", "https://polygon.publicnode.com", "https://tenderly.rpc.polygon.community"], explorer: "https://polygonscan.com" },
};
export const CHAIN_ID = Number(process.env.NEXT_PUBLIC_CHAIN_ID || 31337);
export const CHAIN = CHAINS[CHAIN_ID];
if (!CHAIN) throw new Error("NEXT_PUBLIC_CHAIN_ID must be 31337, 80002 or 137");
export const DEPLOYMENT = deployments[CHAIN_ID] || {};
export const isDeployed = Boolean(DEPLOYMENT.token && DEPLOYMENT.nft && DEPLOYMENT.exchange && DEPLOYMENT.stockTx);
export const txLink = (hash) => (CHAIN.explorer && hash ? `${CHAIN.explorer}/tx/${hash}` : null);
export const addressLink = (a) => (CHAIN.explorer && a ? `${CHAIN.explorer}/address/${a}` : null);

const targets = (process.env.NEXT_PUBLIC_LIKE_TARGETS || "3,10,25").split(",").map(Number);
if (targets.length !== 3 || targets.some((n, i) => !Number.isInteger(n) || n < 1 || (i && n <= targets[i - 1])))
  throw new Error("NEXT_PUBLIC_LIKE_TARGETS must be three rising whole numbers, such as 3,10,25");

export const TIERS = [
  { name: "Common Sketch", likes: targets[0], fee: 20, artistReward: 30, curators: 3 },
  { name: "Rare Canvas", likes: targets[1], fee: 50, artistReward: 75, curators: 5 },
  { name: "Legendary Masterpiece", likes: targets[2], fee: 100, artistReward: 200, curators: 10 },
];
export const tierFor = (likes) => (likes >= targets[2] ? 2 : likes >= targets[1] ? 1 : likes >= targets[0] ? 0 : -1);

export const RULES = { startCharges: 25, dailyEnergy: 20, welcome: 30, curatorBonus: 5, inkVoteWeight: 3, themeMinInk: 50, canvas: 600 };
export const SHOP = {
  charges: { name: "5 canvas charges", price: 10, text: "Publish five more drawings." },
  neon: { name: "Neon brush", price: 40, text: "A bright core with a soft glow.", brush: true },
  water: { name: "Watercolour brush", price: 60, text: "Loose, see-through washes that build up.", brush: true },
  boost: { name: "Feature for 24 hours", price: 25, text: "Pins the drawing to the top of the gallery.", needsArt: true },
  inkvote: { name: "INK like", price: 5, text: "Counts as three likes.", needsArt: true },
};
export const THEMES = ["Street food at night", "A machine with feelings", "The view from my window", "Animals with jobs", "Under the sea", "A door to somewhere else"];
