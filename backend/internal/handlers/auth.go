package handlers

import (
	"net/http"
	"regexp"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/golang-jwt/jwt/v5"
	"github.com/jackc/pgx/v5/pgxpool"
	"golang.org/x/crypto/bcrypt"
	"handloom-portal/internal/audit"
	"handloom-portal/internal/middleware"
	"handloom-portal/internal/models"
	"handloom-portal/internal/session"
)

type AuthHandler struct {
	DB          *pgxpool.Pool
	JWTSecret   string
	RateLimiter *middleware.LoginRateLimiter
}

type RegisterRequest struct {
	FullName     string  `json:"full_name"`
	FatherName   string  `json:"father_name"`
	MotherName   string  `json:"mother_name"`
	DOB          string  `json:"dob"`
	MobileNumber string  `json:"mobile_number"`
	Email        string  `json:"email"`
	Password     string  `json:"password"`
	Country      string  `json:"country"`
	State        string  `json:"state"`
	District     string  `json:"district"`
	SubDivision  string  `json:"sub_division"`
	Village      string  `json:"village"`
	AddressLine1 string  `json:"address_line1"`
	AddressLine2 *string `json:"address_line2"`
	AddressLine3 *string `json:"address_line3"`
}

type UpdateProfileRequest struct {
	FullName     string  `json:"full_name"`
	FatherName   string  `json:"father_name"`
	MotherName   string  `json:"mother_name"`
	DOB          string  `json:"dob"`
	Email        string  `json:"email"`
	Country      string  `json:"country"`
	State        string  `json:"state"`
	District     string  `json:"district"`
	SubDivision  string  `json:"sub_division"`
	Village      string  `json:"village"`
	AddressLine1 string  `json:"address_line1"`
	AddressLine2 *string `json:"address_line2"`
	AddressLine3 *string `json:"address_line3"`
}

type cleanProfileFields struct {
	FullName     string
	FatherName   string
	DOB          string
	Email        string
	Country      string
	State        string
	District     string
	SubDivision  string
	Village      string
	AddressLine1 string
	AddressLine2 *string
	AddressLine3 *string
}

const userProfileReturningCols = `id, mobile_number, email, full_name, father_name, mother_name, dob, country, state, district, sub_division, village, address_line1, address_line2, address_line3, role, created_at`

func validateApplicantDOBRange(parsedDOB time.Time) string {
	now := time.Now()
	age := now.Year() - parsedDOB.Year()
	if now.Month() < parsedDOB.Month() || (now.Month() == parsedDOB.Month() && now.Day() < parsedDOB.Day()) {
		age--
	}
	if age < 14 || age > 45 {
		return "Applicants must be between 14 and 45 years old."
	}
	return ""
}

