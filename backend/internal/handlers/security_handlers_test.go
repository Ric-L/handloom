package handlers

import (
	"bytes"
	"encoding/json"
	"mime/multipart"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/gin-gonic/gin"
	"handloom-portal/internal/audit"
)

func TestSanitizeInputStripsHTMLAndControlChars(t *testing.T) {
	dirty := "  <script>alert('xss')</script>Bina Devi\x00\x07 <img src=x onerror=alert(1)> "
	clean := sanitizeInput(dirty)
	if strings.Contains(clean, "<") || strings.Contains(clean, ">") {
		t.Fatalf("expected HTML tags stripped, got %q", clean)
	}
	if strings.ContainsRune(clean, '\x00') || strings.ContainsRune(clean, '\x07') {
		t.Fatalf("expected control characters stripped, got %q", clean)
	}
	if clean != "alert('xss')Bina Devi" {
		t.Fatalf("unexpected sanitized output: %q", clean)
	}
}

func TestSanitizeCSVCellPreventsFormulaInjection(t *testing.T) {
	cases := []struct {
		in       string
		expected string
	}{
		{"=cmd|'/C calc'!A0", "'=cmd|'/C calc'!A0"},
		{"+SUM(1,2)", "'+SUM(1,2)"},
		{"-2+3", "'-2+3"},
		{"@SUM(A1:A2)", "'@SUM(A1:A2)"},
		{"\t=1+1", "'\t=1+1"},
		{"\r=1+1", "'\r=1+1"},
		{"Normal Name", "Normal Name"},
	}

	for _, tc := range cases {
		got := sanitizeCSVCell(tc.in)
		if got != tc.expected {
			t.Fatalf("sanitizeCSVCell(%q) = %q, want %q", tc.in, got, tc.expected)
		}
	}
}

func TestMaskAccountNumberAndUUIDValidation(t *testing.T) {
	acct := "123456789012"
	masked := maskAccountNumber(&acct)
	if masked == nil || *masked != "•••• •••• 9012" {
		t.Fatalf("expected masked account ending in 9012, got %v", masked)
	}

	if !isValidUUID("550e8400-e29b-41d4-a716-446655440000") {
		t.Fatalf("expected valid UUID to pass")
	}
	for _, bad := range []string{"' OR '1'='1", "../../../etc/passwd", "not-a-uuid", ""} {
		if isValidUUID(bad) {
			t.Fatalf("expected invalid UUID %q to fail", bad)
		}
	}
}

func TestAuditRedactMasksSensitiveKeys(t *testing.T) {
	payload := map[string]any{
		"full_name":      "Lakshmi Devi",
		"password":       "Secret123!",
		"account_number": "998877665544",
		"ifsc_code":      "SBIN0001234",
		"aadhaar_no":     "123412341234",
		"nested": map[string]any{
			"jwt_token": "eyJhbGciOiJIUzI1NiJ9",
			"safe":      "visible",
		},
	}

	redacted, ok := audit.Redact(payload).(map[string]any)
	if !ok {
		t.Fatalf("expected redacted map")
	}
	for _, k := range []string{"password", "account_number", "ifsc_code", "aadhaar_no"} {
		if redacted[k] != "[REDACTED]" {
			t.Fatalf("expected %s to be redacted, got %v", k, redacted[k])
		}
	}
	nested := redacted["nested"].(map[string]any)
	if nested["jwt_token"] != "[REDACTED]" || nested["safe"] != "visible" {
		t.Fatalf("unexpected nested redaction: %v", nested)
	}
}

