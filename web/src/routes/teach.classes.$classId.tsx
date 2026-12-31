import { createFileRoute } from "@tanstack/react-router";

import { ClassDetailBoard } from "@/components/lms/classes/ClassDetailBoard";
import { RoleShellPage } from "@/components/lms/RoleShellPage";

export const Route = createFileRoute("/teach/classes/$classId")({
  head: () => ({
    meta: [{ title: "Class register — Teach" }],
  }),
  component: TeachClassDetailPage,
});

function TeachClassDetailPage() {
  const { classId } = Route.useParams();
  return (
    <RoleShellPage
      shell="mentor"
      title="Class register"
      blurb="Mark present, late, absent, or excused."
    >
      {({ user, me }) => (
        <ClassDetailBoard
          user={user}
          me={me}
          classId={classId}
          backTo="/teach/classes"
        />
      )}
    </RoleShellPage>
  );
}
