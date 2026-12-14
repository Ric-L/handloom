package handlers

import (
	"archive/zip"
	"bytes"
	"context"
	"encoding/binary"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"io"
	"net"
	"net/http"
	"net/http/httptest"
	"net/url"
	"runtime/debug"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
	"handloom-portal/internal/audit"
	"handloom-portal/internal/middleware"
	"handloom-portal/internal/session"
	"handloom-portal/internal/skynet"
)

func assertDBLayerPanic(t *testing.T, recovered any) {
	t.Helper()
	if recovered == nil {
		t.Fatalf("expected nil-DB query panic after validation succeeded, but handler returned without reaching DB")
	}
	stack := string(debug.Stack())
	if !strings.Contains(stack, "pgxpool") && !strings.Contains(stack, "Query") {
		t.Fatalf("unexpected non-DB panic %v:\n%s", recovered, stack)
	}
}

func TestAcceptance_SessionIdleTimeout30Minutes(t *testing.T) {
	if session.IdleTimeout != 30*time.Minute {
		t.Fatalf("expected 30m idle timeout, got %v", session.IdleTimeout)
	}
	if int(session.IdleTimeout.Seconds()) != 1800 {
		t.Fatalf("expected 1800 seconds, got %d", int(session.IdleTimeout.Seconds()))
	}
	if !strings.Contains(session.ErrSessionIdleTimeout.Error(), "30 minutes") {
		t.Fatalf("expected ErrSessionIdleTimeout to mention 30 minutes, got %q", session.ErrSessionIdleTimeout.Error())
	}

	if rem := session.RemainingIdleSeconds(time.Now().Add(-25 * time.Minute)); rem <= 0 || rem > 300 {
		t.Fatalf("expected ~300s remaining after 25m idle, got %d", rem)
	}
	if rem := session.RemainingIdleSeconds(time.Now().Add(-31 * time.Minute)); rem != 0 {
		t.Fatalf("expected 0s remaining after 31m idle, got %d", rem)
	}

	gin.SetMode(gin.TestMode)
	h := &AuthHandler{}

	t.Run("SessionStatus reports 1800s idle_timeout and active state", func(t *testing.T) {
		r := gin.New()
		r.GET("/session-status-active", func(c *gin.Context) {
			c.Set("last_activity", time.Now().Add(-5*time.Minute))
			h.SessionStatus(c)
		})
		r.GET("/session-status-expired", func(c *gin.Context) {
			c.Set("last_activity", time.Now().Add(-31*time.Minute))
			h.SessionStatus(c)
		})

		wActive := httptest.NewRecorder()
		r.ServeHTTP(wActive, httptest.NewRequest(http.MethodGet, "/session-status-active", nil))
		if wActive.Code != http.StatusOK {
			t.Fatalf("expected 200, got %d", wActive.Code)
		}
		var bodyActive map[string]any
		if err := json.Unmarshal(wActive.Body.Bytes(), &bodyActive); err != nil {
			t.Fatalf("unmarshal: %v", err)
		}
		if bodyActive["active"] != true || int(bodyActive["idle_timeout"].(float64)) != 1800 {
			t.Fatalf("unexpected active session-status payload: %v", bodyActive)
		}

		wExpired := httptest.NewRecorder()
		r.ServeHTTP(wExpired, httptest.NewRequest(http.MethodGet, "/session-status-expired", nil))
		if wExpired.Code != http.StatusOK {
			t.Fatalf("expected 200, got %d", wExpired.Code)
		}
		var bodyExpired map[string]any
		if err := json.Unmarshal(wExpired.Body.Bytes(), &bodyExpired); err != nil {
			t.Fatalf("unmarshal: %v", err)
		}
		if bodyExpired["active"] != false || int(bodyExpired["remaining_seconds"].(float64)) != 0 || int(bodyExpired["idle_timeout"].(float64)) != 1800 {
			t.Fatalf("unexpected expired session-status payload: %v", bodyExpired)
		}
	})

	t.Run("Auth middleware rejects unauthenticated and invalid tokens", func(t *testing.T) {
		r := gin.New()
		r.GET("/protected", middleware.Auth("test-secret", nil), func(c *gin.Context) {
			c.Status(http.StatusOK)
		})

		wNoAuth := httptest.NewRecorder()
		r.ServeHTTP(wNoAuth, httptest.NewRequest(http.MethodGet, "/protected", nil))
		if wNoAuth.Code != http.StatusUnauthorized {
			t.Fatalf("expected 401 without token, got %d", wNoAuth.Code)
		}

		reqBad := httptest.NewRequest(http.MethodGet, "/protected", nil)
		reqBad.Header.Set("Authorization", "Bearer malformed.jwt.token")
		wBad := httptest.NewRecorder()
		r.ServeHTTP(wBad, reqBad)
		if wBad.Code != http.StatusUnauthorized {
			t.Fatalf("expected 401 for malformed token, got %d", wBad.Code)
		}
	})
}

