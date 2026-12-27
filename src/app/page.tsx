import { redirect } from "next/navigation";
import { signedIn } from "@/lib/auth";
import { Planner } from "@/planner/Planner";

export const dynamic = "force-dynamic";

export default async function Home() {
  if (!(await signedIn())) redirect("/login");
  return <Planner />;
}