func performUploadRequest(t *testing.T, h *ApplicationHandler, filename string, content []byte) *httptest.ResponseRecorder {
	t.Helper()
	gin.SetMode(gin.TestMode)
	r := gin.New()
	r.POST("/upload", func(c *gin.Context) {
		c.Set("user_id", "550e8400-e29b-41d4-a716-446655440000")
		c.Set("role", "APPLICANT")
		h.UploadFile(c)
	})

	var body bytes.Buffer
	mw := multipart.NewWriter(&body)
	fw, err := mw.CreateFormFile("file", filename)
	if err != nil {
		t.Fatalf("CreateFormFile: %v", err)
	}
	if _, err := fw.Write(content); err != nil {
		t.Fatalf("Write: %v", err)
	}
	_ = mw.Close()

	req := httptest.NewRequest(http.MethodPost, "/upload", &body)
	req.Header.Set("Content-Type", mw.FormDataContentType())
	w := httptest.NewRecorder()
	r.ServeHTTP(w, req)
	return w
}

func TestUploadFileSecurityValidations(t *testing.T) {
	audit.Init(t.TempDir())
	remote := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodPost || r.URL.Query().Get("project") != "handloom-project" {
			http.Error(w, "unexpected upload request", http.StatusBadRequest)
			return
		}
		if r.Header.Get("Authorization") != "test-skynet-token" {
			http.Error(w, "missing auth", http.StatusUnauthorized)
			return
		}
		if _, _, err := r.FormFile("file"); err != nil {
			http.Error(w, "missing file", http.StatusBadRequest)
			return
		}
		_, _ = w.Write([]byte(`{"result":"skynet-999.png","success":true}`))
	}))
	defer remote.Close()
	h := &ApplicationHandler{
		SkynetUploadURL:   remote.URL + "/api/v1/upload",
		SkynetUploadToken: "test-skynet-token",
	}

	// 1. Disguised HTML/script renamed to .jpg must fail magic byte check
	wBadMagic := performUploadRequest(t, h, "evil.jpg", []byte("<script>alert(1)</script>"))
	if wBadMagic.Code != http.StatusBadRequest {
		t.Fatalf("expected 400 for disguised HTML payload, got %d (%s)", wBadMagic.Code, wBadMagic.Body.String())
	}

	// 2. Disallowed extension (.svg / .html) must fail
	wBadExt := performUploadRequest(t, h, "xss.svg", []byte("<svg onload=alert(1)>"))
	if wBadExt.Code != http.StatusBadRequest {
		t.Fatalf("expected 400 for .svg upload, got %d", wBadExt.Code)
	}

	// 3. Exactly 5 MB file must be rejected (strictly below 5 MB required)
	fiveMB := make([]byte, 5*1024*1024)
	copy(fiveMB, []byte("\x89PNG\r\n\x1a\n"))
	wTooBig := performUploadRequest(t, h, "exact5mb.png", fiveMB)
	if wTooBig.Code != http.StatusBadRequest {
		t.Fatalf("expected 400 for exact 5MB upload, got %d (%s)", wTooBig.Code, wTooBig.Body.String())
	}

	// 4. Empty file must be rejected
	wEmpty := performUploadRequest(t, h, "empty.png", []byte{})
	if wEmpty.Code != http.StatusBadRequest {
		t.Fatalf("expected 400 for empty upload, got %d", wEmpty.Code)
	}

	// 5. Valid PNG under 5 MB must be stored remotely and return Skynet's reference
	validPNG := []byte("\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR")
	wOK := performUploadRequest(t, h, "../../traversal.png", validPNG)
	if wOK.Code != http.StatusOK {
		t.Fatalf("expected 200 for valid PNG, got %d (%s)", wOK.Code, wOK.Body.String())
	}
	var resp map[string]any
	if err := json.Unmarshal(wOK.Body.Bytes(), &resp); err != nil {
		t.Fatalf("json.Unmarshal: %v", err)
	}
	urlStr, _ := resp["url"].(string)
	if urlStr != "/uploads/skynet-999.png" {
		t.Fatalf("expected Skynet upload URL, got %q", urlStr)
	}
}

