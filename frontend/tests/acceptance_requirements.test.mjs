import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const FRONTEND_ROOT = path.resolve(__dirname, "..");
const SRC_ROOT = path.join(FRONTEND_ROOT, "src");

function readSrc(relPath) {
  return fs.readFileSync(path.join(SRC_ROOT, relPath), "utf8");
}

test("R1: AppLayout ? icon uses Help popover (no tel:/facetime), Eligibility -> #who-can-apply, How to apply in navbar, and Admin Console pill", () => {
  const appLayout = readSrc("layouts/AppLayout.tsx");

  // 1. No tel: or facetime: link in AppLayout
  assert.equal(/\btel:|facetime:/i.test(appLayout), false, "AppLayout must not contain tel: or facetime: links");
  assert.match(appLayout, /aria-label="Help and assistance"/);
  assert.match(appLayout, /aria-haspopup="dialog"/);

  // 2. Eligibility points to /#who-can-apply instead of #pm-vikas-scheme
  assert.match(appLayout, /to:\s*"\/#who-can-apply",\s*label:\s*"Eligibility"/);
  assert.equal(appLayout.includes("#pm-vikas-scheme"), false, "Eligibility link must not target #pm-vikas-scheme");

  // 3. How to apply button in navbar opening HowToApplyVideoModal
  assert.match(appLayout, /to:\s*"#how-to-apply",\s*label:\s*"How to apply"/);
  assert.match(appLayout, /<HowToApplyVideoModal/);
  assert.match(appLayout, /setHowToApplyOpen\(true\)/);

  // 4. "super profile" fix: admin roles route to /admin "Admin Console" instead of /dashboard
  assert.match(appLayout, /isAdminUser\s*\?\s*"\/admin"\s*:\s*"\/dashboard"/);
  assert.match(appLayout, /isAdminUser\s*\?\s*"Admin Console"\s*:\s*"My portal"/);
  assert.match(appLayout, /to="\/admin"[\s\S]*?Admin Console/);

  // 5. No PostgreSQL ACID Concurrency in footer
  assert.equal(appLayout.includes("PostgreSQL ACID Concurrency"), false);
});

test("R1: HomePage defines #who-can-apply section and Aadhaar-only document readiness copy", () => {
  const home = readSrc("pages/HomePage.tsx");
  assert.match(home, /id="who-can-apply"/);
  assert.match(home, /WHO CAN APPLY/);
  assert.match(home, /Aadhaar Card \(Mandatory\)/);
  assert.match(home, /Only your <strong>Aadhaar Card<\/strong> is mandatory/);
});

test("R1: AdminLayout removes ACID Quota Guard Active and PostgreSQL ACID Concurrency from sidebar and footer", () => {
  const adminLayout = readSrc("layouts/AdminLayout.tsx");
  assert.equal(adminLayout.includes("ACID Quota Guard Active"), false, "ACID Quota Guard Active must be removed");
  assert.equal(adminLayout.includes("PostgreSQL ACID Concurrency"), false, "PostgreSQL ACID Concurrency must be removed");
});

test("R1: 30-minute idle timeout (1800s) enforced across hook, App, modal, and login pages", () => {
  const hook = readSrc("hooks/useIdleTimeout.ts");
  const app = readSrc("App.tsx");
  const modal = readSrc("components/SessionTimeoutModal.tsx");
  const login = readSrc("pages/LoginPage.tsx");
  const adminLogin = readSrc("pages/admin/AdminLoginPage.tsx");

  assert.match(hook, /timeoutSeconds\s*=\s*1800/);
  assert.match(app, /timeoutSeconds:\s*1800/);
  assert.match(modal, /30 minutes of inactivity/);
  assert.match(login, /30-minute inactivity/);
  assert.match(login, /30 minutes of inactivity/);
  assert.match(adminLogin, /30 minutes of inactivity/);

  for (const [name, src] of [
    ["SessionTimeoutModal", modal],
    ["LoginPage", login],
    ["AdminLoginPage", adminLogin],
    ["useIdleTimeout", hook],
  ]) {
    assert.equal(/10[- ]minute/i.test(src), false, `${name} must not reference legacy 10-minute timeout`);
  }
});

