# PaperInk

A social drawing game on Polygon. Players draw, collect likes, earn the INK token and mint their best drawings as NFTs.

## Submission details

| Item | Value |
|---|---|
| Live game URL | https://paperink-tau.vercel.app |
| Network | Polygon Mainnet (chain 137) |
| Token | PaperInk (INK) |
| INK token contract | [0xA20741a8AaDea107fd9131F87FB6b4Eb3faEC785](https://polygonscan.com/address/0xA20741a8AaDea107fd9131F87FB6b4Eb3faEC785) |
| Artwork NFT contract | [0xD2C248DBadB0c6bFf9AFE52DEF9cf91855f5cc04](https://polygonscan.com/address/0xD2C248DBadB0c6bFf9AFE52DEF9cf91855f5cc04) |
| Exchange contract | [0xF9cDe1700501715bAB23544f17fa92BB74E8D69D](https://polygonscan.com/address/0xF9cDe1700501715bAB23544f17fa92BB74E8D69D) |
| Token deployment transaction | [0x9c3844d9d7b66ecf5ebe2fc61dd789bd2495fb76ea42088fa856ff549f0d2150](https://polygonscan.com/tx/0x9c3844d9d7b66ecf5ebe2fc61dd789bd2495fb76ea42088fa856ff549f0d2150) |
| NFT deployment transaction | [0x4044aab1289f883b8e53afa73a59ee79672e59b6c94e5590aaf33621189cbe09](https://polygonscan.com/tx/0x4044aab1289f883b8e53afa73a59ee79672e59b6c94e5590aaf33621189cbe09) |
| Exchange deployment transaction | [0x474adc6a37bd139c7c5f958398e3d345bb09aa479abacde5c304861700fd3f9b](https://polygonscan.com/tx/0x474adc6a37bd139c7c5f958398e3d345bb09aa479abacde5c304861700fd3f9b) |
| NFT token ID | _add_ |
| Mint transaction | _add_ |
| Swap transaction | _add_ |
| Public wallet | [0x0Df2CB95b611175555f2759b38BD33621cA3C715](https://polygonscan.com/address/0x0Df2CB95b611175555f2759b38BD33621cA3C715) |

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