func TestUploadRequiresSkynetAndReportsRemoteFailure(t *testing.T) {
	validPNG := []byte("\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR")
	missingToken := performUploadRequest(t, &ApplicationHandler{}, "sample.png", validPNG)
	if missingToken.Code != http.StatusServiceUnavailable {
		t.Fatalf("expected 503 when Skynet is not configured, got %d", missingToken.Code)
	}

	remote := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		http.Error(w, "temporary storage failure", http.StatusBadGateway)
	}))
	defer remote.Close()
	h := &ApplicationHandler{
		SkynetUploadURL:   remote.URL + "/api/v1/upload",
		SkynetUploadToken: "test-skynet-token",
	}
	failedUpload := performUploadRequest(t, h, "sample.png", validPNG)
	if failedUpload.Code != http.StatusBadGateway {
		t.Fatalf("expected 502 on Skynet upload failure, got %d", failedUpload.Code)
	}
}

func TestTrackRejectsInvalidDOBFormat(t *testing.T) {
	gin.SetMode(gin.TestMode)
	r := gin.New()
	h := &ApplicationHandler{}
	r.GET("/track", h.Track)

	req := httptest.NewRequest(http.MethodGet, "/track?identifier=9999999999&dob='OR'1'='1", nil)
	w := httptest.NewRecorder()
	r.ServeHTTP(w, req)
	if w.Code != http.StatusBadRequest {
		t.Fatalf("expected 400 for SQLi DOB, got %d", w.Code)
	}
}

func TestNormalizeAndResolveManipurDistrict(t *testing.T) {
	if got, ok := NormalizeManipurDistrict("  imphal west "); !ok || got != "Imphal West" {
		t.Fatalf("expected canonical Imphal West, got (%q, %v)", got, ok)
	}
	if _, ok := NormalizeManipurDistrict("Unknown District"); ok {
		t.Fatalf("expected invalid district to fail")
	}
	if got := ResolveDistrictFromTexts("", "Paona Bazar, Imphal East, Manipur", "", ""); got != "Imphal East" {
		t.Fatalf("expected Imphal East from address string, got %q", got)
	}
	if got := ResolveDistrictFromTexts("", "No match text"); got != "Other / Unspecified" {
		t.Fatalf("expected Other / Unspecified fallback, got %q", got)
	}
}

func TestRegisterValidationFieldErrors(t *testing.T) {
	gin.SetMode(gin.TestMode)
	r := gin.New()
	h := &AuthHandler{}
	r.POST("/register", h.Register)

	payload := `{
		"full_name": "",
		"father_name": "",
		"mother_name": "",
		"dob": "",
		"mobile_number": "12345",
		"email": "invalid-email",
		"password": "short",
		"country": "India",
		"state": "Manipur",
		"district": "NotAManipurDistrict",
		"address_line1": ""
	}`
	req := httptest.NewRequest(http.MethodPost, "/register", strings.NewReader(payload))
	req.Header.Set("Content-Type", "application/json")
	w := httptest.NewRecorder()
	r.ServeHTTP(w, req)

	if w.Code != http.StatusBadRequest {
		t.Fatalf("expected 400 Bad Request, got %d (%s)", w.Code, w.Body.String())
	}

	var body struct {
		Error  string            `json:"error"`
		Errors map[string]string `json:"errors"`
	}
	if err := json.Unmarshal(w.Body.Bytes(), &body); err != nil {
		t.Fatalf("json.Unmarshal: %v", err)
	}
	for _, field := range []string{
		"full_name", "father_name", "mother_name", "dob", "mobile_number",
		"email", "password", "district", "address_line1",
	} {
		if body.Errors[field] == "" {
			t.Fatalf("expected field error for %q, got errors=%v", field, body.Errors)
		}
	}
}