test("R1 & R3: Customer portal live status polling, query cache clearing, and Dashboard layout ordering", () => {
  const dashboard = readSrc("pages/DashboardPage.tsx");
  const regUpdate = readSrc("pages/RegistrationUpdatePage.tsx");
  const categories = readSrc("pages/CategoriesPage.tsx");
  const track = readSrc("pages/TrackStatusDetailPage.tsx");
  const login = readSrc("pages/LoginPage.tsx");
  const register = readSrc("pages/RegisterPage.tsx");
  const adminLogin = readSrc("pages/admin/AdminLoginPage.tsx");

  // Dashboard places MY SUBMITTED APPLICATIONS directly below Start a new application and above Quick Links
  const startIdx = dashboard.indexOf("Start a new application");
  const appsIdx = dashboard.indexOf("MY SUBMITTED APPLICATIONS");
  const quickLinksIdx = dashboard.indexOf("Quick Links Row");
  assert.ok(startIdx > 0 && appsIdx > startIdx, "MY SUBMITTED APPLICATIONS must appear below Start a new application");
  assert.ok(quickLinksIdx > appsIdx, "Quick Links must appear below MY SUBMITTED APPLICATIONS");

  // Live refresh configuration across portal views
  for (const [name, src] of [
    ["DashboardPage", dashboard],
    ["RegistrationUpdatePage", regUpdate],
    ["CategoriesPage", categories],
    ["TrackStatusDetailPage", track],
  ]) {
    assert.match(src, /refetchInterval:\s*10_000/, `${name} should poll every 10s`);
    assert.match(src, /staleTime:\s*0/, `${name} should set staleTime: 0`);
    assert.match(src, /refetchOnWindowFocus:\s*"always"/, `${name} should refetch on window focus`);
    assert.match(src, /refetchOnMount:\s*"always"/, `${name} should refetch on mount`);
  }

  assert.match(dashboard, /Refresh Status/);

  // Composite candidate identity key for multi-candidate re-apply checks
  assert.match(dashboard, /candidateIdentityKey/);
  assert.match(dashboard, /gov_id_last4/);
  assert.match(regUpdate, /gov_id_last4/);

  // Clear query cache on auth transitions
  assert.match(login, /queryClient\.clear\(\)/);
  assert.match(register, /queryClient\.clear\(\)/);
  assert.match(adminLogin, /queryClient\.clear\(\)/);
});

