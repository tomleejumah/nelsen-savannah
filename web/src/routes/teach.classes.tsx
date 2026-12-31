import { createFileRoute, Outlet, useChildMatches } from "@tanstack/react-router";
import type { User } from "firebase/auth";

import { ClassListBoard } from "@/components/lms/classes/ClassListBoard";
import { RoleShellPage } from "@/components/lms/RoleShellPage";
import type { MeDto } from "@/lib/lmsApi";

export const Route = createFileRoute("/teach/classes")({
  head: () => ({
    meta: [{ title: "Classes — Teach" }],
  }),
  component: TeachClassesLayout,
});

function TeachClassesLayout() {
  const childMatches = useChildMatches();
  if (childMatches.length > 0) return <Outlet />;
  return (
    <RoleShellPage
      shell="mentor"
      title="Classes"
      blurb="Open your class and take the daily register."
    >
      {({ user, me }) => <TeachClassesPage user={user} me={me} />}
    </RoleShellPage>
  );
}

function TeachClassesPage({ user, me }: { user: User; me: MeDto }) {
  return <ClassListBoard user={user} me={me} detailTo="/teach/classes/$classId" />;
}
