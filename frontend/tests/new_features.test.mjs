import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createJiti } from "jiti";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const FRONTEND_ROOT = path.resolve(__dirname, "..");
const SRC_ROOT = path.join(FRONTEND_ROOT, "src");
const PUBLIC_ROOT = path.join(FRONTEND_ROOT, "public");

const jiti = createJiti(import.meta.url);

function readSrc(relPath) {
  return fs.readFileSync(path.join(SRC_ROOT, relPath), "utf8");
}

test("Manipur Locations: all 16 districts have sub-divisions and villages", () => {
  const {
    MANIPUR_LOCATIONS,
    getSubDivisionsForDistrict,
    getVillagesForSubDivision,
  } = jiti(path.join(SRC_ROOT, "data/manipurLocations.ts"));

  const districts = Object.keys(MANIPUR_LOCATIONS);
  assert.equal(districts.length, 16, `Expected 16 Manipur districts, found ${districts.length}`);

  for (const dist of districts) {
    const subDivs = getSubDivisionsForDistrict(dist);
    assert.ok(subDivs.length >= 1, `District "${dist}" must have at least 1 sub-division`);
    assert.deepEqual(subDivs, [...subDivs].sort(), `Sub-divisions for "${dist}" should be sorted`);

    for (const sd of subDivs) {
      const villages = getVillagesForSubDivision(dist, sd);
      assert.ok(villages.length >= 1, `Sub-division "${dist} / ${sd}" must have at least 1 village`);
      assert.deepEqual(villages, [...villages].sort(), `Villages for "${dist} / ${sd}" should be sorted`);
    }
  }

  // Spot check known hierarchy and empty/invalid lookups
  assert.ok(getSubDivisionsForDistrict("Imphal West").includes("Lamphelpat"));
  assert.ok(getVillagesForSubDivision("Imphal West", "Lamphelpat").includes("Uripok"));
  assert.deepEqual(getSubDivisionsForDistrict(""), []);
  assert.deepEqual(getSubDivisionsForDistrict("UnknownDistrict"), []);
  assert.deepEqual(getVillagesForSubDivision("Imphal West", "Unknown"), []);
});

test("How to Apply Tutorial: 3 sequential steps with valid MP4 videos and WebVTT captions", () => {
  const { HOW_TO_APPLY_STEPS } = jiti(path.join(SRC_ROOT, "data/howToApplySteps.ts"));

  assert.equal(HOW_TO_APPLY_STEPS.length, 3, "Tutorial must have exactly 3 sequential steps");
  assert.deepEqual(
    HOW_TO_APPLY_STEPS.map((s) => s.number),
    [1, 2, 3],
    "Steps must be numbered 1, 2, 3"
  );
  assert.deepEqual(
    HOW_TO_APPLY_STEPS.map((s) => s.shortTitle),
    ["Sign Up", "Login", "Apply"]
  );

  for (const step of HOW_TO_APPLY_STEPS) {
    assert.ok(step.videoSrc.endsWith(".mp4"), `${step.title} should use .mp4 video`);
    const videoFile = path.join(PUBLIC_ROOT, step.videoSrc.replace(/^\//, ""));
    assert.ok(fs.existsSync(videoFile), `Missing tutorial video: ${videoFile}`);
    const stat = fs.statSync(videoFile);
    assert.ok(stat.size > 100_000, `Video ${videoFile} is unexpectedly small (${stat.size} bytes)`);

    assert.ok(step.subtitlesSrc, `${step.title} should define subtitlesSrc`);
    const vttFile = path.join(PUBLIC_ROOT, step.subtitlesSrc.replace(/^\//, ""));
    assert.ok(fs.existsSync(vttFile), `Missing subtitles file: ${vttFile}`);
    const vttContent = fs.readFileSync(vttFile, "utf8");
    assert.ok(vttContent.startsWith("WEBVTT"), `Invalid WebVTT header in ${vttFile}`);
    assert.match(vttContent, /-->/, `No cue timestamps found in ${vttFile}`);
  }
});

test("ApplyPage: cascading Sub-Division/Village dropdowns and single-option ID Type dropdown removed", () => {
  const applyPage = readSrc("pages/ApplyPage.tsx");

  assert.match(applyPage, /getSubDivisionsForDistrict/);
  assert.match(applyPage, /getVillagesForSubDivision/);
  assert.match(applyPage, /<select[\s\S]*?id="sub-division"/);
  assert.match(applyPage, /<select[\s\S]*?id="village"/);
  assert.equal(
    /<select[\s\S]*?id="gov-id-type"/.test(applyPage),
    false,
    "Redundant single-option ID Type dropdown should be removed"
  );
  assert.match(applyPage, /id="gov-id-last4"/);
});

test("Tutorial UI & Routes: IntersectionObserver, subtitles track, modal, and /how-to-apply page", () => {
  const tutorial = readSrc("components/HowToApplyTutorial.tsx");
  const modal = readSrc("components/HowToApplyVideoModal.tsx");
  const page = readSrc("pages/HowToApplyPage.tsx");
  const app = readSrc("App.tsx");

  assert.match(tutorial, /IntersectionObserver/);
  assert.match(tutorial, /<track[\s\S]*?kind="subtitles"/);
  assert.match(modal, /<HowToApplyTutorial/);
  assert.match(page, /<HowToApplyTutorial/);
  assert.match(app, /path="\/how-to-apply"/);
});

test("Duplicate Detection UI & API wiring", () => {
  const api = readSrc("api/index.ts");
  const types = readSrc("types/index.ts");
  const adminPage = readSrc("pages/admin/AdminApplicationsPage.tsx");

  assert.match(api, /export const checkDuplicateApplication/);
  assert.match(api, /\/applications\/check-duplicate/);
  assert.match(api, /export const clearApplicationDuplicateFlag/);
  assert.match(api, /potential_duplicate\?:/);
  assert.match(types, /potential_duplicate\?:/);
  assert.match(types, /duplicate_flag_reason\?:/);
  assert.match(adminPage, /onlyDuplicates/);
  assert.match(adminPage, /potential_duplicate:/);
});
