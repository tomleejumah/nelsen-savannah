import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";

const folder = fs.mkdtempSync(path.join(os.tmpdir(), "nelsen-classes-"));
process.env.LMS_DATA_DIR = folder;
delete process.env.DATABASE_URL;
process.env.NODE_ENV = "test";

const { initLmsDb, dbRun } = await import("../src/db/lmsDb.js");
const classes = await import("../src/services/lmsClassService.js");

await initLmsDb();

async function addUser(uid, role, schoolId = "nelsen-digital") {
  const now = Date.now();
  await dbRun(
    `INSERT INTO users_mirror (uid, email, display_name, school_id, active_school_id, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [uid, `${uid}@example.com`, uid, schoolId, schoolId, now, now],
  );
  await dbRun(`INSERT INTO roles (uid, role, updated_at) VALUES (?, ?, ?)`, [uid, role, now]);
  await dbRun(
    `INSERT INTO school_memberships (id, school_id, uid, email, role, status, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, 'active', ?, ?)`,
    [`m-${uid}`, schoolId, uid, `${uid}@example.com`, role, now, now],
  );
}

await addUser("head", "SchoolAdmin");
await addUser("teacher", "Mentor");
await addUser("other-teacher", "Mentor");
await addUser("learner", "Mentee");
await addUser("outsider", "Mentor", "other-school");
await dbRun(
  "INSERT INTO schools (school_id, name, created_at, updated_at) VALUES ('other-school', 'Other', 1, 1)",
);

test("school admin creates a class and assigns a learner with parent contacts", async () => {
  const created = await classes.createSchoolClass("head", "nelsen-digital", {
    grade: "Grade 4",
    stream: "East",
    classTeacherUid: "teacher",
    academicYear: "2026",
  });
  assert.equal(created.data.class.name, "Grade 4 East");
  assert.equal(created.data.class.classTeacherUid, "teacher");

  const withLearner = await classes.addSchoolClassLearner(
    "head",
    "nelsen-digital",
    created.data.class.classId,
    {
      uid: "learner",
      admissionNumber: "A-12",
      kemisUpi: "UPI-9",
      parentName: "Parent One",
      parentPhone: "0700000000",
    },
  );
  assert.equal(withLearner.data.learners[0].uid, "learner");
  assert.equal(withLearner.data.learners[0].parentPhone, "0700000000");
});

test("class teacher marks the daily register and another teacher cannot", async () => {
  const listed = await classes.listSchoolClasses("teacher", "nelsen-digital");
  assert.equal(listed.data.classes.length, 1);
  const classId = listed.data.classes[0].classId;

  const saved = await classes.putSchoolClassRegister("teacher", "nelsen-digital", classId, {
    day: "2026-12-31",
    marks: [{ uid: "learner", status: "late" }],
  });
  assert.equal(saved.data.marks[0].status, "late");
  assert.equal(saved.data.totals.late, 1);

  await assert.rejects(
    () => classes.getSchoolClass("other-teacher", "nelsen-digital", classId),
    (err) => err.status === 403,
  );
  await assert.rejects(
    () =>
      classes.putSchoolClassRegister("other-teacher", "nelsen-digital", classId, {
        day: "2026-12-31",
        marks: [{ uid: "learner", status: "absent" }],
      }),
    (err) => err.status === 403,
  );
});

test("learners and another school cannot open class records", async () => {
  await assert.rejects(
    () => classes.listSchoolClasses("learner", "nelsen-digital"),
    (err) => err.status === 403,
  );
  await assert.rejects(
    () => classes.listSchoolClasses("outsider", "nelsen-digital"),
    (err) => err.status === 403,
  );
  await assert.rejects(
    () => classes.listSchoolClasses("teacher", "other-school"),
    (err) => err.status === 403,
  );
});

test("register rejects a learner from outside the class and an invalid day", async () => {
  const listed = await classes.listSchoolClasses("head", "nelsen-digital");
  const classId = listed.data.classes[0].classId;
  await assert.rejects(
    () =>
      classes.putSchoolClassRegister("head", "nelsen-digital", classId, {
        day: "2026-12-31",
        marks: [{ uid: "other-teacher", status: "present" }],
      }),
    (err) => err.status === 400,
  );
  await assert.rejects(
    () => classes.getSchoolClassRegister("head", "nelsen-digital", classId, "31-12-2026"),
    (err) => err.status === 400,
  );
});