func validateAndCleanProfileFields(
	fullName, fatherName, dob, email, country, state, district, subDivision, village, addr1 string,
	addr2, addr3 *string,
	fieldErrors map[string]string,
) cleanProfileFields {
	cleanFullName := sanitizeInputMax(fullName, 150)
	if len(cleanFullName) < 2 {
		fieldErrors["full_name"] = "Full name is required (at least 2 characters)."
	}

	cleanFatherName := sanitizeInputMax(fatherName, 150)
	if len(cleanFatherName) < 2 {
		fieldErrors["father_name"] = "Father's name is required (at least 2 characters)."
	}

	cleanDOB := strings.TrimSpace(dob)
	if cleanDOB == "" {
		fieldErrors["dob"] = "Date of birth is required."
	} else if len(cleanDOB) != 10 {
		fieldErrors["dob"] = "Date of birth must be in YYYY-MM-DD format."
	} else if parsedDOB, err := time.Parse("2006-01-02", cleanDOB); err != nil {
		fieldErrors["dob"] = "Please enter a valid calendar date of birth."
	} else {
		if msg := validateApplicantDOBRange(parsedDOB); msg != "" {
			fieldErrors["dob"] = msg
		}
	}

	cleanEmail := strings.ToLower(strings.TrimSpace(email))
	if cleanEmail != "" && !isValidEmail(cleanEmail) {
		fieldErrors["email"] = "Please enter a valid email address."
	}

	cleanCountry := sanitizeInputMax(country, 80)
	if cleanCountry == "" {
		cleanCountry = "India"
	}

	cleanState := sanitizeInputMax(state, 80)
	if cleanState == "" {
		cleanState = "Manipur"
	}

	cleanDistrict, ok := NormalizeManipurDistrict(district)
	if !ok {
		fieldErrors["district"] = "Please select a valid district of Manipur."
	}

	cleanSubDivision := sanitizeInputMax(subDivision, 100)
	cleanVillage := sanitizeInputMax(village, 120)

	cleanAddr1 := sanitizeInputMax(addr1, 255)
	if cleanAddr1 == "" {
		fieldErrors["address_line1"] = "Address Line 1 is required."
	}

	var cleanAddr2 *string
	if addr2 != nil {
		if trimmed := sanitizeInputMax(*addr2, 255); trimmed != "" {
			cleanAddr2 = &trimmed
		}
	}
	var cleanAddr3 *string
	if addr3 != nil {
		if trimmed := sanitizeInputMax(*addr3, 255); trimmed != "" {
			cleanAddr3 = &trimmed
		}
	}

	return cleanProfileFields{
		FullName:     cleanFullName,
		FatherName:   cleanFatherName,
		DOB:          cleanDOB,
		Email:        cleanEmail,
		Country:      cleanCountry,
		State:        cleanState,
		District:     cleanDistrict,
		SubDivision:  cleanSubDivision,
		Village:      cleanVillage,
		AddressLine1: cleanAddr1,
		AddressLine2: cleanAddr2,
		AddressLine3: cleanAddr3,
	}
}

func firstProfileFieldError(fieldErrors map[string]string, defaultMsg string) string {
	order := []string{
		"full_name", "father_name", "dob",
		"mobile_number", "email", "password", "country", "state", "district", "address_line1",
	}
	for _, k := range order {
		if m, exists := fieldErrors[k]; exists {
			return m
		}
	}
	return defaultMsg
}

type LoginRequest struct {
	MobileNumber string `json:"mobile_number" binding:"required"`
	Password     string `json:"password" binding:"required"`
}

var mobileRegex = regexp.MustCompile(`^[0-9]{10,15}$`)
var phone10Regex = regexp.MustCompile(`^[0-9]{10}$`)