func TestAcceptance_AuthRegisterAndProfileOptionalEmailFatherOnlyNoMother(t *testing.T) {
	gin.SetMode(gin.TestMode)
	h := &AuthHandler{}

	t.Run("Register allows empty email and omitted mother_name while requiring father_name", func(t *testing.T) {
		r := gin.New()
		r.POST("/register", h.Register)

		// 1. Missing father_name must fail with 400 and errors["father_name"]
		missingFather := `{
			"full_name": "Bina Devi",
			"father_name": "",
			"dob": "2000-05-12",
			"mobile_number": "9876543210",
			"password": "Password123!",
			"country": "India",
			"state": "Manipur",
			"district": "Imphal West",
			"address_line1": "Paona Bazar"
		}`
		req := httptest.NewRequest(http.MethodPost, "/register", strings.NewReader(missingFather))
		req.Header.Set("Content-Type", "application/json")
		w := httptest.NewRecorder()
		r.ServeHTTP(w, req)
		if w.Code != http.StatusBadRequest {
			t.Fatalf("expected 400 when father_name missing, got %d (%s)", w.Code, w.Body.String())
		}
		var errResp struct {
			Error  string            `json:"error"`
			Errors map[string]string `json:"errors"`
		}
		_ = json.Unmarshal(w.Body.Bytes(), &errResp)
		if errResp.Errors["father_name"] == "" {
			t.Fatalf("expected errors[father_name], got %v", errResp.Errors)
		}
		if errResp.Errors["email"] != "" || errResp.Errors["mother_name"] != "" {
			t.Fatalf("expected no errors for empty email or omitted mother_name, got %v", errResp.Errors)
		}

		// 2. Valid registration without email and without mother_name passes all input validation
		validNoEmailNoMother := `{
			"full_name": "Bina Devi",
			"father_name": "Tomba Singh",
			"dob": "2000-05-12",
			"mobile_number": "9876543210",
			"email": "",
			"password": "Password123!",
			"country": "India",
			"state": "Manipur",
			"district": "Imphal West",
			"sub_division": "Lamphel",
			"village": "Uripok",
			"address_line1": "Paona Bazar"
		}`
		wValid := httptest.NewRecorder()
		func() {
			defer func() { assertDBLayerPanic(t, recover()) }() // nil DB reached only after all validation succeeds
			reqValid := httptest.NewRequest(http.MethodPost, "/register", strings.NewReader(validNoEmailNoMother))
			reqValid.Header.Set("Content-Type", "application/json")
			r.ServeHTTP(wValid, reqValid)
		}()
		if wValid.Code == http.StatusBadRequest {
			t.Fatalf("expected optional email & omitted mother_name to pass validation, got 400: %s", wValid.Body.String())
		}
	})

	t.Run("UpdateProfile allows empty email and omitted mother_name while requiring father_name", func(t *testing.T) {
		r := gin.New()
		r.PUT("/profile", func(c *gin.Context) {
			c.Set("user_id", "550e8400-e29b-41d4-a716-446655440000")
			c.Set("role", "APPLICANT")
			h.UpdateProfile(c)
		})

		missingFather := `{
			"full_name": "Bina Devi",
			"father_name": " ",
			"dob": "2000-05-12",
			"email": "",
			"country": "India",
			"state": "Manipur",
			"district": "Imphal West",
			"address_line1": "Paona Bazar"
		}`
		req := httptest.NewRequest(http.MethodPut, "/profile", strings.NewReader(missingFather))
		req.Header.Set("Content-Type", "application/json")
		w := httptest.NewRecorder()
		r.ServeHTTP(w, req)
		if w.Code != http.StatusBadRequest {
			t.Fatalf("expected 400, got %d", w.Code)
		}
		var errResp struct {
			Errors map[string]string `json:"errors"`
		}
		_ = json.Unmarshal(w.Body.Bytes(), &errResp)
		if errResp.Errors["father_name"] == "" {
			t.Fatalf("expected father_name error, got %v", errResp.Errors)
		}
		if errResp.Errors["email"] != "" || errResp.Errors["mother_name"] != "" {
			t.Fatalf("expected empty email & omitted mother_name to be valid, got %v", errResp.Errors)
		}

		validProfile := `{
			"full_name": "Bina Devi",
			"father_name": "Tomba Singh",
			"dob": "2000-05-12",
			"email": "",
			"country": "India",
			"state": "Manipur",
			"district": "Thoubal",
			"sub_division": "Lilong",
			"village": "Haoreibi",
			"address_line1": "Main Road"
		}`
		wValid := httptest.NewRecorder()
		func() {
			defer func() { assertDBLayerPanic(t, recover()) }()
			reqValid := httptest.NewRequest(http.MethodPut, "/profile", strings.NewReader(validProfile))
			reqValid.Header.Set("Content-Type", "application/json")
			r.ServeHTTP(wValid, reqValid)
		}()
		if wValid.Code == http.StatusBadRequest {
			t.Fatalf("expected valid profile update without email/mother_name to pass validation, got 400: %s", wValid.Body.String())
		}
	})
}

