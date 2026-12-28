import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { spawnSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";

const api = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

test("changing school removes all previous memberships and mentor assignments", async () => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), "nelsen-transfer-"));
  Object.assign(process.env, {
    LMS_DATA_DIR: folder,
    DATABASE_URL: "",
    REDIS_URL: "",
    TRANSFER_FIREBASE_STATE: path.join(folder, "firebase.json"),
  });
  const db = await import("../src/db/lmsDb.js");
  try {
    await db.initLmsDb();
    await db.dbRun("INSERT INTO schools (school_id,name,created_at,updated_at) VALUES ('new-school','New School',1,1)");
    for (const uid of ["mentor", "other"]) {
      await db.dbRun(
        "INSERT INTO users_mirror (uid,email,display_name,school_id,active_school_id,created_at,updated_at) VALUES (?,?,?,'nelsen-digital','nelsen-digital',1,1)",
        [uid, `${uid}@example.com`, uid],
      );
      await db.dbRun(
        "INSERT INTO school_memberships (id,school_id,uid,email,role,status,created_at,updated_at) VALUES (?,'nelsen-digital',?,?,'Mentor','active',1,1)",
        [`m-${uid}`, uid, `${uid}@example.com`],
      );
      await db.dbRun("INSERT INTO roles (uid,role,updated_at) VALUES (?,'Mentor',1)", [uid]);
    }
    await db.dbRun(
      "INSERT INTO school_memberships (id,school_id,uid,email,role,status,invite_token,created_at,updated_at) VALUES ('invite','nelsen-digital',NULL,'mentor@example.com','Mentor','invited','token',1,1)",
    );
    for (const id of ["old-course", "new-course"]) {
      await db.dbRun(
        "INSERT INTO tracks (track_id,title,school_id,tutor_id,tutor_name,created_at,updated_at) VALUES (?,?,?,'mentor','mentor',1,1)",
        [id, id, id === "old-course" ? "nelsen-digital" : "new-school"],
      );
      await db.dbRun(
        "INSERT INTO track_mentors (track_id,uid,display_name,linked_at) VALUES (?,'mentor','mentor',1)",
        [id],
      );
    }
    await db.dbRun("INSERT INTO cohorts (cohort_id,school_id,name,status,created_by,created_at,updated_at) VALUES ('cohort','nelsen-digital','Cohort','active','other',1,1)");
    await db.dbRun("INSERT INTO cohort_members (cohort_id,uid,role,joined_at) VALUES ('cohort','mentor','Mentor',1)");
    await db.dbRun("INSERT INTO school_applications (id,school_id,uid,status,created_at,updated_at) VALUES ('app','nelsen-digital','mentor','pending',1,1)");
    await db.dbRun("INSERT INTO enrollments (uid,track_id,status,enrolled_at,last_active_at,school_id) VALUES ('mentor','old-course','active',1,1,'nelsen-digital')");

    const stateFile = process.env.TRANSFER_FIREBASE_STATE;
    fs.writeFileSync(stateFile, JSON.stringify({
      rtdb: { "mentors/mentor": { schoolName: "Nelsen Digital School" } },
      rooms: {
        "course_old-course": { type: "group", courseId: "old-course", userIds: ["mentor"], userNames: { mentor: "mentor" }, adminIds: ["mentor"] },
        "school_announcements_nelsen-digital": { type: "system", schoolId: "nelsen-digital", userIds: ["mentor", "other"], userNames: {}, adminIds: [] },
        "school_announcements_new-school": { type: "system", schoolId: "new-school", userIds: [], userNames: {}, adminIds: [] },
      },
    }));

    const mock = path.join(folder, "firebase.mjs");
    fs.writeFileSync(mock, `
import fs from 'node:fs';
const file=process.env.TRANSFER_FIREBASE_STATE;
const read=()=>JSON.parse(fs.readFileSync(file,'utf8'));
const write=s=>fs.writeFileSync(file,JSON.stringify(s));
const user={uid:'mentor',email:'mentor@example.com',displayName:'mentor',providerData:[]};
const database=()=>({ref:p=>({
 update:async v=>{const s=read();s.rtdb[p]={...(s.rtdb[p]||{}),...v};write(s)},
 set:async v=>{const s=read();s.rtdb[p]=v;write(s)},
 once:async()=>{const v=read().rtdb[p];return {exists:()=>v!==undefined,val:()=>v??null}}
})});
database.ServerValue={TIMESTAMP:1};
export default {
 auth:()=>({getUserByEmail:async()=>user,getUser:async()=>user}),
 database,
 firestore:()=>({
  collection:()=>({
   doc:id=>({id}),
   where:(field,op,value)=>({get:async()=>({docs:Object.entries(read().rooms)
     .filter(([,d])=>(d[field]||[]).includes(value))
     .map(([id,d])=>({id,data:()=>d}))})})
  }),
  runTransaction:async fn=>fn({
   get:async ref=>{const d=read().rooms[ref.id];return {exists:!!d,get:k=>d?.[k]}},
   update:(ref,v)=>{const s=read();s.rooms[ref.id]={...s.rooms[ref.id],...v};write(s)}
  })
 })
};
`);
    const preload = path.join(folder, "preload.mjs");
    fs.writeFileSync(preload, `
import {registerHooks} from 'node:module';
registerHooks({resolve(specifier,context,next){
 const r=next(specifier,context);
 if(r.url.endsWith('/src/config/firebase.js')) return {url:${JSON.stringify(pathToFileURL(mock).href)},shortCircuit:true};
 return r;
}});
`);

    const run = (role = "Mentor") => spawnSync(
      process.execPath,
      ["--import", pathToFileURL(preload).href, path.join(api, "scripts/lms-change-school.mjs"), "mentor@example.com", "new-school", role],
      { cwd: folder, env: { ...process.env }, encoding: "utf8", timeout: 20000 },
    );
    let result = run();
    assert.equal(result.status, 0, result.stdout + result.stderr);

    assert.deepEqual(
      await db.dbAll("SELECT school_id,role,status FROM school_memberships WHERE uid='mentor' OR email='mentor@example.com'"),
      [{ school_id: "new-school", role: "Mentor", status: "active" }],
    );
    assert.deepEqual(
      await db.dbGet("SELECT school_id,active_school_id FROM users_mirror WHERE uid='mentor'"),
      { school_id: "new-school", active_school_id: "new-school" },
    );
    assert.deepEqual(await db.dbAll("SELECT track_id FROM track_mentors WHERE uid='mentor'"), [{ track_id: "new-course" }]);
    assert.equal((await db.dbGet("SELECT tutor_id FROM tracks WHERE track_id='old-course'")).tutor_id, null);
    assert.equal((await db.dbAll("SELECT * FROM cohort_members WHERE uid='mentor'")).length, 0);
    assert.equal((await db.dbGet("SELECT status FROM school_applications WHERE id='app'")).status, "rejected");
    assert.ok(await db.dbGet("SELECT * FROM enrollments WHERE uid='mentor' AND track_id='old-course'"));
    assert.equal((await db.dbGet("SELECT status FROM school_memberships WHERE id='m-other'")).status, "active");

    const { getLearningAccess } = await import("../src/services/lmsMembershipService.js");
    assert.equal((await getLearningAccess("mentor", "old-course")).allowed, false);

    let state = JSON.parse(fs.readFileSync(stateFile, "utf8"));
    assert.deepEqual(state.rooms["course_old-course"].userIds, []);
    assert.deepEqual(state.rooms["school_announcements_nelsen-digital"].userIds, ["other"]);
    assert.deepEqual(state.rooms["school_announcements_new-school"].userIds, ["mentor"]);
    assert.equal(state.rtdb["mentors/mentor"].schoolName, "New School");
    assert.equal(state.rtdb["lms/users/mentor"].activeSchoolId, "new-school");

    // Retrying repairs stale chat access and demotion removes mentor assignments.
    state.rooms["course_old-course"].userIds = ["mentor"];
    fs.writeFileSync(stateFile, JSON.stringify(state));
    result = run("Mentee");
    assert.equal(result.status, 0, result.stdout + result.stderr);
    state = JSON.parse(fs.readFileSync(stateFile, "utf8"));
    assert.deepEqual(state.rooms["course_old-course"].userIds, []);
    assert.equal((await db.dbAll("SELECT * FROM track_mentors WHERE uid='mentor'")).length, 0);
    assert.equal((await db.dbGet("SELECT role FROM roles WHERE uid='mentor'")).role, "Mentee");

    // Restarting must not restore legacy mentor assignments.
    await db.initLmsDb();
    assert.equal((await db.dbAll("SELECT * FROM track_mentors WHERE uid='mentor'")).length, 0);
  } finally {
    fs.rmSync(folder, { recursive: true, force: true });
  }
});
