import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts";

import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart";
import type { SchoolDashboardDto } from "@/lib/lmsApi";

const chartConfig = {
  avgPercent: { label: "Completion", color: "var(--color-maroon, #7C1F32)" },
  enrolled: { label: "Enrolled", color: "var(--color-ember, #C45C26)" },
} satisfies ChartConfig;

export function SchoolDashCharts({ dash }: { dash: SchoolDashboardDto | null }) {
  const courses = (dash?.byCourse || []).map((course) => ({
    name: course.title.length > 18 ? `${course.title.slice(0, 16)}…` : course.title,
    avgPercent: Math.round(course.avgPercent || 0),
    enrolled: course.enrolled || 0,
  }));

  if (!dash) return null;

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <section className="rounded-2xl border border-border/70 bg-card/50 p-4">
        <p className="text-sm font-medium">Completion by course</p>
        <p className="mt-1 text-xs text-muted-foreground">
          Average progress for enrolled learners.
        </p>
        {courses.length === 0 ? (
          <p className="mt-6 text-sm text-muted-foreground">Add a course to see completion.</p>
        ) : (
          <ChartContainer config={chartConfig} className="mt-4 aspect-[4/3] w-full">
            <BarChart data={courses}>
              <CartesianGrid vertical={false} />
              <XAxis dataKey="name" tickLine={false} axisLine={false} />
              <YAxis domain={[0, 100]} tickLine={false} axisLine={false} />
              <ChartTooltip content={<ChartTooltipContent />} />
              <Bar dataKey="avgPercent" fill="var(--color-avgPercent)" radius={6} />
            </BarChart>
          </ChartContainer>
        )}
      </section>
      <section className="rounded-2xl border border-border/70 bg-card/50 p-4">
        <p className="text-sm font-medium">Enrolment by course</p>
        <p className="mt-1 text-xs text-muted-foreground">
          {dash.atRisk.length} learner{dash.atRisk.length === 1 ? "" : "s"} currently at risk.
        </p>
        {courses.length === 0 ? (
          <p className="mt-6 text-sm text-muted-foreground">Enrolment appears after the first course.</p>
        ) : (
          <ChartContainer config={chartConfig} className="mt-4 aspect-[4/3] w-full">
            <BarChart data={courses}>
              <CartesianGrid vertical={false} />
              <XAxis dataKey="name" tickLine={false} axisLine={false} />
              <YAxis allowDecimals={false} tickLine={false} axisLine={false} />
              <ChartTooltip content={<ChartTooltipContent />} />
              <Bar dataKey="enrolled" fill="var(--color-enrolled)" radius={6} />
            </BarChart>
          </ChartContainer>
        )}
      </section>
    </div>
  );
}