func TestAcceptance_ApplicationSubmitValidationAndAadhaarOnly(t *testing.T) {
	gin.SetMode(gin.TestMode)
	r := gin.New()
	h := &ApplicationHandler{}
	r.POST("/applications", func(c *gin.Context) {
		c.Set("user_id", "550e8400-e29b-41d4-a716-446655440000")
		c.Set("role", "APPLICANT")
		h.Submit(c)
	})

	validPayload := func() map[string]any {
		return map[string]any{
			"category_id":                 1,
			"preferred_training_district": "Imphal West",
			"full_name":                   "Sanathoi Devi",
			"guardian_name":               "Tomba Singh",
			"dob":                         "2000-05-12",
			"gender":                      "FEMALE",
			"social_category":             "ST",
			"district":                    "Imphal West",
			"sub_division":                "Lamphel",
			"village":                     "Uripok",
			"address_full":                "Uripok Achom Leikai, Imphal West",
			"highest_qual":                "CLASS_XII",
			"gov_id_type":                 "Aadhaar",
			"gov_id_last4":                "4321",
			"bank_holder_name":            "Sanathoi Devi",
			"bank_name_branch":            "SBI Imphal Main",
			"account_number":              "998877665544",
			"ifsc_code":                   "SBIN0000123",
			"documents": map[string]string{
				"id_proof": "/uploads/aadhaar-only-123.pdf",
			},
		}
	}

	t.Run("Structured field/errors returned for every missing or invalid required field", func(t *testing.T) {
		now := time.Now()
		tooYoung := now.AddDate(-12, 0, 0).Format("2006-01-02")
		tooOld := now.AddDate(-47, 0, 0).Format("2006-01-02")

		cases := []struct {
			name          string
			mutate        func(map[string]any)
			expectedField string
		}{
			{"missing category_id", func(m map[string]any) { delete(m, "category_id") }, "category_id"},
			{"missing preferred_training_district", func(m map[string]any) { delete(m, "preferred_training_district") }, "preferred_training_district"},
			{"invalid preferred_training_district", func(m map[string]any) { m["preferred_training_district"] = "Guwahati" }, "preferred_training_district"},
			{"omitted full_name (no binding short-circuit)", func(m map[string]any) { delete(m, "full_name") }, "full_name"},
			{"omitted guardian_name and father_name", func(m map[string]any) { delete(m, "guardian_name") }, "guardian_name"},
			{"missing dob", func(m map[string]any) { delete(m, "dob") }, "dob"},
			{"bad dob format", func(m map[string]any) { m["dob"] = "12-05-2000" }, "dob"},
			{"underage dob", func(m map[string]any) { m["dob"] = tooYoung }, "dob"},
			{"overage dob", func(m map[string]any) { m["dob"] = tooOld }, "dob"},
			{"invalid gender", func(m map[string]any) { m["gender"] = "UNKNOWN" }, "gender"},
			{"ineligible GENERAL social_category", func(m map[string]any) { m["social_category"] = "GENERAL" }, "social_category"},
			{"invalid alt_mobile", func(m map[string]any) { m["alt_mobile"] = "12345" }, "alt_mobile"},
			{"invalid email when supplied", func(m map[string]any) { m["email"] = "bad@@email" }, "email"},
			{"invalid residential district", func(m map[string]any) { m["district"] = "Nowhere" }, "district"},
			{"omitted address_full (no binding short-circuit)", func(m map[string]any) { delete(m, "address_full") }, "address_full"},
			{"omitted highest_qual (no binding short-circuit)", func(m map[string]any) { delete(m, "highest_qual") }, "highest_qual"},
			{"empty gov_id_type", func(m map[string]any) { m["gov_id_type"] = "" }, "gov_id_type"},
			{"non-aadhaar PAN", func(m map[string]any) { m["gov_id_type"] = "PAN" }, "gov_id_type"},
			{"non-aadhaar Voter ID", func(m map[string]any) { m["gov_id_type"] = "Voter ID" }, "gov_id_type"},
			{"missing gov_id_last4", func(m map[string]any) { m["gov_id_last4"] = "" }, "gov_id_last4"},
			{"short gov_id_last4", func(m map[string]any) { m["gov_id_last4"] = "12" }, "gov_id_last4"},
			{"missing bank_holder_name", func(m map[string]any) { m["bank_holder_name"] = "" }, "bank_holder_name"},
			{"missing bank_name_branch", func(m map[string]any) { m["bank_name_branch"] = "" }, "bank_name_branch"},
			{"invalid account_number", func(m map[string]any) { m["account_number"] = "123" }, "account_number"},
			{"invalid ifsc_code", func(m map[string]any) { m["ifsc_code"] = "BADIFSC" }, "ifsc_code"},
			{
				"missing id_proof even when other docs provided",
				func(m map[string]any) {
					m["documents"] = map[string]string{
						"photograph":               "/uploads/photo.png",
						"address_proof":            "/uploads/addr.pdf",
						"edu_cert":                 "/uploads/edu.pdf",
						"category_disability_cert": "/uploads/caste.pdf",
					}
				},
				"id_proof",
			},
			{
				"unsafe xss url in optional document",
				func(m map[string]any) {
					m["documents"] = map[string]string{
						"id_proof":   "/uploads/aadhaar.pdf",
						"photograph": "javascript:alert(1)",
					}
				},
				"photograph",
			},
		}

		for _, tc := range cases {
			p := validPayload()
			tc.mutate(p)
			raw, _ := json.Marshal(p)
			req := httptest.NewRequest(http.MethodPost, "/applications", bytes.NewReader(raw))
			req.Header.Set("Content-Type", "application/json")
			w := httptest.NewRecorder()
			r.ServeHTTP(w, req)

			if w.Code != http.StatusBadRequest {
				t.Fatalf("%s: expected 400, got %d (%s)", tc.name, w.Code, w.Body.String())
			}
			var resp struct {
				Error  string            `json:"error"`
				Field  string            `json:"field"`
				Errors map[string]string `json:"errors"`
			}
			if err := json.Unmarshal(w.Body.Bytes(), &resp); err != nil {
				t.Fatalf("%s: unmarshal: %v", tc.name, err)
			}
			if resp.Error == "" || resp.Field != tc.expectedField || resp.Errors[tc.expectedField] == "" {
				t.Fatalf("%s: expected field=%q and non-empty error/errors, got error=%q field=%q errors=%v",
					tc.name, tc.expectedField, resp.Error, resp.Field, resp.Errors)
			}
		}
	})

	t.Run("Valid Aadhaar-only submission without email, mother_name, or non-Aadhaar docs passes validation", func(t *testing.T) {
		p := validPayload()
		delete(p, "guardian_name")
		p["father_name"] = "Tomba Singh" // fallback to guardian_name
		p["email"] = ""
		p["preferred_training_district"] = "  thoubal " // case-insensitive Manipur district

		raw, _ := json.Marshal(p)
		w := httptest.NewRecorder()
		func() {
			defer func() { assertDBLayerPanic(t, recover()) }() // nil DB reached only after all validation succeeds
			req := httptest.NewRequest(http.MethodPost, "/applications", bytes.NewReader(raw))
			req.Header.Set("Content-Type", "application/json")
			r.ServeHTTP(w, req)
		}()
		if w.Code == http.StatusBadRequest {
			t.Fatalf("expected Aadhaar-only + optional-email + father_name submission to pass validation, got 400: %s", w.Body.String())
		}
	})
}