func (h *AuthHandler) Register(c *gin.Context) {
	var req RegisterRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Please provide valid registration details."})
		return
	}

	fieldErrors := make(map[string]string)
	clean := validateAndCleanProfileFields(
		req.FullName, req.FatherName, req.DOB, req.Email,
		req.Country, req.State, req.District, req.SubDivision, req.Village,
		req.AddressLine1, req.AddressLine2, req.AddressLine3,
		fieldErrors,
	)

	cleanMobile := strings.TrimSpace(req.MobileNumber)
	if !phone10Regex.MatchString(cleanMobile) {
		fieldErrors["mobile_number"] = "Phone number must be a valid 10-digit mobile number."
	}

	if len(req.Password) < 8 || len(req.Password) > 72 {
		fieldErrors["password"] = "Password must be between 8 and 72 characters long."
	}

	if len(fieldErrors) > 0 {
		c.JSON(http.StatusBadRequest, gin.H{
			"error":  firstProfileFieldError(fieldErrors, "Please correct the highlighted registration fields."),
			"errors": fieldErrors,
		})
		return
	}

	hash, err := bcrypt.GenerateFromPassword([]byte(req.Password), bcrypt.DefaultCost)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to securely process credentials"})
		return
	}

	cleanMotherName := sanitizeInputMax(req.MotherName, 150)

	var user models.User
	ctx := c.Request.Context()
	err = h.DB.QueryRow(ctx,
		`INSERT INTO users (
			mobile_number, email, password_hash, role, full_name,
			father_name, mother_name, dob, country, state, district,
			sub_division, village, address_line1, address_line2, address_line3
		) VALUES ($1, NULLIF($2, ''), $3, 'APPLICANT', $4, $5, NULLIF($6, ''), $7, $8, $9, $10, NULLIF($11, ''), NULLIF($12, ''), $13, $14, $15)
		RETURNING `+userProfileReturningCols,
		cleanMobile, clean.Email, string(hash), clean.FullName,
		clean.FatherName, cleanMotherName, clean.DOB, clean.Country, clean.State, clean.District,
		clean.SubDivision, clean.Village, clean.AddressLine1, clean.AddressLine2, clean.AddressLine3,
	).Scan(
		&user.ID, &user.MobileNumber, &user.Email, &user.FullName, &user.FatherName, &user.MotherName,
		&user.DOB, &user.Country, &user.State, &user.District, &user.SubDivision, &user.Village,
		&user.AddressLine1, &user.AddressLine2, &user.AddressLine3,
		&user.Role, &user.CreatedAt,
	)

	if err != nil {
		c.JSON(http.StatusConflict, gin.H{
			"error": "This phone number is already registered. Please sign in.",
			"errors": map[string]string{
				"mobile_number": "This phone number is already registered.",
			},
		})
		return
	}

	// Create active session in database
	sess, err := session.CreateSession(ctx, h.DB, user.ID, c.ClientIP(), c.Request.UserAgent())
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to initialize secure session"})
		return
	}

	token, err := h.generateToken(user.ID, user.Role, sess.SessionToken)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Token generation failed"})
		return
	}

	// Set secure HTTP-only cookie and CSRF cookie
	h.setAuthCookies(c, token)

	// Audit log
	audit.Log(ctx, h.DB, &user.ID, user.Role, audit.ActionUserRegistered, &user.ID, c.ClientIP(), nil, nil, map[string]any{
		"mobile": cleanMobile,
	}, "SUCCESS")
	audit.Log(ctx, h.DB, &user.ID, user.Role, audit.ActionLoginSuccess, &user.ID, c.ClientIP(), nil, nil, map[string]any{
		"session_id": sess.ID,
		"auth_type":  "REGISTER_AUTO_LOGIN",
	}, "SUCCESS")

	c.JSON(http.StatusCreated, gin.H{
		"token":      token,
		"user":       user,
		"session_id": sess.ID,
		"expires_in": int(session.IdleTimeout.Seconds()), // 1800 seconds (30 minutes)
	})
}