func TestUpdateProfileValidationFieldErrors(t *testing.T) {
	gin.SetMode(gin.TestMode)
	r := gin.New()
	h := &AuthHandler{}
	r.PUT("/profile", func(c *gin.Context) {
		c.Set("user_id", "550e8400-e29b-41d4-a716-446655440000")
		c.Set("role", "APPLICANT")
		h.UpdateProfile(c)
	})

	payload := `{
		"full_name": "A",
		"father_name": "",
		"mother_name": "",
		"dob": "2099-01-01",
		"email": "bad-email",
		"country": "India",
		"state": "Manipur",
		"district": "Invalid",
		"address_line1": ""
	}`
	req := httptest.NewRequest(http.MethodPut, "/profile", strings.NewReader(payload))
	req.Header.Set("Content-Type", "application/json")
	w := httptest.NewRecorder()
	r.ServeHTTP(w, req)

	if w.Code != http.StatusBadRequest {
		t.Fatalf("expected 400 Bad Request, got %d (%s)", w.Code, w.Body.String())
	}

	var body struct {
		Errors map[string]string `json:"errors"`
	}
	if err := json.Unmarshal(w.Body.Bytes(), &body); err != nil {
		t.Fatalf("json.Unmarshal: %v", err)
	}
	for _, field := range []string{
		"full_name", "father_name", "mother_name", "dob", "email", "district", "address_line1",
	} {
		if body.Errors[field] == "" {
			t.Fatalf("expected field error for %q, got errors=%v", field, body.Errors)
		}
	}
}

func TestValidateApplicantDOBRange(t *testing.T) {
	now := time.Now()
	today := time.Date(now.Year(), now.Month(), now.Day(), 0, 0, 0, 0, time.UTC)

	tooYoung := today.AddDate(-13, 0, 0)
	if msg := validateApplicantDOBRange(tooYoung); msg == "" {
		t.Fatalf("expected error for 13-year-old DOB %s", tooYoung.Format("2006-01-02"))
	}

	minEligible := today.AddDate(-14, 0, 0)
	if msg := validateApplicantDOBRange(minEligible); msg != "" {
		t.Fatalf("expected 14-year-old DOB %s to be valid, got %q", minEligible.Format("2006-01-02"), msg)
	}

	maxEligible := today.AddDate(-45, 0, 0)
	if msg := validateApplicantDOBRange(maxEligible); msg != "" {
		t.Fatalf("expected 45-year-old DOB %s to be valid, got %q", maxEligible.Format("2006-01-02"), msg)
	}

	tooOld := today.AddDate(-46, 0, 0)
	if msg := validateApplicantDOBRange(tooOld); msg == "" {
		t.Fatalf("expected error for 46-year-old DOB %s", tooOld.Format("2006-01-02"))
	}
}

func TestResetPasswordOnsiteValidation(t *testing.T) {
	gin.SetMode(gin.TestMode)
	r := gin.New()
	h := &AuthHandler{}
	r.POST("/auth/reset-password", h.ResetPasswordOnsite)

	cases := []struct {
		name    string
		payload string
	}{
		{"bad mobile", `{"mobile_number":"123","dob":"2000-01-01","father_name":"Ibomcha","new_password":"Password123"}`},
		{"bad dob", `{"mobile_number":"9876543210","dob":"01-01-2000","father_name":"Ibomcha","new_password":"Password123"}`},
		{"missing father", `{"mobile_number":"9876543210","dob":"2000-01-01","father_name":"","new_password":"Password123"}`},
		{"short password", `{"mobile_number":"9876543210","dob":"2000-01-01","father_name":"Ibomcha","new_password":"short"}`},
	}

	for _, tc := range cases {
		req := httptest.NewRequest(http.MethodPost, "/auth/reset-password", strings.NewReader(tc.payload))
		req.Header.Set("Content-Type", "application/json")
		w := httptest.NewRecorder()
		r.ServeHTTP(w, req)
		if w.Code != http.StatusBadRequest {
			t.Fatalf("%s: expected 400 Bad Request, got %d (%s)", tc.name, w.Code, w.Body.String())
		}
	}
}

