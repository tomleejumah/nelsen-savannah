import { createFileRoute } from "@tanstack/react-router";

import { ClassDetailBoard } from "@/components/lms/classes/ClassDetailBoard";
import { RoleShellPage } from "@/components/lms/RoleShellPage";
import { SchoolAdminChrome } from "@/components/lms/schoolAdmin/SchoolAdminChrome";

export const Route = createFileRoute("/school/classes/$classId")({
  head: () => ({
    meta: [{ title: "Class register — School admin" }],
  }),
  component: ClassDetailPage,
});

function ClassDetailPage() {
  const { classId } = Route.useParams();
  return (
    <RoleShellPage
      shell="school"
      title="Class register"
      blurb="Learners, parent contacts, and today’s attendance."
    >
      {({ user, me }) => (
        <SchoolAdminChrome
          title="Class register"
          blurb="Mark present, late, absent, or excused."
        >
          <ClassDetailBoard
            user={user}
            me={me}
            classId={classId}
            backTo="/school/classes"
          />
        </SchoolAdminChrome>
      )}
    </RoleShellPage>
  );
}