func TestAcceptance_ServeUploadedFileDownloadHeaderAndSecurity(t *testing.T) {
	mockSkynet := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path != "/handloom-project/aadhaar_scan.pdf" {
			http.NotFound(w, r)
			return
		}
		w.Header().Set("Content-Type", "application/pdf")
		_, _ = w.Write([]byte("%PDF-1.4\nTEST"))
	}))
	defer mockSkynet.Close()

	gin.SetMode(gin.TestMode)
	r := gin.New()
	h := &ApplicationHandler{
		SkynetUploadURL:   mockSkynet.URL + "/api/v1/upload?project=handloom-project",
		SkynetUploadToken: "test-token",
	}
	r.GET("/uploads/:filename", func(c *gin.Context) {
		c.Set("user_id", "admin-1")
		c.Set("role", "REVIEWER_ADMIN")
		h.ServeUploadedFile(c)
	})

	cases := []struct {
		target     string
		wantCode   int
		wantPrefix string
	}{
		{"/uploads/aadhaar_scan.pdf", http.StatusOK, `inline; filename="aadhaar_scan.pdf"`},
		{"/uploads/aadhaar_scan.pdf?download=0", http.StatusOK, `inline; filename="aadhaar_scan.pdf"`},
		{"/uploads/aadhaar_scan.pdf?download=1", http.StatusOK, `attachment; filename="aadhaar_scan.pdf"`},
		{"/uploads/aadhaar_scan.pdf?download=true", http.StatusOK, `attachment; filename="aadhaar_scan.pdf"`},
		{"/uploads/bad..file!.exe", http.StatusBadRequest, ""},
	}

	for _, tc := range cases {
		w := httptest.NewRecorder()
		r.ServeHTTP(w, httptest.NewRequest(http.MethodGet, tc.target, nil))
		if w.Code != tc.wantCode {
			t.Fatalf("%s: expected status %d, got %d (%s)", tc.target, tc.wantCode, w.Code, w.Body.String())
		}
		if tc.wantPrefix != "" {
			if disp := w.Header().Get("Content-Disposition"); disp != tc.wantPrefix {
				t.Fatalf("%s: expected Content-Disposition %q, got %q", tc.target, tc.wantPrefix, disp)
			}
			if w.Header().Get("X-Content-Type-Options") != "nosniff" {
				t.Fatalf("%s: expected X-Content-Type-Options: nosniff", tc.target)
			}
			if w.Header().Get("Cache-Control") != "private, no-store" {
				t.Fatalf("%s: expected Cache-Control: private, no-store", tc.target)
			}
		}
	}
}

func TestAcceptance_ApplicationDocumentsZipEdgeCases(t *testing.T) {
	gin.SetMode(gin.TestMode)

	t.Run("Handler guards: non-admin 403, invalid UUID 400, missing Skynet token 503", func(t *testing.T) {
		h := &AdminHandler{}
		r := gin.New()
		r.GET("/admin/applications/:id/documents/zip", func(c *gin.Context) {
			if role := c.GetHeader("X-Test-Role"); role != "" {
				c.Set("user_id", "user-1")
				c.Set("role", role)
			}
			h.GetApplicationDocumentsZip(c)
		})

		// Non-admin -> 403
		req403 := httptest.NewRequest(http.MethodGet, "/admin/applications/550e8400-e29b-41d4-a716-446655440000/documents/zip", nil)
		req403.Header.Set("X-Test-Role", "APPLICANT")
		w403 := httptest.NewRecorder()
		r.ServeHTTP(w403, req403)
		if w403.Code != http.StatusForbidden {
			t.Fatalf("expected 403 for APPLICANT, got %d", w403.Code)
		}

		// Invalid UUID -> 400
		req400 := httptest.NewRequest(http.MethodGet, "/admin/applications/not-a-uuid/documents/zip", nil)
		req400.Header.Set("X-Test-Role", "SUPER_ADMIN")
		w400 := httptest.NewRecorder()
		r.ServeHTTP(w400, req400)
		if w400.Code != http.StatusBadRequest {
			t.Fatalf("expected 400 for invalid UUID, got %d", w400.Code)
		}

		// Missing Skynet token -> 503
		req503 := httptest.NewRequest(http.MethodGet, "/admin/applications/550e8400-e29b-41d4-a716-446655440000/documents/zip", nil)
		req503.Header.Set("X-Test-Role", "SUPER_ADMIN")
		w503 := httptest.NewRecorder()
		r.ServeHTTP(w503, req503)
		if w503.Code != http.StatusServiceUnavailable {
			t.Fatalf("expected 503 when Skynet unconfigured, got %d", w503.Code)
		}
	})

	t.Run("ZIP builder edge cases: empty docs, all invalid, slash in regNo, partial SKIPPED_FILES.txt, all 404, all 502", func(t *testing.T) {
		mockSkynet := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			switch r.URL.Path {
			case "/handloom-project/id_card.pdf":
				_, _ = w.Write([]byte("%PDF-1.4\nID"))
			case "/handloom-project/photo.png":
				_, _ = w.Write([]byte("PNG"))
			case "/handloom-project/missing.pdf":
				http.NotFound(w, r)
			case "/handloom-project/upstream_fail.pdf":
				http.Error(w, "bad gateway", http.StatusBadGateway)
			default:
				http.NotFound(w, r)
			}
		}))
		defer mockSkynet.Close()

		client := skynet.New(mockSkynet.URL+"/api/v1/upload?project=handloom-project", "token")

		// 1. Empty docs or only metadata key -> 404
		_, _, _, _, codeEmpty, _ := buildApplicationDocumentsZip(context.Background(), client, "HND/2026/01", "app-1", map[string]string{
			"other_doc_label": "Craft Certificate",
			"photograph":      "   ",
		})
		if codeEmpty != http.StatusNotFound {
			t.Fatalf("expected 404 when no files present, got %d", codeEmpty)
		}

		// 2. All invalid filenames -> 404
		_, _, _, _, codeInvalid, _ := buildApplicationDocumentsZip(context.Background(), client, "HND-1", "app-1", map[string]string{
			"id_proof": "/uploads/bad file name!.exe",
		})
		if codeInvalid != http.StatusNotFound {
			t.Fatalf("expected 404 when all filenames fail regex, got %d", codeInvalid)
		}

		// 3. Full success with slash sanitization in regNo and other_doc_label ignored
		zipFull, nameFull, incFull, skipFull, codeFull, _ := buildApplicationDocumentsZip(context.Background(), client, "HND/2026/01", "app-1", map[string]string{
			"id_proof":        "/uploads/id_card.pdf",
			"photograph":      "/uploads/photo.png",
			"other_doc_label": "Ignored Metadata",
		})
		if codeFull != http.StatusOK || nameFull != "documents_HND_2026_01.zip" || incFull != 2 || skipFull != 0 {
			t.Fatalf("unexpected full zip result: code=%d name=%q inc=%d skip=%d", codeFull, nameFull, incFull, skipFull)
		}
		zrFull, err := zip.NewReader(bytes.NewReader(zipFull), int64(len(zipFull)))
		if err != nil {
			t.Fatalf("zip.NewReader: %v", err)
		}
		if len(zrFull.File) != 2 {
			t.Fatalf("expected exactly 2 entries (no SKIPPED_FILES.txt), got %d", len(zrFull.File))
		}

		// 4. Partial success writes SKIPPED_FILES.txt
		zipPartial, _, incP, skipP, codeP, _ := buildApplicationDocumentsZip(context.Background(), client, "HND-2026-02", "app-2", map[string]string{
			"id_proof":   "/uploads/id_card.pdf",
			"edu_cert":   "/uploads/missing.pdf",
			"other_doc":  "/uploads/upstream_fail.pdf",
			"photograph": "/uploads/illegal name.png",
		})
		if codeP != http.StatusOK || incP != 1 || skipP != 3 {
			t.Fatalf("unexpected partial zip result: code=%d inc=%d skip=%d", codeP, incP, skipP)
		}
		zrP, err := zip.NewReader(bytes.NewReader(zipPartial), int64(len(zipPartial)))
		if err != nil {
			t.Fatalf("zip.NewReader: %v", err)
		}
		files := map[string]string{}
		for _, f := range zrP.File {
			rc, _ := f.Open()
			b, _ := io.ReadAll(rc)
			_ = rc.Close()
			files[f.Name] = string(b)
		}
		if files["HND-2026-02_id_proof.pdf"] != "%PDF-1.4\nID" {
			t.Fatalf("missing valid id_proof entry: %v", files)
		}
		manifest := files["SKIPPED_FILES.txt"]
		if !strings.Contains(manifest, "missing.pdf") || !strings.Contains(manifest, "upstream_fail.pdf") || !strings.Contains(manifest, "illegal name.png") {
			t.Fatalf("expected SKIPPED_FILES.txt to list all 3 skipped items, got %q", manifest)
		}

		// 5. All 404 -> 404; All 502 -> 502
		_, _, _, _, code404, _ := buildApplicationDocumentsZip(context.Background(), client, "HND-3", "app-3", map[string]string{
			"id_proof": "/uploads/missing.pdf",
		})
		if code404 != http.StatusNotFound {
			t.Fatalf("expected 404, got %d", code404)
		}

		_, _, _, _, code502, _ := buildApplicationDocumentsZip(context.Background(), client, "HND-4", "app-4", map[string]string{
			"id_proof": "/uploads/upstream_fail.pdf",
		})
		if code502 != http.StatusBadGateway {
			t.Fatalf("expected 502, got %d", code502)
		}
	})
}

