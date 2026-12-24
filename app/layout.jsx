import "@fontsource-variable/shantell-sans";
import "@fontsource-variable/atkinson-hyperlegible-next";
import "./globals.css";
import { GameProvider } from "@/lib/client/wallet";
import { Header, NetworkNote } from "@/lib/client/ui";

export const metadata = { title: "PaperInk", description: "Draw, collect likes and turn your best drawings into NFTs." };
export const viewport = { themeColor: "#1c6a5b" };
export default function Layout({ children }) {
  return (
    <html lang="en"><body>
      <GameProvider>
        <Header />
        <main>{children}</main>
        <footer><NetworkNote /><span>A blockchain lab project. INK is a game token, not an investment.</span></footer>
      </GameProvider>
    </body></html>
  );
}