func (h *AuthHandler) Login(c *gin.Context) {
	var req LoginRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Mobile number and password are required"})
		return
	}

	cleanMobile := strings.TrimSpace(req.MobileNumber)
	ip := c.ClientIP()
	ctx := c.Request.Context()

	// 1. Check rate limiter lockout scoped to (mobile, IP) so an attacker cannot lock out a victim from another IP.
	// The login middleware also enforces a per-IP brute-force cap.
	loginKey := cleanMobile + "|" + ip
	if h.RateLimiter != nil {
		if blocked, waitTime := h.RateLimiter.IsBlocked(loginKey); blocked {
			waitSecs := int(waitTime.Seconds())
			c.JSON(http.StatusTooManyRequests, gin.H{
				"error":       "Too many failed login attempts for this account. For security, access is temporarily locked. Please try again later.",
				"code":        "ACCOUNT_LOCKED",
				"retry_after": waitSecs,
			})
			return
		}
	}

	var user models.User
	var isDisabled bool
	err := h.DB.QueryRow(ctx,
		`SELECT id, mobile_number, email, full_name, father_name, mother_name, dob,
		        country, state, district, sub_division, village, address_line1, address_line2, address_line3,
		        password_hash, role, created_at, COALESCE(is_disabled, FALSE)
		 FROM users WHERE mobile_number = $1`,
		cleanMobile,
	).Scan(
		&user.ID, &user.MobileNumber, &user.Email, &user.FullName, &user.FatherName, &user.MotherName, &user.DOB,
		&user.Country, &user.State, &user.District, &user.SubDivision, &user.Village,
		&user.AddressLine1, &user.AddressLine2, &user.AddressLine3,
		&user.PasswordHash, &user.Role, &user.CreatedAt, &isDisabled,
	)

	if err != nil {
		if h.RateLimiter != nil {
			h.RateLimiter.RecordAttempt(ctx, cleanMobile, ip, false)
		}
		audit.Log(ctx, h.DB, nil, "ANONYMOUS", audit.ActionLoginFailed, nil, ip, nil, nil, map[string]any{
			"mobile": cleanMobile,
			"reason": "User not found",
		}, "FAILED")

		c.JSON(http.StatusUnauthorized, gin.H{"error": "Invalid mobile number or password"})
		return
	}

	if err := bcrypt.CompareHashAndPassword([]byte(user.PasswordHash), []byte(req.Password)); err != nil {
		if h.RateLimiter != nil {
			h.RateLimiter.RecordAttempt(ctx, cleanMobile, ip, false)
		}
		audit.Log(ctx, h.DB, &user.ID, user.Role, audit.ActionLoginFailed, &user.ID, ip, nil, nil, map[string]any{
			"mobile": cleanMobile,
			"reason": "Password mismatch",
		}, "FAILED")

		c.JSON(http.StatusUnauthorized, gin.H{"error": "Invalid mobile number or password"})
		return
	}

	if isDisabled {
		audit.Log(ctx, h.DB, &user.ID, user.Role, "LOGIN_BLOCKED_DISABLED", &user.ID, ip, nil, nil, map[string]any{
			"mobile": cleanMobile,
			"reason": "Account is disabled by Super Administrator",
		}, "BLOCKED")
		c.JSON(http.StatusForbidden, gin.H{
			"error": "This account has been disabled by a Super Administrator. Please contact system support.",
			"code":  "ACCOUNT_DISABLED",
		})
		return
	}

	// Login successful: reset rate limiter
	if h.RateLimiter != nil {
		h.RateLimiter.RecordAttempt(ctx, cleanMobile, ip, true)
	}

	// Prevent session fixation: create fresh session
	sess, err := session.CreateSession(ctx, h.DB, user.ID, ip, c.Request.UserAgent())
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to establish secure session"})
		return
	}

	token, err := h.generateToken(user.ID, user.Role, sess.SessionToken)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Token generation failed"})
		return
	}

	// Set secure HTTP-only cookie and CSRF cookie
	h.setAuthCookies(c, token)

	// Audit logging
	audit.Log(ctx, h.DB, &user.ID, user.Role, audit.ActionLoginSuccess, &user.ID, ip, nil, nil, map[string]any{
		"session_id": sess.ID,
		"auth_type":  "PASSWORD",
	}, "SUCCESS")

	c.JSON(http.StatusOK, gin.H{
		"token":      token,
		"user":       user,
		"session_id": sess.ID,
		"expires_in": int(session.IdleTimeout.Seconds()), // 1800 seconds (30 minutes)
	})
}