func TestAcceptance_FilterBuildersAllCombinedSubDivisionVillage(t *testing.T) {
	gin.SetMode(gin.TestMode)

	newCtx := func(rawURL string) *gin.Context {
		w := httptest.NewRecorder()
		c, _ := gin.CreateTestContext(w)
		c.Request = httptest.NewRequest(http.MethodGet, rawURL, nil)
		return c
	}

	t.Run("buildApplicationFilterWhere handles status=ALL, individual & combined filters", func(t *testing.T) {
		// status=ALL & no filters -> exports all
		whereAll, argsAll, _, errAll := buildApplicationFilterWhere(newCtx("/admin/export/csv?status=ALL"))
		if errAll != "" || strings.Contains(whereAll, "a.status =") || len(argsAll) != 0 {
			t.Fatalf("status=ALL should produce no status constraint or args; got where=%q args=%v err=%q", whereAll, argsAll, errAll)
		}

		// sub_division alone
		whereSub, argsSub, _, errSub := buildApplicationFilterWhere(newCtx("/admin/applications?sub_division=Lamphel"))
		if errSub != "" || !strings.Contains(whereSub, "a.sub_division") || len(argsSub) != 1 || argsSub[0] != "%Lamphel%" {
			t.Fatalf("unexpected sub_division filter: where=%q args=%v err=%q", whereSub, argsSub, errSub)
		}

		// village alone
		whereVil, argsVil, _, errVil := buildApplicationFilterWhere(newCtx("/admin/applications?village=Uripok"))
		if errVil != "" || !strings.Contains(whereVil, "a.village") || len(argsVil) != 1 || argsVil[0] != "%Uripok%" {
			t.Fatalf("unexpected village filter: where=%q args=%v err=%q", whereVil, argsVil, errVil)
		}

		// Combined filters including search alias and preferred_training_district
		q := url.Values{}
		q.Set("status", "REJECTED")
		q.Set("category_id", "4")
		q.Set("district", "Imphal West")
		q.Set("sub_division", "Lamphel")
		q.Set("village", "Uripok")
		q.Set("social_category", "OBC")
		q.Set("preferred_training_district", "Thoubal")
		q.Set("search", "Bina")
		whereComb, argsComb, nextIdx, errComb := buildApplicationFilterWhere(newCtx("/admin/export/csv?" + q.Encode()))
		if errComb != "" {
			t.Fatalf("unexpected combined filter error: %s", errComb)
		}
		if len(argsComb) != 8 || nextIdx != 9 {
			t.Fatalf("expected 8 parameterized args and nextIdx=9, got len=%d nextIdx=%d args=%v", len(argsComb), nextIdx, argsComb)
		}
		for _, fragment := range []string{
			"a.category_id =",
			"a.status =",
			"a.district",
			"a.sub_division",
			"a.village",
			"a.social_category =",
			"a.preferred_training_district",
			"a.registration_no ILIKE",
		} {
			if !strings.Contains(whereComb, fragment) {
				t.Fatalf("combined where missing %q: %s", fragment, whereComb)
			}
		}

		// Invalid status
		_, _, _, errInvalid := buildApplicationFilterWhere(newCtx("/admin/applications?status=BOGUS"))
		if errInvalid == "" {
			t.Fatalf("expected error on invalid status")
		}
	})

	t.Run("buildCandidateFilterQuery handles status=ALL, sub_division, village, EXISTS and combined filters", func(t *testing.T) {
		whereAll, argsAll, errAll := buildCandidateFilterQuery(newCtx("/admin/candidates?status=ALL"))
		if errAll != "" || strings.Contains(whereAll, "latest_status") || len(argsAll) != 0 {
			t.Fatalf("status=ALL should not constrain latest_status; got where=%q args=%v err=%q", whereAll, argsAll, errAll)
		}

		q := url.Values{}
		q.Set("status", "APPROVED")
		q.Set("district", "Bishnupur")
		q.Set("sub_division", "Moirang")
		q.Set("village", "Kwakta")
		q.Set("social_category", "ST")
		q.Set("has_applications", "true")
		q.Set("search", "Sanathoi")
		q.Set("date_from", "2026-01-01")
		q.Set("date_to", "2026-12-31")

		whereCand, argsCand, errCand := buildCandidateFilterQuery(newCtx("/admin/candidates/export/csv?" + q.Encode()))
		if errCand != "" {
			t.Fatalf("unexpected candidate filter error: %s", errCand)
		}
		if len(argsCand) != 8 {
			t.Fatalf("expected 8 args, got %d (%v)", len(argsCand), argsCand)
		}
		for _, fragment := range []string{
			"district ILIKE",
			"EXISTS (SELECT 1 FROM applications a2",
			"a2.sub_division",
			"a2.village",
			"application_count > 0",
			"latest_status =",
			"social_category =",
			"created_at >=",
		} {
			if !strings.Contains(whereCand, fragment) {
				t.Fatalf("candidate where missing %q: %s", fragment, whereCand)
			}
		}

		// Invalid date_from / date_to
		if _, _, errDate := buildCandidateFilterQuery(newCtx("/admin/candidates?date_from=not-a-date")); errDate == "" {
			t.Fatalf("expected error on invalid date_from")
		}
		if _, _, errDateTo := buildCandidateFilterQuery(newCtx("/admin/candidates?date_to=2026/01/01")); errDateTo == "" {
			t.Fatalf("expected error on invalid date_to")
		}
	})
}

