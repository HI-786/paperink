// Reads the contracts and signs approvals. The signer key holds no funds.
import { Contract, JsonRpcProvider, Network, Wallet, formatEther, parseEther } from "ethers";
import { CHAIN, CHAIN_ID, DEPLOYMENT, isDeployed } from "../config";
import { UserError } from "./auth";
import Ink from "../abi/InkToken.json";
import Nft from "../abi/PaperInkNFT.json";
import Exchange from "../abi/InkExchange.json";

const net = Network.from(CHAIN_ID);
const urls = [process.env.RPC_URL, ...CHAIN.rpc].filter(Boolean);
const providers = urls.map((u) => new JsonRpcProvider(u, net, { staticNetwork: net, batchMaxCount: 1 }));
const limit = (p) => { let t; return Promise.race([p, new Promise((_, no) => { t = setTimeout(() => no(new Error("RPC timed out")), 6000); })]).finally(() => clearTimeout(t)); };

/** Runs fn(contracts) against each endpoint in turn until one answers. */
export async function read(fn) {
  if (!isDeployed) throw new UserError("The contracts are not deployed on this network yet.", 503);
  let last;
  for (const p of providers) {
    try {
      return await limit(fn({ p, ink: new Contract(DEPLOYMENT.token.address, Ink.abi, p), nft: new Contract(DEPLOYMENT.nft.address, Nft.abi, p), ex: new Contract(DEPLOYMENT.exchange.address, Exchange.abi, p) }));
    } catch (e) { last = e; }
  }
  console.error("Blockchain read failed:", last?.message);
  throw new UserError(`Could not reach ${CHAIN.name}. Try again in a moment.`, 503);
}

export function signer() {
  if (!process.env.SERVER_SIGNER_KEY) throw new Error("SERVER_SIGNER_KEY is missing. Run: npm run setup");
  return new Wallet(process.env.SERVER_SIGNER_KEY);
}
const f = (s) => s.split(",").map((x) => { const [type, name] = x.split(" "); return { type, name }; });
export const signReward = (player, amount, claimId) => signer().signTypedData(
  { name: "PaperInk", version: "1", chainId: CHAIN_ID, verifyingContract: DEPLOYMENT.token.address },
  { Reward: f("address player,uint256 amount,bytes32 claimId") }, { player, amount: parseEther(String(amount)), claimId });
export const signMint = (v) => signer().signTypedData(
  { name: "PaperInkNFT", version: "1", chainId: CHAIN_ID, verifyingContract: DEPLOYMENT.nft.address },
  { Mint: f("address artist,bytes32 artHash,uint8 tier,string uri,uint256 deadline") }, v);

export const balances = (wallet) => read(async ({ p, ink, nft }) => {
  const [pol, i, n] = await Promise.all([p.getBalance(wallet), ink.balanceOf(wallet), nft.balanceOf(wallet)]);
  return { pol: formatEther(pol), ink: formatEther(i), nfts: Number(n) };
});
export const exchangeState = (wallet) => read(async ({ p, ink, ex }) => {
  const [rate, fee, pol, stock, left, paused] = await Promise.all([ex.inkPerPol(), ex.sellFeeBps(), p.getBalance(ex.target), ink.balanceOf(ex.target), wallet ? ex.sellAllowance(wallet) : ex.walletDailySellCap(), ex.paused()]);
  return { rate: Number(rate), feeBps: Number(fee), reservePol: formatEther(pol), stockInk: formatEther(stock), sellLeft: formatEther(left), paused };
});