// AdminLogin strictly enforces REVIEWER_ADMIN or SUPER_ADMIN roles with rate limiting and audit logging
func (h *AuthHandler) AdminLogin(c *gin.Context) {
	var req LoginRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Mobile number and password are required"})
		return
	}

	cleanMobile := strings.TrimSpace(req.MobileNumber)
	ip := c.ClientIP()
	ctx := c.Request.Context()

	// Rate limiter check scoped to (mobile, IP) to prevent remote account-lockout DoS.
	adminLoginKey := cleanMobile + "|" + ip
	if h.RateLimiter != nil {
		if blocked, waitTime := h.RateLimiter.IsBlocked(adminLoginKey); blocked {
			waitSecs := int(waitTime.Seconds())
			c.JSON(http.StatusTooManyRequests, gin.H{
				"error":       "Too many failed administrator login attempts. Account access is temporarily locked.",
				"code":        "ACCOUNT_LOCKED",
				"retry_after": waitSecs,
			})
			return
		}
	}

	var user models.User
	var isDisabled bool
	err := h.DB.QueryRow(ctx,
		`SELECT id, mobile_number, email, full_name, father_name, mother_name, dob,
		        country, state, district, sub_division, village, address_line1, address_line2, address_line3,
		        password_hash, role, created_at, COALESCE(is_disabled, FALSE)
		 FROM users WHERE mobile_number = $1`,
		cleanMobile,
	).Scan(
		&user.ID, &user.MobileNumber, &user.Email, &user.FullName, &user.FatherName, &user.MotherName, &user.DOB,
		&user.Country, &user.State, &user.District, &user.SubDivision, &user.Village,
		&user.AddressLine1, &user.AddressLine2, &user.AddressLine3,
		&user.PasswordHash, &user.Role, &user.CreatedAt, &isDisabled,
	)

	if err != nil {
		if h.RateLimiter != nil {
			h.RateLimiter.RecordAttempt(ctx, cleanMobile, ip, false)
		}
		audit.Log(ctx, h.DB, nil, "ANONYMOUS", audit.ActionLoginFailed, nil, ip, nil, nil, map[string]any{
			"portal": "ADMIN",
			"mobile": cleanMobile,
			"reason": "Admin not found",
		}, "FAILED")

		c.JSON(http.StatusUnauthorized, gin.H{"error": "Invalid administrator credentials"})
		return
	}

	if err := bcrypt.CompareHashAndPassword([]byte(user.PasswordHash), []byte(req.Password)); err != nil {
		if h.RateLimiter != nil {
			h.RateLimiter.RecordAttempt(ctx, cleanMobile, ip, false)
		}
		audit.Log(ctx, h.DB, &user.ID, user.Role, audit.ActionLoginFailed, &user.ID, ip, nil, nil, map[string]any{
			"portal": "ADMIN",
			"mobile": cleanMobile,
			"reason": "Password mismatch",
		}, "FAILED")

		c.JSON(http.StatusUnauthorized, gin.H{"error": "Invalid administrator credentials"})
		return
	}

	if isDisabled {
		audit.Log(ctx, h.DB, &user.ID, user.Role, "LOGIN_BLOCKED_DISABLED", &user.ID, ip, nil, nil, map[string]any{
			"portal": "ADMIN",
			"mobile": cleanMobile,
			"reason": "Account is disabled by Super Administrator",
		}, "BLOCKED")
		c.JSON(http.StatusForbidden, gin.H{
			"error": "This administrator account has been disabled by a Super Administrator.",
			"code":  "ACCOUNT_DISABLED",
		})
		return
	}

	// Strictly reject APPLICANT accounts
	if user.Role != "REVIEWER_ADMIN" && user.Role != "SUPER_ADMIN" {
		if h.RateLimiter != nil {
			h.RateLimiter.RecordAttempt(ctx, cleanMobile, ip, false)
		}
		audit.Log(ctx, h.DB, &user.ID, user.Role, audit.ActionAccessDenied, &user.ID, ip, nil, nil, map[string]any{
			"portal": "ADMIN",
			"reason": "Applicant attempted admin login",
		}, "DENIED")

		c.JSON(http.StatusForbidden, gin.H{
			"error": "Access denied: Applicant accounts are not permitted in the MHHDC Admin Portal.",
		})
		return
	}

	// Success
	if h.RateLimiter != nil {
		h.RateLimiter.RecordAttempt(ctx, cleanMobile, ip, true)
	}

	// Create fresh session
	sess, err := session.CreateSession(ctx, h.DB, user.ID, ip, c.Request.UserAgent())
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to establish administrator session"})
		return
	}

	token, err := h.generateToken(user.ID, user.Role, sess.SessionToken)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to generate administrator session token"})
		return
	}

	h.setAuthCookies(c, token)

	audit.Log(ctx, h.DB, &user.ID, user.Role, audit.ActionLoginSuccess, &user.ID, ip, nil, nil, map[string]any{
		"portal":     "ADMIN",
		"session_id": sess.ID,
	}, "SUCCESS")

	c.JSON(http.StatusOK, gin.H{
		"token":      token,
		"user":       user,
		"session_id": sess.ID,
		"expires_in": int(session.IdleTimeout.Seconds()), // 1800 seconds (30 minutes)
	})
}