func TestUploadFileSkynetIntegration(t *testing.T) {
	var gotAuth, gotProject, gotFilename string
	mockSkynet := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		gotAuth = r.Header.Get("Authorization")
		gotProject = r.URL.Query().Get("project")
		_, fh, err := r.FormFile("file")
		if err != nil {
			t.Fatalf("expected multipart 'file' field: %v", err)
		}
		gotFilename = fh.Filename
		w.Header().Set("Content-Type", "application/json")
		_, _ = w.Write([]byte(`{"result":"skynet-999.png","success":true}`))
	}))
	defer mockSkynet.Close()

	gin.SetMode(gin.TestMode)
	r := gin.New()
	h := &ApplicationHandler{
		SkynetUploadURL:   mockSkynet.URL + "/api/v1/upload?project=legacy-project",
		SkynetUploadToken: "test-skynet-token",
	}
	r.POST("/upload", h.UploadFile)

	var body bytes.Buffer
	mw := multipart.NewWriter(&body)
	fw, err := mw.CreateFormFile("file", "sample.png")
	if err != nil {
		t.Fatalf("CreateFormFile: %v", err)
	}
	// Valid 1x1 PNG header + bytes
	_, _ = fw.Write([]byte("\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR\x00\x00\x00\x01\x00\x00\x00\x01\x08\x06\x00\x00\x00\x1f\x15c4"))
	_ = mw.Close()

	req := httptest.NewRequest(http.MethodPost, "/upload", &body)
	req.Header.Set("Content-Type", mw.FormDataContentType())
	w := httptest.NewRecorder()
	r.ServeHTTP(w, req)

	if w.Code != http.StatusOK {
		t.Fatalf("expected 200 OK, got %d (%s)", w.Code, w.Body.String())
	}
	if gotAuth != "test-skynet-token" || gotProject != "handloom-project" || gotFilename != "sample.png" {
		t.Fatalf("unexpected Skynet request: auth=%q project=%q filename=%q", gotAuth, gotProject, gotFilename)
	}

	var resp map[string]any
	if err := json.Unmarshal(w.Body.Bytes(), &resp); err != nil {
		t.Fatalf("json.Unmarshal: %v", err)
	}
	if resp["url"] != "/uploads/skynet-999.png" {
		t.Fatalf("expected url /uploads/skynet-999.png, got %v", resp["url"])
	}
}

func TestServeUploadedFileUsesSkynet(t *testing.T) {
	mockSkynet := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path != "/handloom-project/skynet999.png" || r.Header.Get("Authorization") != "test-skynet-token" {
			http.NotFound(w, r)
			return
		}
		w.Header().Set("Content-Type", "image/png")
		_, _ = w.Write([]byte("PNGDATA"))
	}))
	defer mockSkynet.Close()

	gin.SetMode(gin.TestMode)
	r := gin.New()
	h := &ApplicationHandler{
		SkynetUploadURL:   mockSkynet.URL + "/api/v1/upload?project=handloom-project",
		SkynetUploadToken: "test-skynet-token",
	}
	r.GET("/uploads/:filename", func(c *gin.Context) {
		c.Set("user_id", "admin-1")
		c.Set("role", "SUPER_ADMIN")
		h.ServeUploadedFile(c)
	})

	req := httptest.NewRequest(http.MethodGet, "/uploads/skynet999.png", nil)
	w := httptest.NewRecorder()
	r.ServeHTTP(w, req)

	if w.Code != http.StatusOK {
		t.Fatalf("expected 200 OK, got %d (%s)", w.Code, w.Body.String())
	}
	if w.Body.String() != "PNGDATA" {
		t.Fatalf("expected PNGDATA, got %q", w.Body.String())
	}
}