func TestAcceptance_CSVHeadersSanitizationMaskingAndAdminGuards(t *testing.T) {
	// 1. Formula injection neutralization including leading whitespace before dangerous chars
	formulaCases := []struct {
		in   string
		want string
	}{
		{"", ""},
		{"=1+1", "'=1+1"},
		{"  =CMD()", "'  =CMD()"},
		{"+919876543210", "'+919876543210"},
		{"-100", "'-100"},
		{"@SUM(A1)", "'@SUM(A1)"},
		{"\t=HYPERLINK(\"http://evil\")", "'\t=HYPERLINK(\"http://evil\")"},
		{"\r=1+1", "'\r=1+1"},
		{"Imphal West", "Imphal West"},
	}
	for _, tc := range formulaCases {
		if got := sanitizeCSVCell(tc.in); got != tc.want {
			t.Fatalf("sanitizeCSVCell(%q) = %q, want %q", tc.in, got, tc.want)
		}
	}

	// 2. Bank account masking never reveals full account number
	acct12 := "998877665544"
	if got := maskAccountNumber(&acct12); got == nil || *got != "•••• •••• 5544" || strings.Contains(*got, "99887766") {
		t.Fatalf("unexpected account masking: %v", got)
	}
	acct4 := "1234"
	if got := maskAccountNumber(&acct4); got == nil || *got != "••••" {
		t.Fatalf("expected 4-digit account masked to ••••, got %v", got)
	}
	if got := maskAccountNumber(nil); got != nil {
		t.Fatalf("expected nil for nil account, got %v", got)
	}

	// 3. ExportCSV & ExportCandidatesCSV & ListApplications enforce RBAC and reject invalid filters cleanly
	gin.SetMode(gin.TestMode)
	h := &AdminHandler{}
	r := gin.New()
	authInject := func(c *gin.Context) {
		c.Set("user_id", "user-1")
		c.Set("role", c.GetHeader("X-Test-Role"))
		c.Next()
	}
	r.GET("/admin/applications", authInject, h.ListApplications)
	r.GET("/admin/export/csv", authInject, h.ExportCSV)
	r.GET("/admin/candidates/export/csv", authInject, h.ExportCandidatesCSV)

	for _, path := range []string{"/admin/applications", "/admin/export/csv", "/admin/candidates/export/csv"} {
		req := httptest.NewRequest(http.MethodGet, path, nil)
		req.Header.Set("X-Test-Role", "APPLICANT")
		w := httptest.NewRecorder()
		r.ServeHTTP(w, req)
		if w.Code != http.StatusForbidden {
			t.Fatalf("%s: expected 403 for APPLICANT, got %d", path, w.Code)
		}
	}

	// Invalid status on ExportCSV as SUPER_ADMIN -> 400 before DB query
	reqBadExport := httptest.NewRequest(http.MethodGet, "/admin/export/csv?status=INVALID", nil)
	reqBadExport.Header.Set("X-Test-Role", "SUPER_ADMIN")
	wBadExport := httptest.NewRecorder()
	r.ServeHTTP(wBadExport, reqBadExport)
	if wBadExport.Code != http.StatusBadRequest {
		t.Fatalf("expected 400 for invalid ExportCSV status, got %d", wBadExport.Code)
	}

	// Invalid date_from on ExportCandidatesCSV as SUPER_ADMIN -> 400 before DB query
	reqBadCandExport := httptest.NewRequest(http.MethodGet, "/admin/candidates/export/csv?date_from=bad-date", nil)
	reqBadCandExport.Header.Set("X-Test-Role", "SUPER_ADMIN")
	wBadCandExport := httptest.NewRecorder()
	r.ServeHTTP(wBadCandExport, reqBadCandExport)
	if wBadCandExport.Code != http.StatusBadRequest {
		t.Fatalf("expected 400 for invalid ExportCandidatesCSV date_from, got %d", wBadCandExport.Code)
	}
}

