import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import Link from "next/link";
import { liveTournamentWhere } from "@/lib/staleTournaments";
import ActiveRoundCard from "@/components/ActiveRoundCard";

// Event dates are stored at midnight — compare from the start of today so today's event still shows.
// Read outside the component body (server components render once per request).
function startOfToday(): Date {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
}

export default async function DashboardPage() {
  const session = await auth();
  const userId = session!.user.id;

  const [user, pendingInvitations, nextAcceptedTournament, activeRounds, recentRounds] = await Promise.all([
    prisma.user.findUnique({
      where: { id: userId },
      select: { name: true, firstName: true, handicapIndex: true },
    }),
    prisma.tournamentInvitation.count({
      where: { userId, status: "PENDING", tournament: liveTournamentWhere() },
    }),
    prisma.tournamentInvitation.findFirst({
      where: {
        userId,
        status: "ACCEPTED",
        tournament: { status: "UPCOMING", date: { gte: startOfToday() } },
      },
      orderBy: { tournament: { date: "asc" } },
      include: { tournament: { select: { id: true, name: true, date: true } } },
    }),
    prisma.round.findMany({
      where: { players: { some: { userId } }, status: "ACTIVE" },
      include: { course: { select: { name: true } } },
      orderBy: { date: "desc" },
    }),
    prisma.round.findMany({
      where: {
        players: { some: { userId } },
        status: "COMPLETE",
      },
      include: {
        course: { select: { name: true } },
        players: {
          include: { user: { select: { name: true } } },
        },
      },
      orderBy: { date: "desc" },
      take: 5,
    }),
  ]);

  return (
    <div className="space-y-6">
      {/* Welcome */}
      <div className="bg-fairway-900 text-white rounded-2xl p-6 flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold">G&apos;day, {user?.firstName ?? user?.name?.split(" ")[0]}</h1>
          <p className="text-fairway-300 text-sm mt-1">
            Handicap Index:{" "}
            <span className="text-white font-semibold">{user?.handicapIndex?.toFixed(1) ?? "N/A"}</span>
          </p>
        </div>
        {pendingInvitations > 0 ? (
          <Link
            href="/tournaments"
            className="bg-acorn-500 hover:bg-acorn-400 text-white font-semibold px-4 py-2 rounded-xl text-sm transition-transform transition-opacity"
          >
            🏆 {pendingInvitations} Invite{pendingInvitations > 1 ? "s" : ""}
          </Link>
        ) : nextAcceptedTournament ? (
          <Link
            href={`/tournaments/${nextAcceptedTournament.tournament.id}`}
            className="bg-fairway-500 hover:bg-fairway-400 text-white font-semibold px-4 py-2 rounded-xl text-sm transition-transform transition-opacity max-w-[140px] truncate text-center"
          >
            🏆 {nextAcceptedTournament.tournament.name}
          </Link>
        ) : null}
      </div>

      {/* Active rounds — resume banner */}
      {activeRounds.map((round) => (
        <ActiveRoundCard key={round.id} roundId={round.id} courseName={round.course.name} />
      ))}

      {/* Pending tournament invitations */}
      {pendingInvitations > 0 && (
        <Link
          href="/tournaments"
          className="block rounded-xl bg-acorn-50 border border-acorn-200 px-4 py-3 flex items-center justify-between hover:bg-acorn-100 transition-colors"
        >
          <p className="text-sm text-acorn-800 font-medium">
            🏆 You have {pendingInvitations} pending tournament invitation{pendingInvitations > 1 ? "s" : ""}
          </p>
          <svg className="w-4 h-4 text-acorn-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
          </svg>
        </Link>
      )}

      {/* Quick actions */}
      <div className="grid grid-cols-3 gap-3">
        {[
          { href: "/rounds/new", icon: "⛳", label: "New Round" },
          { href: "/stats", icon: "📊", label: "My Stats" },
          { href: "/tournaments", icon: "🏆", label: "Tournaments" },
        ].map((item) => (
          <Link
            key={item.href}
            href={item.href}
            className="bg-white rounded-xl p-4 flex flex-col items-center gap-2 shadow-sm hover:shadow-md transition-shadow border border-fairway-100"
          >
            <span className="text-2xl">{item.icon}</span>
            <span className="text-sm font-medium text-fairway-800">{item.label}</span>
          </Link>
        ))}
      </div>

      {/* Recent rounds */}
      <div>
        <h2 className="text-lg font-bold text-fairway-900 mb-3">Recent Rounds</h2>
        {recentRounds.length === 0 ? (
          <div className="bg-white rounded-xl p-8 text-center text-gray-400 shadow-sm">
            <p className="text-3xl mb-2">⛳</p>
            <p>No rounds yet — time to tee off!</p>
            <Link
              href="/rounds/new"
              className="mt-3 inline-block text-fairway-700 font-medium hover:underline text-sm"
            >
              Start your first round
            </Link>
          </div>
        ) : (
          <div className="space-y-3">
            {recentRounds.map((round) => (
              <Link
                key={round.id}
                href={`/rounds/${round.id}/summary`}
                className="bg-white rounded-xl p-4 shadow-sm hover:shadow-md transition-shadow border border-fairway-50 flex items-center justify-between"
              >
                <div>
                  <p className="font-semibold text-fairway-900">{round.course.name}</p>
                  <p className="text-xs text-gray-500 mt-0.5">
                    {new Date(round.date).toLocaleDateString("en-AU", {
                      day: "numeric",
                      month: "short",
                      year: "numeric",
                    })}{" "}
                    · {round.format.replace(/_/g, " ")}
                  </p>
                  <p className="text-xs text-gray-400 mt-0.5">
                    {round.players.map((p) => p.user.name).join(", ")}
                  </p>
                </div>
                <svg className="w-4 h-4 text-gray-300" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                </svg>
              </Link>
            ))}
          </div>
        )}
      </div>

      {/* Suggestions — short version of the Guide's "Suggestions & Contributing" section */}
      <section
        aria-labelledby="suggestions-heading"
        className="bg-white rounded-xl border border-fairway-100 shadow-sm p-4"
      >
        <h2 id="suggestions-heading" className="text-lg font-bold text-fairway-900">
          <span aria-hidden="true">💡</span> Got a suggestion?
        </h2>
        <p className="text-sm text-gray-600 mt-1">
          Share an idea or report a problem, and vote for the changes you&apos;d most like to see.
        </p>
        <Link
          href="/suggestions"
          className="mt-3 inline-block px-3 py-2 bg-fairway-700 text-white rounded-lg text-sm font-semibold hover:bg-fairway-800 active:bg-fairway-900 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-fairway-500 focus-visible:ring-offset-2"
        >
          Make a suggestion →
        </Link>
      </section>
    </div>
  );
}