// Logout invalidates the active session and clears authentication cookies
func (h *AuthHandler) Logout(c *gin.Context) {
	sessionToken := c.GetString("session_token")
	userID := c.GetString("user_id")
	role := c.GetString("role")
	ctx := c.Request.Context()

	if sessionToken != "" {
		_ = session.RevokeSession(ctx, h.DB, sessionToken, "USER_LOGOUT")
	}

	h.clearAuthCookies(c)

	var uID *string
	if userID != "" {
		uID = &userID
	}
	audit.Log(ctx, h.DB, uID, role, audit.ActionLogout, uID, c.ClientIP(), nil, nil, map[string]any{
		"reason": "User requested logout",
	}, "SUCCESS")

	c.JSON(http.StatusOK, gin.H{
		"message": "Signed out successfully. Session invalidated.",
	})
}

// RefreshSession extends the idle timeout when user confirms activity (e.g. clicks "Stay Logged In")
func (h *AuthHandler) RefreshSession(c *gin.Context) {
	sessionToken := c.GetString("session_token")
	userID := c.GetString("user_id")
	role := c.GetString("role")
	ctx := c.Request.Context()

	if sessionToken == "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "No active session to refresh"})
		return
	}

	if err := session.TouchSession(ctx, h.DB, sessionToken); err != nil {
		c.JSON(http.StatusUnauthorized, gin.H{
			"error": "Session could not be extended (it may have already expired)",
			"code":  "SESSION_EXPIRED",
		})
		return
	}

	var uID *string
	if userID != "" {
		uID = &userID
	}
	audit.Log(ctx, h.DB, uID, role, audit.ActionSessionRefreshed, uID, c.ClientIP(), nil, nil, map[string]any{
		"extended_by": int(session.IdleTimeout.Seconds()),
	}, "SUCCESS")

	c.JSON(http.StatusOK, gin.H{
		"message":    "Session extended successfully",
		"expires_in": int(session.IdleTimeout.Seconds()), // 1800 seconds
	})
}

// SessionStatus returns the remaining idle time before expiration
func (h *AuthHandler) SessionStatus(c *gin.Context) {
	lastActivityVal, exists := c.Get("last_activity")
	if !exists {
		c.JSON(http.StatusOK, gin.H{"active": true, "remaining_seconds": int(session.IdleTimeout.Seconds())})
		return
	}

	lastActivity, ok := lastActivityVal.(time.Time)
	if !ok {
		c.JSON(http.StatusOK, gin.H{"active": true, "remaining_seconds": int(session.IdleTimeout.Seconds())})
		return
	}

	remaining := session.RemainingIdleSeconds(lastActivity)
	c.JSON(http.StatusOK, gin.H{
		"active":            remaining > 0,
		"remaining_seconds": remaining,
		"idle_timeout":      int(session.IdleTimeout.Seconds()),
	})
}

// GetCSRFToken returns the current or freshly generated CSRF token
func (h *AuthHandler) GetCSRFToken(c *gin.Context) {
	token := middleware.SetCSRFCookie(c)
	c.JSON(http.StatusOK, gin.H{
		"csrf_token": token,
	})
}