func TestServeUploadedFileHandlesMissingAndUnavailableSkynet(t *testing.T) {
	remote := httptest.NewServer(http.NotFoundHandler())
	h := &ApplicationHandler{
		SkynetUploadURL:   remote.URL + "/api/v1/upload?project=handloom-project",
		SkynetUploadToken: "test-skynet-token",
	}
	request := func(handler *ApplicationHandler) *httptest.ResponseRecorder {
		r := gin.New()
		r.GET("/uploads/:filename", func(c *gin.Context) {
			c.Set("user_id", "admin-1")
			c.Set("role", "SUPER_ADMIN")
			handler.ServeUploadedFile(c)
		})
		w := httptest.NewRecorder()
		r.ServeHTTP(w, httptest.NewRequest(http.MethodGet, "/uploads/missing.png", nil))
		return w
	}
	missing := request(h)
	if missing.Code != http.StatusNotFound {
		t.Fatalf("expected 404 for missing Skynet file, got %d", missing.Code)
	}
	remote.Close()
	unavailable := request(h)
	if unavailable.Code != http.StatusBadGateway {
		t.Fatalf("expected 502 when Skynet is unavailable, got %d", unavailable.Code)
	}
}

func TestGetCandidateDetailPermissionCheck(t *testing.T) {
	gin.SetMode(gin.TestMode)
	r := gin.New()
	h := &AdminHandler{}
	r.GET("/admin/candidates/:id", func(c *gin.Context) {
		c.Set("user_id", "cand-1")
		c.Set("role", "APPLICANT")
		h.GetCandidateDetail(c)
	})

	req := httptest.NewRequest(http.MethodGet, "/admin/candidates/cand-1", nil)
	w := httptest.NewRecorder()
	r.ServeHTTP(w, req)

	if w.Code != http.StatusForbidden {
		t.Fatalf("expected 403 Forbidden for non-admin role, got %d (%s)", w.Code, w.Body.String())
	}
}

func TestValidateMandatoryGovIDAndBank(t *testing.T) {
	validBase := func() SubmitApplicationPayload {
		return SubmitApplicationPayload{
			GovIDType:      "Aadhaar",
			GovIDLast4:     "4321",
			BankHolderName: "Bina Devi",
			BankNameBranch: "SBI Imphal Main Branch",
			AccountNumber:  "998877665544",
			IFSCCode:       "sbin0000123",
		}
	}

	okPayload := validBase()
	if msg := validateMandatoryGovIDAndBank(&okPayload); msg != "" {
		t.Fatalf("expected valid payload to pass, got %q", msg)
	}
	if okPayload.IFSCCode != "SBIN0000123" {
		t.Fatalf("expected IFSC uppercased, got %q", okPayload.IFSCCode)
	}

	badCases := []struct {
		name   string
		mutate func(*SubmitApplicationPayload)
	}{
		{"missing gov_id_type", func(p *SubmitApplicationPayload) { p.GovIDType = "" }},
		{"invalid gov_id_type", func(p *SubmitApplicationPayload) { p.GovIDType = "Passport" }},
		{"missing gov_id_last4", func(p *SubmitApplicationPayload) { p.GovIDLast4 = "" }},
		{"short gov_id_last4", func(p *SubmitApplicationPayload) { p.GovIDLast4 = "12" }},
		{"missing bank_holder", func(p *SubmitApplicationPayload) { p.BankHolderName = "" }},
		{"missing bank_branch", func(p *SubmitApplicationPayload) { p.BankNameBranch = " " }},
		{"short account_number", func(p *SubmitApplicationPayload) { p.AccountNumber = "1234" }},
		{"non-digit account_number", func(p *SubmitApplicationPayload) { p.AccountNumber = "1234ABCD56" }},
		{"missing ifsc", func(p *SubmitApplicationPayload) { p.IFSCCode = "" }},
		{"invalid ifsc", func(p *SubmitApplicationPayload) { p.IFSCCode = "BADIFSC" }},
	}

	for _, tc := range badCases {
		p := validBase()
		tc.mutate(&p)
		if msg := validateMandatoryGovIDAndBank(&p); msg == "" {
			t.Fatalf("expected error for %s, got empty message", tc.name)
		}
	}
}