func TestAcceptance_GetCandidateDetailInvalidUUID(t *testing.T) {
	gin.SetMode(gin.TestMode)
	h := &AdminHandler{}
	r := gin.New()
	r.GET("/admin/candidates/:id", func(c *gin.Context) {
		c.Set("user_id", "550e8400-e29b-41d4-a716-446655440000")
		c.Set("role", "SUPER_ADMIN")
		h.GetCandidateDetail(c)
	})

	for _, badID := range []string{"not-a-uuid", "12345", "cand-1"} {
		req := httptest.NewRequest(http.MethodGet, "/admin/candidates/"+badID, nil)
		w := httptest.NewRecorder()
		r.ServeHTTP(w, req)
		if w.Code != http.StatusBadRequest {
			t.Fatalf("id=%q: expected 400 Bad Request, got %d (%s)", badID, w.Code, w.Body.String())
		}
	}
}

func newFakeSimplePGPoolForUpdateApp(t *testing.T) (*pgxpool.Pool, *[]string, *sync.Mutex) {
	t.Helper()
	ln, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatalf("net.Listen: %v", err)
	}

	var queriesMu sync.Mutex
	var queries []string

	writeMsg := func(conn net.Conn, typ byte, payload []byte) error {
		pkt := make([]byte, 5+len(payload))
		pkt[0] = typ
		binary.BigEndian.PutUint32(pkt[1:5], uint32(4+len(payload)))
		copy(pkt[5:], payload)
		_, err := conn.Write(pkt)
		return err
	}

	writeParam := func(conn net.Conn, k, v string) error {
		return writeMsg(conn, 'S', append(append([]byte(k), 0), append([]byte(v), 0)...))
	}

	serveConn := func(conn net.Conn) {
		defer conn.Close()
		var hdr [8]byte
		if _, err := io.ReadFull(conn, hdr[:]); err != nil {
			return
		}
		firstLen := int(binary.BigEndian.Uint32(hdr[0:4]))
		code := binary.BigEndian.Uint32(hdr[4:8])
		if code == 80877103 { // SSLRequest
			_, _ = conn.Write([]byte{'N'})
			if _, err := io.ReadFull(conn, hdr[:4]); err != nil {
				return
			}
			firstLen = int(binary.BigEndian.Uint32(hdr[0:4]))
			if firstLen > 4 {
				rest := make([]byte, firstLen-4)
				if _, err := io.ReadFull(conn, rest); err != nil {
					return
				}
			}
		} else if firstLen > 8 {
			rest := make([]byte, firstLen-8)
			if _, err := io.ReadFull(conn, rest); err != nil {
				return
			}
		}

		// AuthenticationOk + basic server parameters + ReadyForQuery
		var authPayload [4]byte
		_ = writeMsg(conn, 'R', authPayload[:])
		_ = writeParam(conn, "server_version", "18.0")
		_ = writeParam(conn, "client_encoding", "UTF8")
		_ = writeParam(conn, "standard_conforming_strings", "on")
		_ = writeMsg(conn, 'Z', []byte{'I'})

		for {
			var mHdr [5]byte
			if _, err := io.ReadFull(conn, mHdr[:]); err != nil {
				return
			}
			mType := mHdr[0]
			mLen := int(binary.BigEndian.Uint32(mHdr[1:5]))
			var payload []byte
			if mLen > 4 {
				payload = make([]byte, mLen-4)
				if _, err := io.ReadFull(conn, payload); err != nil {
					return
				}
			}
			if mType == 'X' {
				return
			}
			if mType != 'Q' {
				t.Logf("fake pgwire received non-Q message type=%q len=%d", mType, mLen)
				continue
			}

			sqlText := strings.TrimRight(string(payload), "\x00")
			queriesMu.Lock()
			queries = append(queries, sqlText)
			queriesMu.Unlock()

			switch {
			case strings.Contains(sqlText, "SELECT user_id, status FROM applications"):
				// RowDescription ('T') for user_id (text), status (text)
				var rd bytes.Buffer
				_ = binary.Write(&rd, binary.BigEndian, uint16(2))
				for _, col := range []string{"user_id", "status"} {
					rd.WriteString(col)
					rd.WriteByte(0)
					_ = binary.Write(&rd, binary.BigEndian, uint32(0))  // table OID
					_ = binary.Write(&rd, binary.BigEndian, uint16(0))  // column attr
					_ = binary.Write(&rd, binary.BigEndian, uint32(25)) // text OID
					_ = binary.Write(&rd, binary.BigEndian, int16(-1)) // type size
					_ = binary.Write(&rd, binary.BigEndian, int32(-1)) // type mod
					_ = binary.Write(&rd, binary.BigEndian, uint16(0))  // text format
				}
				_ = writeMsg(conn, 'T', rd.Bytes())

				// DataRow ('D')
				var dr bytes.Buffer
				_ = binary.Write(&dr, binary.BigEndian, uint16(2))
				for _, val := range []string{"550e8400-e29b-41d4-a716-446655440000", "PENDING"} {
					_ = binary.Write(&dr, binary.BigEndian, int32(len(val)))
					dr.WriteString(val)
				}
				_ = writeMsg(conn, 'D', dr.Bytes())
				_ = writeMsg(conn, 'C', []byte("SELECT 1\x00"))
				_ = writeMsg(conn, 'Z', []byte{'I'})
			case strings.Contains(sqlText, "UPDATE applications"):
				_ = writeMsg(conn, 'C', []byte("UPDATE 1\x00"))
				_ = writeMsg(conn, 'Z', []byte{'I'})
			case strings.Contains(sqlText, "INSERT INTO audit_log"):
				_ = writeMsg(conn, 'C', []byte("INSERT 0 1\x00"))
				_ = writeMsg(conn, 'Z', []byte{'I'})
			default:
				_ = writeMsg(conn, 'C', []byte("SELECT 0\x00"))
				_ = writeMsg(conn, 'Z', []byte{'I'})
			}
		}
	}

	go func() {
		for {
			conn, err := ln.Accept()
			if err != nil {
				return
			}
			go serveConn(conn)
		}
	}()

	dsn := fmt.Sprintf("postgres://test:test@%s/handloom?sslmode=disable&default_query_exec_mode=simple_protocol", ln.Addr().String())
	cfg, err := pgxpool.ParseConfig(dsn)
	if err != nil {
		_ = ln.Close()
		t.Fatalf("pgxpool.ParseConfig: %v", err)
	}
	cfg.ConnConfig.DefaultQueryExecMode = pgx.QueryExecModeSimpleProtocol
	pool, err := pgxpool.NewWithConfig(context.Background(), cfg)
	if err != nil {
		_ = ln.Close()
		t.Fatalf("pgxpool.NewWithConfig: %v", err)
	}
	if err := pool.Ping(context.Background()); err != nil {
		pool.Close()
		_ = ln.Close()
		t.Fatalf("fake pgwire ping: %v", err)
	}
	var probeUID, probeStatus string
	if err := pool.QueryRow(context.Background(), `SELECT user_id, status FROM applications WHERE id = $1`, "22222222-2222-4222-8222-222222222222").Scan(&probeUID, &probeStatus); err != nil {
		queriesMu.Lock()
		qs := append([]string(nil), queries...)
		queriesMu.Unlock()
		pool.Close()
		_ = ln.Close()
		t.Fatalf("fake pgwire probe scan failed: %v (queries=%v)", err, qs)
	}

	t.Cleanup(func() {
		pool.Close()
		_ = ln.Close()
	})
	return pool, &queries, &queriesMu
}