test("R2: RegisterPage & CandidateProfileCard make email optional, remove Mother's Name, require Father's Name, and auto-focus invalid fields", () => {
  const register = readSrc("pages/RegisterPage.tsx");
  const profile = readSrc("components/CandidateProfileCard.tsx");

  for (const [name, src] of [
    ["RegisterPage", register],
    ["CandidateProfileCard", profile],
  ]) {
    assert.equal(/mother_name|Mother's Name/i.test(src), false, `${name} must not contain Mother's Name`);
    assert.match(src, /Father's name is required/i, `${name} must require Father's Name`);
    assert.match(src, /email:\s*trimmedEmail\s*\|\|\s*undefined/, `${name} must omit empty email`);
    assert.match(src, /focusFirstInvalidField/, `${name} must auto-focus first invalid field`);
  }
});

test("R2 & R3: ApplyPage starts blank, provides explicit profile autofill, requires Aadhaar + Preference of Training, and auto-routes/focuses missing fields", () => {
  const apply = readSrc("pages/ApplyPage.tsx");
  const fileField = readSrc("components/FileUploadField.tsx");

  // No Mother's Name; Father's Name present
  assert.equal(/Mother's Name/i.test(apply), false);
  assert.match(apply, /Father's Name/);

  // Blank initial candidate fields & explicit autofill button
  assert.match(apply, /const \[fullName, setFullName\] = useState\(""\)/);
  assert.match(apply, /const \[guardianName, setGuardianName\] = useState\(""\)/);
  assert.match(apply, /const \[dob, setDob\] = useState\(""\)/);
  assert.match(apply, /Autofill from My Profile/);
  assert.match(apply, /Submit Another Application/);

  // Preference of Training district selector & sub-division/village
  assert.match(apply, /preferredTrainingDistrict/);
  assert.match(apply, /Preference of Training/);
  assert.match(apply, /sub_division/);
  assert.match(apply, /village/);

  // Aadhaar-only mandatory ID/document check
  assert.match(apply, /allMandatoryDocsUploaded = Boolean\(documents\.id_proof\)/);
  assert.match(apply, /govIdType !== "Aadhaar"/);

  // Auto-routing and focus across steps
  assert.match(apply, /routeAndFocusField/);
  assert.match(apply, /STEP_BY_FIELD/);
  assert.match(apply, /upload-trigger-id_proof/);
  assert.match(apply, /apply-confirm-review/);
  assert.match(fileField, /triggerId\?: string/);
});

test("R4: Admin document downloads (single + ZIP), sub-division/village filters, and Filtered/All CSV export controls", () => {
  const api = readSrc("api/index.ts");
  const lightbox = readSrc("components/admin/AdminDocumentLightbox.tsx");
  const detailPage = readSrc("pages/admin/AdminApplicationDetailPage.tsx");
  const drawer = readSrc("components/admin/ApplicationReviewDrawer.tsx");
  const candModal = readSrc("components/admin/CandidateDetailModal.tsx");
  const adminApps = readSrc("pages/admin/AdminApplicationsPage.tsx");
  const adminCands = readSrc("pages/admin/AdminCandidatesPage.tsx");

  assert.match(api, /export const downloadAuthenticatedDocument/);
  assert.match(api, /params:\s*\{\s*download:\s*1\s*\}/);
  assert.match(api, /export const downloadApplicationDocumentsZip/);
  assert.match(api, /\/documents\/zip/);
  assert.match(api, /sub_division\?: string/);
  assert.match(api, /village\?: string/);

  assert.match(lightbox, /Download Document/);
  assert.match(detailPage, /Download All Documents \(ZIP\)/);
  assert.match(drawer, /Download All \(ZIP\)/);
  assert.match(candModal, /downloadAuthenticatedDocument/);
  assert.match(candModal, /key !== "other_doc_label"/);

  assert.match(adminApps, /subDivisionQuery/);
  assert.match(adminApps, /villageQuery/);
  assert.match(adminApps, /Download Filtered CSV/);
  assert.match(adminApps, /Download All Applicants \(CSV\)/);

  assert.match(adminCands, /filterSubDivision/);
  assert.match(adminCands, /filterVillage/);
  assert.match(adminCands, /Download Filtered CSV/);
  assert.match(adminCands, /Download All Candidates \(CSV\)/);
  assert.match(
    adminCands,
    /handleExportFilteredCSV[\s\S]*?downloadAdminCandidatesCSV\(buildFilterParams\(getCurrentFilterState\(\)\)\)/,
    "AdminCandidatesPage handleExportFilteredCSV must read getCurrentFilterState() directly instead of stale debouncedParams",
  );
});

test("Runtime TS verification: validateEligibleDob enforces 14-45 year bounds", async () => {
  const { validateEligibleDob, getEligibleDobBounds } = await import("../src/lib/dob.ts");
  const bounds = getEligibleDobBounds();
  assert.match(bounds.minDate, /^\d{4}-\d{2}-\d{2}$/);
  assert.match(bounds.maxDate, /^\d{4}-\d{2}-\d{2}$/);
  assert.equal(validateEligibleDob(bounds.minDate), null);
  assert.equal(validateEligibleDob(bounds.maxDate), null);
  assert.notEqual(validateEligibleDob(""), null);
  assert.notEqual(validateEligibleDob("2099-01-01"), null);
  assert.notEqual(validateEligibleDob("1950-01-01"), null);
});
