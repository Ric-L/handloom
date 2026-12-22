import assert from "node:assert/strict";

const API_URL = process.env.API_URL || "http://localhost:8080/api/v1";
const WEB_URL = process.env.WEB_URL || "http://localhost:5173";
const TEST_MOBILE = process.env.TEST_MOBILE || "7000000001";
const TEST_PASSWORD = process.env.TEST_PASSWORD || "Tester@12345";

async function checkServerUp(url) {
  try {
    const r = await fetch(url, { signal: AbortSignal.timeout(3000) });
    return r.ok || r.status < 500;
  } catch {
    return false;
  }
}

async function runApiTests() {
  console.log("=== API Smoke Tests ===");

  // 1. Public categories endpoint
  const catRes = await fetch(`${API_URL}/categories`);
  assert.equal(catRes.status, 200, "GET /categories should return 200");
  const cats = await catRes.json();
  assert.ok(Array.isArray(cats) && cats.length > 0, "Categories should be a non-empty array");
  console.log(`  PASS: GET /categories (${cats.length} categories)`);

  // 2. check-duplicate requires auth
  const unauthRes = await fetch(`${API_URL}/applications/check-duplicate`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ category_id: cats[0].id, full_name: "Test", dob: "1998-05-15", gov_id_last4: "4321" }),
  });
  assert.equal(unauthRes.status, 401, "POST /applications/check-duplicate without auth should return 401");
  console.log("  PASS: POST /applications/check-duplicate rejects unauthenticated (401)");

  // 3. CSRF + Login with tester candidate
  const csrfRes = await fetch(`${API_URL}/auth/csrf-token`);
  assert.equal(csrfRes.status, 200, "GET /auth/csrf-token should return 200");
  const setCookie = csrfRes.headers.getSetCookie?.() || [];
  const cookieHeader = setCookie.map((c) => c.split(";")[0]).join("; ");
  const { csrf_token } = await csrfRes.json();

  const loginRes = await fetch(`${API_URL}/auth/login`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-CSRF-Token": csrf_token,
      ...(cookieHeader ? { Cookie: cookieHeader } : {}),
    },
    body: JSON.stringify({ mobile_number: TEST_MOBILE, password: TEST_PASSWORD }),
  });
  assert.equal(loginRes.status, 200, `POST /auth/login failed with status ${loginRes.status}`);
  const loginData = await loginRes.json();
  assert.ok(loginData.token, "Login response must include JWT token");
  assert.equal(loginData.user?.role, "APPLICANT");
  console.log(`  PASS: POST /auth/login (${loginData.user.full_name} / ${loginData.user.mobile_number})`);

  // 4. Authenticated check-duplicate returns valid tiered response
  const dupRes = await fetch(`${API_URL}/applications/check-duplicate`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${loginData.token}`,
    },
    body: JSON.stringify({
      category_id: cats[0].id,
      full_name: "NonExistent Candidate",
      guardian_name: "NonExistent Father",
      dob: "1999-01-01",
      gov_id_last4: "9999",
      district: "Imphal West",
      village: "Uripok",
    }),
  });
  assert.equal(dupRes.status, 200, `POST /applications/check-duplicate returned ${dupRes.status}`);
  const dupData = await dupRes.json();
  assert.ok(["none", "soft_warning", "hard_block"].includes(dupData.level), `Unexpected level: ${dupData.level}`);
  console.log(`  PASS: POST /applications/check-duplicate (level=${dupData.level})`);
}

async function runFrontendHttpTests() {
  console.log("=== Frontend & Tutorial Asset HTTP Tests ===");
  for (const route of ["/", "/how-to-apply", "/login", "/register"]) {
    const r = await fetch(`${WEB_URL}${route}`);
    assert.equal(r.status, 200, `GET ${WEB_URL}${route} should return 200`);
    console.log(`  PASS: GET ${route} (200)`);
  }

  for (const step of ["step-1-signup", "step-2-login", "step-3-apply"]) {
    const mp4 = await fetch(`${WEB_URL}/tutorials/${step}.mp4`, { method: "HEAD" });
    assert.equal(mp4.status, 200, `${step}.mp4 should be served (200)`);
    const vtt = await fetch(`${WEB_URL}/tutorials/${step}.vtt`);
    assert.equal(vtt.status, 200, `${step}.vtt should be served (200)`);
    const vttText = await vtt.text();
    assert.ok(vttText.startsWith("WEBVTT"), `${step}.vtt should start with WEBVTT`);
    console.log(`  PASS: /tutorials/${step}.mp4 & .vtt served cleanly`);
  }
}

async function main() {
  const apiUp = await checkServerUp(`${API_URL}/categories`);
  const webUp = await checkServerUp(`${WEB_URL}/`);

  if (!apiUp || !webUp) {
    console.log(`SKIP E2E: backend=${apiUp ? "UP" : "DOWN"}, frontend=${webUp ? "UP" : "DOWN"}`);
    console.log("Start both servers (localhost:8080 and localhost:5173) to run E2E smoke tests.");
    return;
  }

  await runApiTests();
  await runFrontendHttpTests();
  console.log("ALL E2E SMOKE TESTS PASSED.");
}

main().catch((err) => {
  console.error("E2E SMOKE TEST FAILED:", err);
  process.exit(1);
});
