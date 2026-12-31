import { createFileRoute, Outlet, useChildMatches } from "@tanstack/react-router";
import type { User } from "firebase/auth";

import { ClassListBoard } from "@/components/lms/classes/ClassListBoard";
import { RoleShellPage } from "@/components/lms/RoleShellPage";
import { SchoolAdminChrome } from "@/components/lms/schoolAdmin/SchoolAdminChrome";
import type { MeDto } from "@/lib/lmsApi";

export const Route = createFileRoute("/school/classes")({
  head: () => ({
    meta: [{ title: "Classes — School admin" }],
  }),
  component: ClassesLayout,
});

function ClassesLayout() {
  const childMatches = useChildMatches();
  if (childMatches.length > 0) return <Outlet />;
  return (
    <RoleShellPage
      shell="school"
      title="Classes"
      blurb="Grades, streams, learners, parent contacts, and the daily register."
    >
      {({ user, me }) => <ClassesPage user={user} me={me} />}
    </RoleShellPage>
  );
}

function ClassesPage({ user, me }: { user: User; me: MeDto }) {
  return (
    <SchoolAdminChrome
      title="Classes"
      blurb="Create a grade and stream, assign a class teacher, then open the register."
    >
      <ClassListBoard user={user} me={me} detailTo="/school/classes/$classId" />
    </SchoolAdminChrome>
  );
}