// Me returns the currently authenticated user's profile and active session status
func (h *AuthHandler) Me(c *gin.Context) {
	userID := c.GetString("user_id")
	if userID == "" {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "Unauthenticated"})
		return
	}

	var user models.User
	err := h.DB.QueryRow(c.Request.Context(),
		`SELECT `+userProfileReturningCols+` FROM users WHERE id = $1`,
		userID,
	).Scan(
		&user.ID, &user.MobileNumber, &user.Email, &user.FullName, &user.FatherName, &user.MotherName,
		&user.DOB, &user.Country, &user.State, &user.District, &user.SubDivision, &user.Village,
		&user.AddressLine1, &user.AddressLine2, &user.AddressLine3,
		&user.Role, &user.CreatedAt,
	)

	if err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "User account not found"})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"user":              user,
		"remaining_seconds": int(session.IdleTimeout.Seconds()),
	})
}

// UpdateProfile updates the authenticated user's own applicant profile fields.
func (h *AuthHandler) UpdateProfile(c *gin.Context) {
	userID := c.GetString("user_id")
	role := c.GetString("role")
	if userID == "" {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "Unauthenticated"})
		return
	}

	var req UpdateProfileRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Please provide valid profile details."})
		return
	}

	fieldErrors := make(map[string]string)
	clean := validateAndCleanProfileFields(
		req.FullName, req.FatherName, req.DOB, req.Email,
		req.Country, req.State, req.District, req.SubDivision, req.Village,
		req.AddressLine1, req.AddressLine2, req.AddressLine3,
		fieldErrors,
	)
	if len(fieldErrors) > 0 {
		c.JSON(http.StatusBadRequest, gin.H{
			"error":  firstProfileFieldError(fieldErrors, "Please correct the highlighted profile fields."),
			"errors": fieldErrors,
		})
		return
	}

	ctx := c.Request.Context()
	var user models.User
	err := h.DB.QueryRow(ctx,
		`UPDATE users
		 SET full_name = $1, father_name = $2, dob = $3, email = NULLIF($4, ''),
		     country = $5, state = $6, district = $7, sub_division = NULLIF($8, ''), village = NULLIF($9, ''),
		     address_line1 = $10, address_line2 = $11, address_line3 = $12
		 WHERE id = $13
		 RETURNING `+userProfileReturningCols,
		clean.FullName, clean.FatherName, clean.DOB, clean.Email,
		clean.Country, clean.State, clean.District, clean.SubDivision, clean.Village,
		clean.AddressLine1, clean.AddressLine2, clean.AddressLine3, userID,
	).Scan(
		&user.ID, &user.MobileNumber, &user.Email, &user.FullName, &user.FatherName, &user.MotherName,
		&user.DOB, &user.Country, &user.State, &user.District, &user.SubDivision, &user.Village,
		&user.AddressLine1, &user.AddressLine2, &user.AddressLine3,
		&user.Role, &user.CreatedAt,
	)
	if err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Could not update profile details."})
		return
	}

	audit.Log(ctx, h.DB, &user.ID, role, audit.ActionProfileUpdated, &user.ID, c.ClientIP(), nil, nil, map[string]any{
		"district": clean.District,
	}, "SUCCESS")

	c.JSON(http.StatusOK, gin.H{
		"message": "Profile updated successfully.",
		"user":    user,
	})
}

func (h *AuthHandler) generateToken(userID, role, sessionToken string) (string, error) {
	claims := jwt.MapClaims{
		"user_id":       userID,
		"role":          role,
		"session_token": sessionToken,
		"exp":           time.Now().Add(session.AbsoluteSessionTimeout).Unix(),
		"iat":           time.Now().Unix(),
	}
	token := jwt.NewWithClaims(jwt.SigningMethodHS256, claims)
	return token.SignedString([]byte(h.JWTSecret))
}

