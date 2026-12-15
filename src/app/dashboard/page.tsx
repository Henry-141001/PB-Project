import { Suspense } from "react";
import { logout } from "@/app/actions/auth";
import { Loading, Topbar, TopbarSkeleton } from "@/components/common";
import { listMyTournaments, requireUser } from "@/lib/dal";
import { isTournamentType } from "@/lib/tournament";
import { DashboardList } from "./DashboardList";

export default function DashboardPage({ searchParams }: PageProps<"/dashboard">) {
  return (
    <Suspense fallback={<><TopbarSkeleton /><Loading /></>}>
      <Dashboard searchParams={searchParams} />
    </Suspense>
  );
}

async function Dashboard({ searchParams }: { searchParams: PageProps<"/dashboard">["searchParams"] }) {
  const user = await requireUser();
  const { tab } = await searchParams;
  const isOrg = user.role === "Organizer";
  // All tabs are loaded at once, so switching tabs needs no server trip
  const cards = await listMyTournaments(user);

  return (
    <>
      <Topbar logoutAction={logout} name={user.name} role={user.role} />
      <DashboardList isOrg={isOrg} initialTab={isTournamentType(tab) ? tab : "external"} userName={user.name} cards={cards} />
    </>
  );
}
