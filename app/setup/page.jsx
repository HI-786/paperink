import { notFound } from "next/navigation";
import Setup from "./setup";
export const dynamic = "force-dynamic";
// This page only exists while developing on your own computer.
export default function Page() { if (process.env.NODE_ENV === "production") notFound(); return <Setup />; }