func (h *AuthHandler) setAuthCookies(c *gin.Context, token string) {
	sameSite, isSecure := middleware.CookieSameSiteMode(c)
	c.SetSameSite(sameSite)
	c.SetCookie("auth_token", token, int(session.AbsoluteSessionTimeout.Seconds()), "/", "", isSecure, true)
	middleware.SetCSRFCookie(c)
}

func (h *AuthHandler) clearAuthCookies(c *gin.Context) {
	sameSite, isSecure := middleware.CookieSameSiteMode(c)
	c.SetSameSite(sameSite)
	c.SetCookie("auth_token", "", -1, "/", "", isSecure, true)
}

type ResetPasswordOnsiteRequest struct {
	MobileNumber string `json:"mobile_number"`
	DOB          string `json:"dob"`
	FatherName   string `json:"father_name"`
	NewPassword  string `json:"new_password"`
}

// ResetPasswordOnsite verifies a candidate via registered phone + DOB + father's name
// and resets their password, revoking all active sessions.
func (h *AuthHandler) ResetPasswordOnsite(c *gin.Context) {
	var req ResetPasswordOnsiteRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid request body"})
		return
	}

	cleanMobile := strings.TrimSpace(req.MobileNumber)
	cleanDOB := strings.TrimSpace(req.DOB)
	cleanFather := sanitizeInputMax(req.FatherName, 150)

	if len(cleanMobile) != 10 || strings.IndexFunc(cleanMobile, func(r rune) bool { return r < '0' || r > '9' }) != -1 {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Please enter a valid 10-digit registered phone number."})
		return
	}
	if _, err := time.Parse("2006-01-02", cleanDOB); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Please enter a valid Date of Birth."})
		return
	}
	if len(cleanFather) < 2 {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Please enter your father's name."})
		return
	}
	if len(req.NewPassword) < 8 || len(req.NewPassword) > 72 {
		c.JSON(http.StatusBadRequest, gin.H{"error": "New password must be between 8 and 72 characters long."})
		return
	}

	ctx := c.Request.Context()
	ip := c.ClientIP()

	var userID string
	err := h.DB.QueryRow(ctx, `
		SELECT id
		FROM users
		WHERE mobile_number = $1
		  AND role = 'APPLICANT'
		  AND COALESCE(is_disabled, false) = false
		  AND COALESCE(dob, '') = $2
		  AND LOWER(TRIM(COALESCE(father_name, ''))) = LOWER(TRIM($3))
	`, cleanMobile, cleanDOB, cleanFather).Scan(&userID)
	if err != nil {
		audit.Log(ctx, h.DB, nil, "ANONYMOUS", "PASSWORD_RESET_FAILED", nil, ip, nil, nil, map[string]any{
			"mobile": cleanMobile,
		}, "FAILED")
		c.JSON(http.StatusBadRequest, gin.H{
			"error": "Unable to verify your details. Please check your phone number, date of birth, and father's name.",
		})
		return
	}

	hash, err := bcrypt.GenerateFromPassword([]byte(req.NewPassword), bcrypt.DefaultCost)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to secure new password"})
		return
	}

	if _, err := h.DB.Exec(ctx, `UPDATE users SET password_hash = $1 WHERE id = $2`, string(hash), userID); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to update password"})
		return
	}

	// Revoke all active sessions for this user after password reset
	_ = session.RevokeAllUserSessions(ctx, h.DB, userID, "PASSWORD_RESET_BY_USER")

	audit.Log(ctx, h.DB, &userID, "APPLICANT", "PASSWORD_RESET_COMPLETED", &userID, ip, nil, nil, map[string]any{
		"mobile": cleanMobile,
	}, "SUCCESS")

	c.JSON(http.StatusOK, gin.H{
		"message": "Your password has been reset successfully. Please sign in with your new password.",
	})
}
