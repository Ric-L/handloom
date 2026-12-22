package handlers

import (
	"bytes"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/gin-gonic/gin"
)

func TestDuplicateDetection_NormalizeIdentityText(t *testing.T) {
	cases := []struct {
		in   string
		want string
	}{
		{"  Tomba   Singh  ", "tomba singh"},
		{"R. K. Tomba", "r k tomba"},
		{"Laimayum,  Thoibi Devi.", "laimayum thoibi devi"},
		{"", ""},
	}
	for _, tc := range cases {
		if got := normalizeIdentityText(tc.in); got != tc.want {
			t.Errorf("normalizeIdentityText(%q) = %q, want %q", tc.in, got, tc.want)
		}
	}
}

func TestDuplicateDetection_NormalizeGovIDLast4(t *testing.T) {
	cases := []struct {
		in   string
		want string
	}{
		{" 4321 ", "4321"},
		{"ab-12", "AB12"},
		{" a 2 b 4 ", "A2B4"},
		{"", ""},
	}
	for _, tc := range cases {
		if got := normalizeGovIDLast4(tc.in); got != tc.want {
			t.Errorf("normalizeGovIDLast4(%q) = %q, want %q", tc.in, got, tc.want)
		}
	}
}

func TestDuplicateDetection_MaskNameForPrivacy(t *testing.T) {
	cases := []struct {
		in   string
		want string
	}{
		{"Tomba Singh", "To*** Si***"},
		{"R.K. Devi", "R.** De**"},
		{"A", "A*"},
		{"   ", "Candidate"},
	}
	for _, tc := range cases {
		if got := maskNameForPrivacy(tc.in); got != tc.want {
			t.Errorf("maskNameForPrivacy(%q) = %q, want %q", tc.in, got, tc.want)
		}
	}
}

func TestDuplicateDetection_CheckDuplicateRejectsBadJSON(t *testing.T) {
	gin.SetMode(gin.TestMode)
	r := gin.New()
	h := &ApplicationHandler{}
	r.POST("/api/v1/applications/check-duplicate", func(c *gin.Context) {
		c.Set("user_id", "00000000-0000-0000-0000-000000000001")
		h.CheckDuplicate(c)
	})

	req := httptest.NewRequest(http.MethodPost, "/api/v1/applications/check-duplicate", bytes.NewBufferString("{bad-json"))
	req.Header.Set("Content-Type", "application/json")
	w := httptest.NewRecorder()
	r.ServeHTTP(w, req)

	if w.Code != http.StatusBadRequest {
		t.Fatalf("expected 400 Bad Request for malformed JSON, got %d (%s)", w.Code, w.Body.String())
	}
}

func TestDuplicateDetection_AdminFilterPotentialDuplicate(t *testing.T) {
	gin.SetMode(gin.TestMode)

	w1 := httptest.NewRecorder()
	c1, _ := gin.CreateTestContext(w1)
	c1.Request = httptest.NewRequest(http.MethodGet, "/api/v1/admin/applications?potential_duplicate=true", nil)
	where1, _, _, errMsg1 := buildApplicationFilterWhere(c1)
	if errMsg1 != "" {
		t.Fatalf("unexpected error message: %s", errMsg1)
	}
	if !strings.Contains(where1, "a.potential_duplicate = TRUE") {
		t.Fatalf("expected potential_duplicate filter in WHERE clause, got: %s", where1)
	}

	w2 := httptest.NewRecorder()
	c2, _ := gin.CreateTestContext(w2)
	c2.Request = httptest.NewRequest(http.MethodGet, "/api/v1/admin/applications", nil)
	where2, _, _, errMsg2 := buildApplicationFilterWhere(c2)
	if errMsg2 != "" {
		t.Fatalf("unexpected error message: %s", errMsg2)
	}
	if strings.Contains(where2, "potential_duplicate") {
		t.Fatalf("did not expect potential_duplicate filter when param omitted, got: %s", where2)
	}
}
