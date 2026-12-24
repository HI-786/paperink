# PaperInk

A social drawing game on Polygon. Players draw, collect likes, earn the INK token and mint their best drawings as NFTs.

## Submission details

| Item | Value |
|---|---|
| Live game URL | _add after deployment_ |
| Network | Polygon Mainnet (chain 137) |
| Token | PaperInk (INK) |
| INK token contract | _add_ |
| Artwork NFT contract | _add_ |
| Exchange contract | _add_ |
| Token deployment transaction | _add_ |
| NFT deployment transaction | _add_ |
| Exchange deployment transaction | _add_ |
| NFT token ID | _add_ |
| Mint transaction | _add_ |
| Swap transaction | _add_ |
| Public wallet | _add_ |

The game's **On-chain proof** page shows all of these except the swap transaction.

## How the game works

1. Each new player gets 25 canvas charges. Publishing a drawing uses one.
2. Liking uses energy (20 a day). An INK like costs 5 INK and counts as three.
3. At 3, 10 and 25 likes a drawing becomes Common, Rare or Legendary. The artist earns 30, 75 or 200 INK, and the earliest fans earn 5 INK each.
4. The artist can mint the drawing for 20, 50 or 100 INK. The tier is fixed at minting.
5. INK also buys charges, brushes and a featured spot. All of it is burned.
6. The exchange swaps POL and INK at 1 POL = 100 INK, with a 2% selling fee.
7. Players who hold an artwork NFT or 50 INK vote on next week's drawing theme.

## How it is built

| Part | Where |
|---|---|
| Smart contracts (Solidity, OpenZeppelin) | `contracts/` |
| Contract tests | `test/contracts.test.mjs` |
| Website (Next.js) | `app/`, `lib/client/` |
| Game server and database rules | `app/api/`, `lib/server/` |
| Rules and prices | `lib/config.js` |

Drawing and liking happen on the server, so they are free. Money and ownership happen on-chain. When a player earns a reward or a mint, the server signs an approval (EIP-712) and the contract checks that signature. The server's signing key holds no funds.

**Protections:** each reward, order and drawing can be used only once; rewards are capped at 20,000 INK a day; selling is capped at 200 INK per wallet and 1,000 INK in total a day; only the owner can change settings.

**Known limits:** one person can open several wallets and like their own work, so the daily caps limit the damage instead of preventing it. An NFT proves who minted a drawing first in this game, not who drew it. Marketplaces may choose not to pay the 5% royalty. The contracts have not been audited. The owner can change the exchange rate and withdraw its reserve.

## Commands

```
npm install          install everything
npm run setup        create .env.local with new secret keys
npm test             test the smart contracts
npm run dev          run the game on this computer
npm run local        start a practice blockchain
npm run verify -- 137    publish the contract source on PolygonScan
```

See `START-HERE.md` for the full deployment steps.