func TestAcceptance_UpdateApplicationDocumentValidationAndOtherDocLabel(t *testing.T) {
	audit.Init(t.TempDir())
	pool, queries, queriesMu := newFakeSimplePGPoolForUpdateApp(t)

	gin.SetMode(gin.TestMode)
	h := &ApplicationHandler{DB: pool}
	r := gin.New()
	r.PUT("/applications/:id", func(c *gin.Context) {
		c.Set("user_id", "11111111-1111-4111-8111-111111111111")
		c.Set("role", "SUPER_ADMIN")
		h.UpdateApplication(c)
	})

	appID := "22222222-2222-4222-8222-222222222222"

	t.Run("Rejects unsupported document keys with 400", func(t *testing.T) {
		body := `{
			"documents": {
				"id_proof": "/uploads/aadhaar.pdf",
				"evil_key": "/uploads/payload.pdf"
			}
		}`
		req := httptest.NewRequest(http.MethodPut, "/applications/"+appID, strings.NewReader(body))
		req.Header.Set("Content-Type", "application/json")
		w := httptest.NewRecorder()
		r.ServeHTTP(w, req)

		if w.Code != http.StatusBadRequest {
			t.Fatalf("expected 400 for unsupported document key, got %d (%s)", w.Code, w.Body.String())
		}
		var resp struct {
			Field string `json:"field"`
			Error string `json:"error"`
		}
		_ = json.Unmarshal(w.Body.Bytes(), &resp)
		if resp.Field != "id_proof" || resp.Error == "" {
			t.Fatalf("unexpected error payload: %s", w.Body.String())
		}
	})

	t.Run("Rejects unsafe document URLs with 400", func(t *testing.T) {
		for _, unsafe := range []string{
			"javascript:alert(1)",
			"https://evil.example.com/steal.pdf",
			"/uploads/../../../etc/passwd",
		} {
			payload, _ := json.Marshal(map[string]any{
				"documents": map[string]string{
					"id_proof":   "/uploads/aadhaar.pdf",
					"photograph": unsafe,
				},
			})
			req := httptest.NewRequest(http.MethodPut, "/applications/"+appID, bytes.NewReader(payload))
			req.Header.Set("Content-Type", "application/json")
			w := httptest.NewRecorder()
			r.ServeHTTP(w, req)

			if w.Code != http.StatusBadRequest {
				t.Fatalf("unsafe=%q: expected 400, got %d (%s)", unsafe, w.Code, w.Body.String())
			}
			var resp struct {
				Field string `json:"field"`
			}
			_ = json.Unmarshal(w.Body.Bytes(), &resp)
			if resp.Field != "photograph" {
				t.Fatalf("unsafe=%q: expected field=photograph, got %q (%s)", unsafe, resp.Field, w.Body.String())
			}
		}
	})

	t.Run("Allows other_doc_label and sanitizes it on valid update", func(t *testing.T) {
		body := `{
			"documents": {
				"id_proof": "/uploads/aadhaar_front.pdf",
				"other_doc": "/uploads/weaver_pass.png",
				"other_doc_label": "  <b>Handloom Artisan Card</b>  "
			}
		}`
		req := httptest.NewRequest(http.MethodPut, "/applications/"+appID, strings.NewReader(body))
		req.Header.Set("Content-Type", "application/json")
		w := httptest.NewRecorder()
		r.ServeHTTP(w, req)

		if w.Code != http.StatusOK {
			t.Fatalf("expected 200 allowing other_doc_label, got %d (%s)", w.Code, w.Body.String())
		}

		queriesMu.Lock()
		defer queriesMu.Unlock()
		foundUpdate := false
		wantHex := hex.EncodeToString([]byte("Handloom Artisan Card"))
		forbidHex := hex.EncodeToString([]byte("<b>"))
		for _, q := range *queries {
			if strings.Contains(q, "UPDATE applications") {
				foundUpdate = true
				if !strings.Contains(q, wantHex) || strings.Contains(q, forbidHex) {
					t.Fatalf("expected sanitized other_doc_label in UPDATE query, got: %s", q)
				}
				break
			}
		}
		if !foundUpdate {
			t.Fatalf("expected UPDATE applications query to execute")
		}
	})
}
