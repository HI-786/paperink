# PaperInk: from this folder to a live game

You need Windows, Chrome with MetaMask, and Node.js 22 or newer (nodejs.org, LTS version).

**Never share your MetaMask recovery phrase, or the `.env.local` file.** Use a new MetaMask wallet that holds only the coins for this project.

## 1. Install
1. Double-click `install.bat` and wait until it says "Installed".
2. Copy `.env.local` somewhere safe. If you lose its SERVER_SIGNER_KEY after deploying, rewards and minting stop until you set a new signer on the contracts.

## 2. Try it for free (practice chain)
1. Double-click `practice.bat` and paste your **public** wallet address.
2. The game opens at http://localhost:3000. Connect MetaMask and approve the new network.
3. Draw, publish, claim your 30 INK and try a swap.
4. To like your own drawing, add a second account in MetaMask and connect with that one. Liking is free.
5. Close both black windows when you are done.

If MetaMask complains about a nonce after you restart practice mode, open MetaMask's advanced settings and clear the activity data for that account.

## 3. Rehearse on the Amoy testnet
1. Get test POL at https://faucet.polygon.technology or https://www.alchemy.com/faucets/polygon-amoy. You need roughly 0.2 test POL and one faucet request may give less, so you may need two faucets.
2. Double-click `start.bat`, then open http://localhost:3000/setup.
3. Click **Check wallet and cost**, then **Deploy the contracts**. Approve four transactions.
4. Play one full round: draw, 3 likes, claim, mint, swap.

If the faucets are slow and time is short, you can skip this step, because practice mode runs the same contracts. The risk is that a network problem would first show up on mainnet.

## 4. Deploy to Polygon Mainnet (spends real POL)
1. Send about $3-5 of POL to your project wallet, on the **Polygon** network.
2. Open `.env.local` in Notepad and set `NEXT_PUBLIC_CHAIN_ID=137`. For a small demo also set `NEXT_PUBLIC_LIKE_TARGETS=1,2,3`.
3. Close and reopen `start.bat`, then open http://localhost:3000/setup.
4. Check the cost, choose the reserve (1 POL is enough for a demo), and deploy. Approve four transactions.
5. `deployments.json` now holds your public contract addresses. It is safe to upload.

You can take the reserve back later with the exchange contract's `withdrawPol` function.

## 5. Put the code on GitHub
Use GitHub Desktop (Add local repository, choose this folder, create a repository, publish), and make it public if your teacher needs to see it.
Do **not** drag the folder onto the GitHub website: that would upload your secret `.env.local`. Check that `.env.local` is not in the list of files before you publish.

## 6. Put the game online with Vercel
1. Make a Pinata account and create an API key that can upload files. Copy its **JWT**.
2. On vercel.com choose **Add New Project** and import your GitHub repository.
3. Before deploying, add these Environment Variables:

| Name | Value |
|---|---|
| NEXT_PUBLIC_CHAIN_ID | 137 |
| NEXT_PUBLIC_LIKE_TARGETS | 3,10,25 (or 1,2,3 for a small demo) |
| SERVER_SIGNER_KEY | copy from `.env.local` |
| SESSION_SECRET | copy from `.env.local` |
| PINATA_JWT | your Pinata JWT |

4. In the project's **Storage** tab, create a Neon Postgres database and connect it. This adds DATABASE_URL.
5. Deploy. Then add NEXT_PUBLIC_SITE_URL with your live address, and redeploy.

## 7. Create your proof
1. On the live site, draw something and publish it.
2. Get likes from friends or a second account. Liking needs a wallet but no POL.
3. Claim your INK, mint the drawing, and make one small swap. Save the swap's transaction link.
4. Open **On-chain proof**. It lists the addresses and hashes for your README.
5. Publish the source code: make a free key at https://etherscan.io/apidashboard, put it in `.env.local` as ETHERSCAN_API_KEY, open Command Prompt in this folder and run `npm run verify -- 137`.

## Five-minute demo
1. **Draw** a quick sketch and publish it. "This uses one of 25 free canvases. It is stored on our server, so it costs nothing."
2. **Like** it from a second wallet. "One like per wallet, and you cannot like your own."
3. **My studio**: claim INK. "The server signs an approval and the contract checks it, so nobody can create INK for themselves."
4. **Mint** it. "The INK fee is burned, and the NFT records the artist and the drawing's fingerprint."
5. **Exchange**: swap a little POL for INK, then open the transaction on PolygonScan.
6. **On-chain proof**: show the verified contracts.

## Questions your teacher may ask
- **Why three contracts?** Each has one job: money, ownership and swapping. A problem in one is easier to contain.
- **Why not put everything on-chain?** Every like would cost a fee and need a wallet approval.
- **What backs INK?** Only the POL in the exchange reserve, at a fixed rate and with daily limits. It is a game token.
- **What stops cheating?** Signed approvals, single-use IDs, one like per wallet and daily caps. People with many wallets are still possible.
- **Is it fully decentralised?** No. The server decides which drawings earned rewards, and the owner can change settings.
