package handlers

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"log"
	"net/http"
	"path/filepath"
	"strconv"
	"strings"
	"time"

	"handloom-portal/internal/audit"
	"handloom-portal/internal/skynet"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgxpool"
)

type ApplicationHandler struct {
	DB                *pgxpool.Pool
	SkynetUploadURL   string
	SkynetUploadToken string
}

func generateRegistrationNo(categoryCode string) string {
	year := time.Now().Year()
	cleanCode := strings.ReplaceAll(categoryCode, "-", "")
	cleanCode = strings.ReplaceAll(cleanCode, ".", "")
	if len(cleanCode) > 3 {
		cleanCode = cleanCode[:3]
	}
	uid := strings.ToUpper(uuid.New().String()[:6])
	return fmt.Sprintf("HND-%d-%s-%s", year, cleanCode, uid)
}

var allowedDocKeys = map[string]bool{
	"photograph":               true,
	"id_proof":                 true,
	"address_proof":            true,
	"edu_cert":                 true,
	"bank_passbook":            true,
	"category_disability_cert": true,
	"signature_thumb":          true,
	"other_doc":                true,
	"other_doc_label":          true,
}

type SubmitApplicationPayload struct {
	CategoryID                int               `json:"category_id" form:"category_id"`
	FullName                  string            `json:"full_name" form:"full_name"`
	GuardianName              string            `json:"guardian_name" form:"guardian_name"`
	FatherName                string            `json:"father_name" form:"father_name"`
	DOB                       string            `json:"dob" form:"dob"`
	Gender                    string            `json:"gender" form:"gender"`
	MobileNumber              string            `json:"mobile_number" form:"mobile_number"`
	Email                     string            `json:"email" form:"email"`
	AltMobile                 string            `json:"alt_mobile" form:"alt_mobile"`
	GovIDType                 string            `json:"gov_id_type" form:"gov_id_type"`
	GovIDLast4                string            `json:"gov_id_last4" form:"gov_id_last4"`
	SocialCategory            string            `json:"social_category" form:"social_category"`
	AddressFull               string            `json:"address_full" form:"address_full"`
	District                  string            `json:"district" form:"district"`
	SubDivision               string            `json:"sub_division" form:"sub_division"`
	Village                   string            `json:"village" form:"village"`
	DistrictStatePin          string            `json:"district_state_pin" form:"district_state_pin"`
	PreferredTrainingDistrict string            `json:"preferred_training_district" form:"preferred_training_district"`
	HighestQual               string            `json:"highest_qual" form:"highest_qual"`
	InstitutionName           string            `json:"institution_name" form:"institution_name"`
	Occupation                string            `json:"occupation" form:"occupation"`
	PrevTraining              string            `json:"prev_training" form:"prev_training"`
	RelevantExp               string            `json:"relevant_experience" form:"relevant_experience"`
	PreferredCentre           string            `json:"preferred_centre" form:"preferred_centre"`
	TrainingMode              string            `json:"training_mode" form:"training_mode"`
	BankHolderName            string            `json:"bank_holder_name" form:"bank_holder_name"`
	BankNameBranch            string            `json:"bank_name_branch" form:"bank_name_branch"`
	AccountNumber             string            `json:"account_number" form:"account_number"`
	IFSCCode                  string            `json:"ifsc_code" form:"ifsc_code"`
	Documents                 map[string]string `json:"documents" form:"documents"`
	PhotographURL             string            `json:"photograph_url" form:"photograph_url"`
	DuplicateAcknowledged     bool              `json:"duplicate_acknowledged" form:"duplicate_acknowledged"`
}

func respondSubmitFieldError(c *gin.Context, field, message string) {
	c.JSON(http.StatusBadRequest, gin.H{
		"error":  message,
		"field":  field,
		"errors": map[string]string{field: message},
	})
}

func validateMandatoryGovIDAndBankWithField(req *SubmitApplicationPayload) (string, string) {
	req.GovIDType = sanitizeInputMax(req.GovIDType, 50)
	if !strings.EqualFold(req.GovIDType, "Aadhaar") {
		return "gov_id_type", "Aadhaar is mandatory as the Government-issued ID type."
	}
	req.GovIDType = "Aadhaar"

	req.GovIDLast4 = strings.ToUpper(sanitizeInputMax(req.GovIDLast4, 10))
	if !govIDLast4Regex.MatchString(req.GovIDLast4) {
		return "gov_id_last4", "Please enter the last 4 characters/digits of your Aadhaar number."
	}

	req.BankHolderName = sanitizeInputMax(req.BankHolderName, 150)
	if len([]rune(req.BankHolderName)) < 2 {
		return "bank_holder_name", "Bank account holder name is mandatory for monthly stipend transfers."
	}
	req.BankNameBranch = sanitizeInputMax(req.BankNameBranch, 200)
	if len([]rune(req.BankNameBranch)) < 2 {
		return "bank_name_branch", "Bank and branch name is mandatory for monthly stipend transfers."
	}
	cleanAcct := strings.ReplaceAll(strings.TrimSpace(req.AccountNumber), " ", "")
	if !bankAccountRegex.MatchString(cleanAcct) {
		return "account_number", "Valid bank account number (6 to 20 digits) is mandatory."
	}
	req.AccountNumber = cleanAcct

	req.IFSCCode = strings.ToUpper(strings.TrimSpace(req.IFSCCode))
	if !ifscRegex.MatchString(req.IFSCCode) {
		return "ifsc_code", "Valid 11-character IFSC code is mandatory (e.g., SBIN0000123)."
	}
	return "", ""
}

func validateMandatoryGovIDAndBank(req *SubmitApplicationPayload) string {
	_, msg := validateMandatoryGovIDAndBankWithField(req)
	return msg
}

// Track allows applicants to check their admission progress via Mobile Number or Registration No and Date of Birth
func (h *ApplicationHandler) Track(c *gin.Context) {
	// Support both identifier (mobile or reg_no) and reg_no
	identifier := sanitizeInputMax(c.Query("identifier"), 40)
	if identifier == "" {
		identifier = sanitizeInputMax(c.Query("reg_no"), 40)
	}
	if identifier == "" {
		identifier = sanitizeInputMax(c.Query("mobile_number"), 20)
	}
	dobStr := strings.TrimSpace(c.Query("dob"))

	if identifier == "" || dobStr == "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Registered mobile number or registration number and Date of Birth are required"})
		return
	}
	if _, err := time.Parse("2006-01-02", dobStr); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid Date of Birth format. Please use YYYY-MM-DD."})
		return
	}

	var (
		appID, regNo, fullName, guardianName, catTitle, catCode         string
		gender, govIDType, govIDLast4, socialCat, addressFull, district string
		subDivision, village, prefTrainingDist                          string
		districtStatePin, highestQual, occupation, trainingMode, status string
		catID                                                           int
		dob, submittedAt                                                time.Time
		altMobile, institutionName, prevTraining, preferredCentre       *string
		bankHolderName, bankNameBranch, accountNumber, ifscCode         *string
		rejectionReason                                                 *string
		reviewedAt                                                      *time.Time
		priorExpRaw, documentsRaw                                       []byte
	)

	err := h.DB.QueryRow(c.Request.Context(), `
		SELECT a.id, a.registration_no, a.category_id, jc.title, jc.code,
		       a.full_name, a.guardian_name, a.dob, a.gender, a.alt_mobile,
		       a.gov_id_type, a.gov_id_last4, a.social_category,
		       a.address_full, COALESCE(a.district, ''), COALESCE(a.sub_division, ''),
		       COALESCE(a.village, ''), a.district_state_pin, COALESCE(a.preferred_training_district, ''),
		       a.highest_qual, a.institution_name, a.occupation, a.prev_training,
		       a.prior_experience, a.preferred_centre, a.training_mode,
		       a.bank_holder_name, a.bank_name_branch, a.account_number, a.ifsc_code,
		       a.documents, a.status, a.rejection_reason, a.submitted_at, a.reviewed_at
		FROM applications a
		JOIN job_categories jc ON jc.id = a.category_id
		JOIN users u ON u.id = a.user_id
		WHERE (u.mobile_number = $1 OR COALESCE(a.alt_mobile, '') = $1 OR a.registration_no = $1) AND a.dob = $2::date
		ORDER BY a.submitted_at DESC
		LIMIT 1
	`, identifier, dobStr).Scan(
		&appID, &regNo, &catID, &catTitle, &catCode,
		&fullName, &guardianName, &dob, &gender, &altMobile,
		&govIDType, &govIDLast4, &socialCat,
		&addressFull, &district, &subDivision, &village, &districtStatePin, &prefTrainingDist,
		&highestQual, &institutionName, &occupation, &prevTraining,
		&priorExpRaw, &preferredCentre, &trainingMode,
		&bankHolderName, &bankNameBranch, &accountNumber, &ifscCode,
		&documentsRaw, &status, &rejectionReason, &submittedAt, &reviewedAt,
	)
	if err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "No matching application found for provided registration/mobile number and date of birth."})
		return
	}

	rawDocs := map[string]string{}
	if len(documentsRaw) > 0 {
		_ = json.Unmarshal(documentsRaw, &rawDocs)
	}
	docStatus := make(map[string]bool, len(rawDocs))
	for k, v := range rawDocs {
		if strings.TrimSpace(v) != "" {
			docStatus[k] = true
		}
	}

	priorExp := map[string]any{}
	if len(priorExpRaw) > 0 {
		_ = json.Unmarshal(priorExpRaw, &priorExp)
	}

	res := gin.H{
		"application_id":              appID,
		"registration_no":             regNo,
		"category_id":                 catID,
		"category":                    catTitle,
		"category_code":               catCode,
		"full_name":                   fullName,
		"guardian_name":               guardianName,
		"dob":                         dob.Format("2006-01-02"),
		"gender":                      gender,
		"alt_mobile":                  altMobile,
		"gov_id_type":                 govIDType,
		"gov_id_last4":                govIDLast4,
		"social_category":             socialCat,
		"address_full":                addressFull,
		"district":                    district,
		"sub_division":                subDivision,
		"village":                     village,
		"district_state_pin":          districtStatePin,
		"preferred_training_district": prefTrainingDist,
		"highest_qual":                highestQual,
		"institution_name":            institutionName,
		"occupation":                  occupation,
		"prev_training":               prevTraining,
		"prior_experience":            priorExp,
		"preferred_centre":            preferredCentre,
		"training_mode":               trainingMode,
		"bank_holder_name":            bankHolderName,
		"bank_name_branch":            bankNameBranch,
		"account_number":              maskAccountNumber(accountNumber),
		"ifsc_code":                   ifscCode,
		"document_status":             docStatus,
		"status":                      status,
		"rejection_reason":            rejectionReason,
		"submitted_at":                submittedAt.Format(time.RFC3339),
	}
	if reviewedAt != nil {
		res["reviewed_at"] = reviewedAt.Format(time.RFC3339)
	}

	c.JSON(http.StatusOK, res)
}

// Submit persists a new candidate application
func (h *ApplicationHandler) Submit(c *gin.Context) {
	userID := c.GetString("user_id")
	if userID == "" {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "User session expired. Please sign in again."})
		return
	}

	var req SubmitApplicationPayload
	// Bind JSON or Multipart
	if err := c.ShouldBind(&req); err != nil {
		respondSubmitFieldError(c, "category_id", "Invalid application data. Please check required fields and formatting.")
		return
	}

	ctx := c.Request.Context()

	if req.CategoryID <= 0 {
		// Fallback check query/form string
		catStr := c.PostForm("category_id")
		if catID, err := strconv.Atoi(catStr); err == nil {
			req.CategoryID = catID
		}
	}

	if req.CategoryID <= 0 {
		respondSubmitFieldError(c, "category_id", "Please select a valid artisan training category")
		return
	}

	// Validate Preference of Training (District)
	normPrefDist, ok := NormalizeManipurDistrict(req.PreferredTrainingDistrict)
	if !ok {
		respondSubmitFieldError(c, "preferred_training_district", "Please select a valid Preference of Training district in Manipur.")
		return
	}
	req.PreferredTrainingDistrict = normPrefDist

	// Validate Candidate Full Name & Father's Name
	req.FullName = sanitizeInputMax(req.FullName, 150)
	if len([]rune(req.FullName)) < 2 {
		respondSubmitFieldError(c, "full_name", "Candidate full name is required (at least 2 characters).")
		return
	}

	if strings.TrimSpace(req.GuardianName) == "" && strings.TrimSpace(req.FatherName) != "" {
		req.GuardianName = req.FatherName
	}
	req.GuardianName = sanitizeInputMax(req.GuardianName, 150)
	if len([]rune(req.GuardianName)) < 2 {
		respondSubmitFieldError(c, "guardian_name", "Father's name is required (at least 2 characters).")
		return
	}

	// Validate Date of Birth (strictly from candidate input; do NOT pull from user profile)
	dobInput := strings.TrimSpace(req.DOB)
	if dobInput == "" {
		respondSubmitFieldError(c, "dob", "Date of birth is required (YYYY-MM-DD).")
		return
	}
	parsedDOB, err := time.Parse("2006-01-02", dobInput)
	if err != nil {
		respondSubmitFieldError(c, "dob", "Invalid Date of Birth format. Please use YYYY-MM-DD.")
		return
	}
	if errMsg := validateApplicantDOBRange(parsedDOB); errMsg != "" {
		respondSubmitFieldError(c, "dob", errMsg)
		return
	}

	// Defaults & strict enum allowlists
	req.Gender = strings.ToUpper(strings.TrimSpace(req.Gender))
	if req.Gender == "" {
		req.Gender = "MALE"
	}
	if !isAllowedValue(req.Gender, "MALE", "FEMALE", "OTHER") {
		respondSubmitFieldError(c, "gender", "Invalid gender selection.")
		return
	}

	req.SocialCategory = strings.ToUpper(strings.TrimSpace(req.SocialCategory))
	if req.SocialCategory == "" {
		req.SocialCategory = "ST"
	}
	if strings.EqualFold(req.SocialCategory, "GENERAL") {
		respondSubmitFieldError(c, "social_category", "General category is not eligible under this scheme.")
		return
	}
	if !isAllowedValue(req.SocialCategory, "ST", "SC", "OBC", "OTHER") {
		respondSubmitFieldError(c, "social_category", "Invalid social category selection.")
		return
	}

	cleanAltMobile := strings.TrimSpace(req.AltMobile)
	if cleanAltMobile != "" && !phone10Regex.MatchString(cleanAltMobile) {
		respondSubmitFieldError(c, "alt_mobile", "Candidate mobile number must be a valid 10-digit number.")
		return
	}
	req.AltMobile = cleanAltMobile

	cleanEmail := strings.ToLower(strings.TrimSpace(req.Email))
	if cleanEmail != "" && !isValidEmail(cleanEmail) {
		respondSubmitFieldError(c, "email", "Please enter a valid email address.")
		return
	}

	var resolvedDistrict string
	if strings.TrimSpace(req.District) != "" {
		if norm, ok := NormalizeManipurDistrict(req.District); ok {
			resolvedDistrict = norm
		} else {
			respondSubmitFieldError(c, "district", "Please select a valid district of Manipur.")
			return
		}
	} else {
		guessed := ResolveDistrictFromTexts(req.DistrictStatePin, req.AddressFull)
		if guessed != "Other / Unspecified" {
			resolvedDistrict = guessed
		}
	}

	cleanSubDivision := sanitizeInputMax(req.SubDivision, 100)
	if cleanSubDivision == "" {
		respondSubmitFieldError(c, "sub_division", "Sub-Division is required.")
		return
	}
	cleanVillage := sanitizeInputMax(req.Village, 120)
	if cleanVillage == "" {
		respondSubmitFieldError(c, "village", "Village is required.")
		return
	}

	req.AddressFull = sanitizeInputMax(req.AddressFull, 500)
	if len([]rune(req.AddressFull)) < 2 {
		respondSubmitFieldError(c, "address_full", "Full residential address is required.")
		return
	}

	req.HighestQual = sanitizeInputMax(req.HighestQual, 20)
	if req.HighestQual == "" {
		respondSubmitFieldError(c, "highest_qual", "Highest qualification is required.")
		return
	}

	if errField, errMsg := validateMandatoryGovIDAndBankWithField(&req); errMsg != "" {
		respondSubmitFieldError(c, errField, errMsg)
		return
	}

	if req.DistrictStatePin == "" {
		if resolvedDistrict != "" {
			req.DistrictStatePin = resolvedDistrict + ", Manipur"
		} else {
			req.DistrictStatePin = "Handloom Training Cluster"
		}
	}
	if req.Occupation == "" {
		req.Occupation = "SELF_EMPLOYED"
	}
	if req.TrainingMode == "" {
		req.TrainingMode = "CLASSROOM"
	}
	if !isAllowedValue(strings.ToUpper(req.TrainingMode), "CLASSROOM", "RESIDENTIAL", "APPRENTICESHIP", "HYBRID") {
		req.TrainingMode = "CLASSROOM"
	}

	// Prepare & validate Documents (prevent stored XSS URLs or path injection)
	if req.Documents == nil {
		req.Documents = make(map[string]string)
	}
	if req.PhotographURL != "" {
		req.Documents["photograph"] = req.PhotographURL
	}
	sanitizedDocs := make(map[string]string)
	for k, v := range req.Documents {
		if !allowedDocKeys[k] {
			respondSubmitFieldError(c, "id_proof", "Unsupported document field supplied.")
			return
		}
		trimmedVal := strings.TrimSpace(v)
		if trimmedVal == "" {
			continue
		}
		if k == "other_doc_label" {
			sanitizedDocs[k] = sanitizeInputMax(trimmedVal, 100)
			continue
		}
		if !safeUploadURLRegex.MatchString(trimmedVal) {
			respondSubmitFieldError(c, k, "Invalid document URL format. Please re-upload your document.")
			return
		}
		sanitizedDocs[k] = trimmedVal
	}
	req.Documents = sanitizedDocs

	if strings.TrimSpace(req.Documents["id_proof"]) == "" {
		respondSubmitFieldError(c, "id_proof", "Aadhaar Card document upload is mandatory.")
		return
	}
	docBytes, _ := json.Marshal(req.Documents)

	// Verify category exists and admissions are open
	var catCode string
	var isOpen bool
	err = h.DB.QueryRow(ctx,
		`SELECT code, is_approval_open FROM job_categories WHERE id = $1`, req.CategoryID,
	).Scan(&catCode, &isOpen)
	if err != nil {
		respondSubmitFieldError(c, "category_id", "Selected artisan category does not exist")
		return
	}

	if !isOpen {
		c.JSON(http.StatusConflict, gin.H{"error": "Admissions for this category are currently closed (quota reached)."})
		return
	}

	// Tiered global duplicate detection (active PENDING / APPROVED applications across all accounts).
	// Previously REJECTED applications remain archived and do not block re-application.
	dupResult, dupErr := h.checkDuplicateCandidate(ctx, userID, req.CategoryID, req.FullName, req.GuardianName, parsedDOB.Format("2006-01-02"), req.GovIDLast4, cleanVillage, resolvedDistrict)
	if dupErr != nil {
		log.Printf("[DUPLICATE CHECK ERROR] user=%s category=%d err=%v", userID, req.CategoryID, dupErr)
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Unable to verify duplicate applications right now. Please try again."})
		return
	}
	if dupResult.Level == "hard_block" {
		resp := gin.H{
			"error":           "An active application for this candidate already exists in this category. A new application can only be submitted if the previous application was rejected.",
			"code":            "DUPLICATE_ACTIVE_APPLICATION",
			"same_account":    dupResult.SameAccount,
			"existing_status": dupResult.ExistingStatus,
		}
		if dupResult.SameAccount && dupResult.ExistingID != "" {
			resp["existing_id"] = dupResult.ExistingID
			resp["existing_registration_no"] = dupResult.ExistingRegNo
		}
		c.JSON(http.StatusConflict, resp)
		return
	}
	if dupResult.Level == "soft_warning" && !req.DuplicateAcknowledged {
		c.JSON(http.StatusConflict, gin.H{
			"error":   "A similar active application may already exist in this category. Please confirm this is a different individual to continue.",
			"code":    "POTENTIAL_DUPLICATE_WARNING",
			"level":   "soft_warning",
			"reason":  dupResult.Reason,
			"matches": dupResult.Matches,
		})
		return
	}

	potentialDuplicate := dupResult.Level == "soft_warning" && req.DuplicateAcknowledged
	var duplicateFlagReason *string
	if potentialDuplicate && dupResult.Reason != "" {
		r := dupResult.Reason
		duplicateFlagReason = &r
	}
	matchedIDsJSON := []byte("[]")
	if potentialDuplicate && len(dupResult.MatchedIDs) > 0 {
		if b, mErr := json.Marshal(dupResult.MatchedIDs); mErr == nil {
			matchedIDsJSON = b
		}
	}

	// Generate system tamper-proof registration number for administrators
	regNo := generateRegistrationNo(catCode)

	// Prepare Prior Experience
	expData := map[string]interface{}{}
	if req.RelevantExp != "" {
		expData["has_experience"] = true
		expData["details"] = sanitizeInputMax(req.RelevantExp, 300)
	}
	expBytes, _ := json.Marshal(expData)

	var appID string
	var status string
	var submittedAt time.Time

	err = h.DB.QueryRow(ctx, `
		INSERT INTO applications (
			registration_no, user_id, category_id, full_name, guardian_name, dob, gender,
			alt_mobile, gov_id_type, gov_id_last4, social_category, address_full,
			district, sub_division, village, district_state_pin, preferred_training_district,
			highest_qual, institution_name, occupation, prev_training, prior_experience, preferred_centre, training_mode,
			bank_holder_name, bank_name_branch, account_number, ifsc_code, documents, status,
			potential_duplicate, duplicate_flag_reason, duplicate_acknowledged, duplicate_matched_ids
		) VALUES (
			$1, $2, $3, $4, $5, $6, $7,
			NULLIF($8, ''), $9, $10, $11, $12,
			NULLIF($13, ''), NULLIF($14, ''), NULLIF($15, ''), $16, NULLIF($17, ''),
			$18, NULLIF($19, ''), $20, NULLIF($21, ''), $22, NULLIF($23, ''), $24,
			NULLIF($25, ''), NULLIF($26, ''), NULLIF($27, ''), NULLIF($28, ''), $29, 'PENDING',
			$30, $31, $32, $33
		) RETURNING id, status, submitted_at`,
		regNo, userID, req.CategoryID,
		req.FullName, req.GuardianName, parsedDOB, req.Gender,
		req.AltMobile, req.GovIDType, req.GovIDLast4, req.SocialCategory,
		req.AddressFull, resolvedDistrict, cleanSubDivision, cleanVillage,
		sanitizeInputMax(req.DistrictStatePin, 150), req.PreferredTrainingDistrict,
		req.HighestQual, sanitizeInputMax(req.InstitutionName, 200), sanitizeInputMax(req.Occupation, 20),
		sanitizeInputMax(req.PrevTraining, 300), expBytes, sanitizeInputMax(req.PreferredCentre, 150), sanitizeInputMax(req.TrainingMode, 30),
		req.BankHolderName, req.BankNameBranch, req.AccountNumber, req.IFSCCode,
		docBytes,
		potentialDuplicate, duplicateFlagReason, potentialDuplicate, matchedIDsJSON,
	).Scan(&appID, &status, &submittedAt)

	if err != nil {
		var pgErr *pgconn.PgError
		if errors.As(err, &pgErr) && pgErr.Code == "23505" {
			c.JSON(http.StatusConflict, gin.H{
				"error": "This candidate already has a pending or approved application for this category.",
				"code":  "DUPLICATE_ACTIVE_APPLICATION",
			})
			return
		}
		log.Printf("[SUBMIT ERROR] user=%s category=%d err=%v", userID, req.CategoryID, err)
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to save application. Please verify all fields and try again."})
		return
	}

	userRole := c.GetString("role")
	audit.Log(c.Request.Context(), h.DB, &userID, userRole, audit.ActionApplicationSubmit, &appID, c.ClientIP(), nil, nil, map[string]any{
		"registration_no": regNo,
		"category_id":     req.CategoryID,
	}, "SUCCESS")

	c.JSON(http.StatusCreated, gin.H{
		"message":         "Application submitted and saved successfully",
		"id":              appID,
		"registration_no": regNo,
		"status":          status,
		"submitted_at":    submittedAt.Format(time.RFC3339),
	})
}

// MyApplications returns applications for the logged-in candidate
func (h *ApplicationHandler) MyApplications(c *gin.Context) {
	userID := c.GetString("user_id")

	rows, err := h.DB.Query(c.Request.Context(), `
		SELECT a.id, a.registration_no, a.user_id, a.category_id, jc.code, jc.title,
		       a.full_name, a.guardian_name, a.dob, a.gender, COALESCE(a.gov_id_last4, ''), a.social_category,
		       COALESCE(a.district, ''), COALESCE(a.sub_division, ''), COALESCE(a.village, ''),
		       a.district_state_pin, COALESCE(a.preferred_training_district, ''),
		       a.status, a.rejection_reason, a.submitted_at, a.reviewed_at
		FROM applications a
		JOIN job_categories jc ON jc.id = a.category_id
		WHERE a.user_id = $1
		ORDER BY a.submitted_at DESC`, userID)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to fetch candidate applications"})
		return
	}
	defer rows.Close()

	var apps []gin.H
	for rows.Next() {
		var (
			id, regNo, uid, catCode, catTitle, fullName, guardianName, gender, govIDLast4, socialCat string
			district, subDivision, village, districtStatePin, prefTrainingDist, status               string
			catID                                                                                    int
			dob                                                                                      time.Time
			submittedAt                                                                              time.Time
			rejectionReason                                                                          *string
			reviewedAt                                                                               *time.Time
		)

		if err := rows.Scan(
			&id, &regNo, &uid, &catID, &catCode, &catTitle,
			&fullName, &guardianName, &dob, &gender, &govIDLast4, &socialCat,
			&district, &subDivision, &village, &districtStatePin, &prefTrainingDist,
			&status, &rejectionReason, &submittedAt, &reviewedAt,
		); err != nil {
			continue
		}

		item := gin.H{
			"id":                          id,
			"registration_no":             regNo,
			"user_id":                     uid,
			"category_id":                 catID,
			"category_code":               catCode,
			"category_title":              catTitle,
			"full_name":                   fullName,
			"guardian_name":               guardianName,
			"dob":                         dob.Format("2006-01-02"),
			"gender":                      gender,
			"gov_id_last4":                govIDLast4,
			"social_category":             socialCat,
			"district":                    district,
			"sub_division":                subDivision,
			"village":                     village,
			"district_state_pin":          districtStatePin,
			"preferred_training_district": prefTrainingDist,
			"status":                      status,
			"rejection_reason":            rejectionReason,
			"submitted_at":                submittedAt.Format(time.RFC3339),
		}
		if reviewedAt != nil {
			item["reviewed_at"] = reviewedAt.Format(time.RFC3339)
		}

		apps = append(apps, item)
	}
	if apps == nil {
		apps = []gin.H{}
	}

	c.JSON(http.StatusOK, apps)
}

// GetApprovedSlip returns full verified details for an approved application for PDF generation
func (h *ApplicationHandler) GetApprovedSlip(c *gin.Context) {
	ctx := c.Request.Context()
	appID := c.Param("id")
	if !isValidUUID(appID) {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid application ID"})
		return
	}
	userID := c.GetString("user_id")
	userRole := c.GetString("role")
	if userRole == "" {
		userRole = c.GetString("user_role")
	}

	if userID == "" {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "Unauthorized session"})
		return
	}

	isAdmin := (userRole == "SUPER_ADMIN" || userRole == "REVIEWER_ADMIN")

	query := `
		SELECT a.id, a.registration_no, a.user_id, a.category_id, jc.code, jc.title,
		       a.full_name, a.guardian_name, a.dob, a.gender, a.alt_mobile,
		       a.gov_id_type, a.gov_id_last4, a.social_category, a.address_full,
		       COALESCE(a.district, ''), COALESCE(a.sub_division, ''), COALESCE(a.village, ''),
		       a.district_state_pin, COALESCE(a.preferred_training_district, ''),
		       a.highest_qual, a.institution_name,
		       a.occupation, a.prev_training, a.preferred_centre, a.training_mode,
		       a.bank_holder_name, a.bank_name_branch, a.account_number, a.ifsc_code,
		       a.status, a.reviewed_by, a.reviewed_at, a.submitted_at
		FROM applications a
		JOIN job_categories jc ON jc.id = a.category_id
		WHERE a.id = $1
	`

	var (
		id, regNo, appUserID, catCode, catTitle, fullName, guardian, gender, govIDType, govIDLast4 string
		socialCat, addressFull, district, subDivision, village, districtState, prefTrainingDist    string
		highestQual, occupation, trainingMode, status                                              string
		catID                                                                                      int
		dob, submittedAt                                                                           time.Time
		altMobile, institutionName, prevTraining, preferredCentre                                  *string
		bankHolderName, bankNameBranch, accountNumber, ifscCode                                    *string
		reviewedBy                                                                                 *string
		reviewedAt                                                                                 *time.Time
	)

	err := h.DB.QueryRow(ctx, query, appID).Scan(
		&id, &regNo, &appUserID, &catID, &catCode, &catTitle,
		&fullName, &guardian, &dob, &gender, &altMobile,
		&govIDType, &govIDLast4, &socialCat, &addressFull,
		&district, &subDivision, &village, &districtState, &prefTrainingDist,
		&highestQual, &institutionName,
		&occupation, &prevTraining, &preferredCentre, &trainingMode,
		&bankHolderName, &bankNameBranch, &accountNumber, &ifscCode,
		&status, &reviewedBy, &reviewedAt, &submittedAt,
	)
	if err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Application record not found"})
		return
	}

	// Permission check: if regular applicant, can only download own approved application
	if !isAdmin && appUserID != userID {
		c.JSON(http.StatusForbidden, gin.H{"error": "You do not have permission to view this application"})
		return
	}

	// Status check: Must be APPROVED to download enrolment slip
	if status != "APPROVED" {
		c.JSON(http.StatusForbidden, gin.H{"error": "Enrolment slip is only accessible for approved applications."})
		return
	}

	res := gin.H{
		"id":                          id,
		"registration_no":             regNo,
		"category_id":                 catID,
		"category_code":               catCode,
		"category_title":              catTitle,
		"full_name":                   fullName,
		"guardian_name":               guardian,
		"dob":                         dob.Format("2006-01-02"),
		"gender":                      gender,
		"alt_mobile":                  altMobile,
		"gov_id_type":                 govIDType,
		"gov_id_last4":                govIDLast4,
		"social_category":             socialCat,
		"address_full":                addressFull,
		"district":                    district,
		"sub_division":                subDivision,
		"village":                     village,
		"district_state_pin":          districtState,
		"preferred_training_district": prefTrainingDist,
		"highest_qual":                highestQual,
		"institution_name":            institutionName,
		"occupation":                  occupation,
		"prev_training":               prevTraining,
		"preferred_centre":            preferredCentre,
		"training_mode":               trainingMode,
		"bank_holder_name":            bankHolderName,
		"bank_name_branch":            bankNameBranch,
		"account_number":              maskAccountNumber(accountNumber),
		"ifsc_code":                   ifscCode,
		"status":                      status,
		"submitted_at":                submittedAt.Format(time.RFC3339),
		"reviewed_by":                 reviewedBy,
	}
	if reviewedAt != nil {
		res["reviewed_at"] = reviewedAt.Format(time.RFC3339)
	}

	c.JSON(http.StatusOK, res)
}

// UploadFile handles candidate document uploads with file type, size, and content magic bytes validation
func (h *ApplicationHandler) UploadFile(c *gin.Context) {
	if strings.TrimSpace(h.SkynetUploadToken) == "" {
		c.JSON(http.StatusServiceUnavailable, gin.H{
			"error": "Remote document storage is not configured. Please contact support.",
			"code":  "SKYNET_STORAGE_UNAVAILABLE",
		})
		return
	}

	file, err := c.FormFile("file")
	if err != nil {
		file, err = c.FormFile("document")
	}
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "No file uploaded. Please select a valid document or image."})
		return
	}

	// 1. Enforce strictly below 5MB limit and reject empty files
	const maxFileSize = 5 * 1024 * 1024
	if file.Size <= 0 || file.Size >= maxFileSize {
		c.JSON(http.StatusBadRequest, gin.H{"error": "File size must be greater than 0 bytes and below 5MB. Please compress or choose a smaller file."})
		return
	}

	// 2. Validate declared extension
	ext := strings.ToLower(filepath.Ext(file.Filename))
	allowed := map[string]bool{
		".jpg":  true,
		".jpeg": true,
		".png":  true,
		".webp": true,
		".pdf":  true,
	}
	if !allowed[ext] {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid file format. Only JPG, PNG, WEBP, and PDF documents are accepted."})
		return
	}

	// 3. Inspect real content bytes (magic numbers) to prevent disguised executable/script uploads
	src, err := file.Open()
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Failed to read uploaded file stream."})
		return
	}
	defer src.Close()

	header := make([]byte, 512)
	n, _ := src.Read(header)
	header = header[:n]

	detectedType := http.DetectContentType(header)
	validContent := false

	switch ext {
	case ".jpg", ".jpeg":
		if detectedType == "image/jpeg" || (len(header) >= 3 && header[0] == 0xFF && header[1] == 0xD8 && header[2] == 0xFF) {
			validContent = true
		}
	case ".png":
		if detectedType == "image/png" || (len(header) >= 8 && string(header[:8]) == "\x89PNG\r\n\x1a\n") {
			validContent = true
		}
	case ".webp":
		if detectedType == "image/webp" || (len(header) >= 12 && string(header[:4]) == "RIFF" && string(header[8:12]) == "WEBP") {
			validContent = true
		}
	case ".pdf":
		if strings.HasPrefix(detectedType, "application/pdf") || (len(header) >= 5 && string(header[:5]) == "%PDF-") {
			validContent = true
		}
	}

	if !validContent {
		c.JSON(http.StatusBadRequest, gin.H{
			"error": "File content does not match the declared file extension or contains unsupported binary data.",
			"code":  "INVALID_FILE_CONTENT",
		})
		return
	}

	// The file bytes go directly to Skynet; the backend never writes uploads to disk.
	remoteFile, err := file.Open()
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Failed to read uploaded file stream."})
		return
	}
	defer remoteFile.Close()
	remoteName, err := skynet.New(h.SkynetUploadURL, h.SkynetUploadToken).Upload(
		c.Request.Context(), filepath.Base(file.Filename), remoteFile,
	)
	if err != nil {
		c.JSON(http.StatusBadGateway, gin.H{"error": "Remote document upload failed. Please retry."})
		return
	}

	userID := c.GetString("user_id")
	userRole := c.GetString("role")

	// Track file ownership in PostgreSQL for IDOR protection on retrieval
	if h.DB != nil && userID != "" {
		if _, err := h.DB.Exec(c.Request.Context(), `
			INSERT INTO uploaded_files (filename, user_id, content_type, size_bytes)
			VALUES ($1, $2, $3, $4)
			ON CONFLICT (filename) DO NOTHING
		`, remoteName, userID, detectedType, file.Size); err != nil {
			log.Printf("[UPLOAD ORPHAN] Failed to persist uploaded_files record for remote=%s user=%s err=%v", remoteName, userID, err)
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Document uploaded but its association could not be saved. Please contact support."})
			return
		}
	}

	var uID *string
	if userID != "" {
		uID = &userID
	}
	audit.Log(c.Request.Context(), h.DB, uID, userRole, audit.ActionDocumentUploaded, nil, c.ClientIP(), nil, nil, map[string]any{
		"filename":  filepath.Base(file.Filename),
		"stored_as": remoteName,
		"size":      file.Size,
		"ext":       ext,
	}, "SUCCESS")

	c.JSON(http.StatusOK, gin.H{
		"url":       "/uploads/" + remoteName,
		"filename":  remoteName,
		"size":      file.Size,
		"extension": ext,
		"message":   "File verified and uploaded successfully",
	})
}

// ServeUploadedFile serves uploaded documents ONLY to the file owner or authorized Administrators (prevents IDOR & XSS).
func (h *ApplicationHandler) ServeUploadedFile(c *gin.Context) {
	filename := filepath.Base(c.Param("filename"))
	if !safeUploadFileRegex.MatchString(filename) {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid file identifier"})
		return
	}

	userID := c.GetString("user_id")
	userRole := c.GetString("role")
	isAdmin := userRole == "SUPER_ADMIN" || userRole == "REVIEWER_ADMIN"

	if userID == "" {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "Authentication required to access uploaded documents"})
		return
	}

	if !isAdmin && h.DB != nil {
		ctx := c.Request.Context()
		var ownerID string
		err := h.DB.QueryRow(ctx, `SELECT user_id FROM uploaded_files WHERE filename = $1`, filename).Scan(&ownerID)
		authorized := err == nil && ownerID == userID

		if !authorized {
			// Fallback check: verify whether the file URL belongs to an application owned by this user
			var count int
			_ = h.DB.QueryRow(ctx, `
				SELECT COUNT(*) FROM applications
				WHERE user_id = $1 AND documents::text LIKE $2
			`, userID, "%/uploads/"+filename+"%").Scan(&count)
			authorized = count > 0
		}

		if !authorized {
			audit.Log(ctx, h.DB, &userID, userRole, audit.ActionAccessDenied, nil, c.ClientIP(), nil, nil, map[string]any{
				"attempted_file": filename,
				"reason":         "IDOR attempt on uploaded PII document",
			}, "DENIED")
			c.JSON(http.StatusForbidden, gin.H{"error": "You do not have permission to access this document."})
			return
		}
	}

	ext := strings.ToLower(filepath.Ext(filename))
	fallbackContentType := "application/octet-stream"
	switch ext {
	case ".jpg", ".jpeg":
		fallbackContentType = "image/jpeg"
	case ".png":
		fallbackContentType = "image/png"
	case ".webp":
		fallbackContentType = "image/webp"
	case ".pdf":
		fallbackContentType = "application/pdf"
	}

	if strings.TrimSpace(h.SkynetUploadToken) == "" {
		c.JSON(http.StatusServiceUnavailable, gin.H{"error": "Remote document storage is not configured.", "code": "SKYNET_STORAGE_UNAVAILABLE"})
		return
	}
	response, err := skynet.New(h.SkynetUploadURL, h.SkynetUploadToken).Fetch(c.Request.Context(), filename)
	if err != nil {
		c.JSON(http.StatusBadGateway, gin.H{"error": "Remote document storage could not be reached."})
		return
	}
	defer response.Body.Close()
	if response.StatusCode == http.StatusNotFound {
		c.JSON(http.StatusNotFound, gin.H{"error": "Uploaded document not found in remote storage."})
		return
	}
	if response.StatusCode != http.StatusOK {
		c.JSON(http.StatusBadGateway, gin.H{"error": "Remote document storage failed to retrieve the document."})
		return
	}
	contentType := response.Header.Get("Content-Type")
	if contentType == "" || contentType == "application/octet-stream" {
		contentType = fallbackContentType
	}

	disposition := "inline"
	downloadParam := strings.ToLower(strings.TrimSpace(c.Query("download")))
	if downloadParam == "1" || downloadParam == "true" {
		disposition = "attachment"
	}

	c.Header("X-Content-Type-Options", "nosniff")
	c.Header("Cache-Control", "private, no-store")
	c.Header("Content-Disposition", fmt.Sprintf("%s; filename=%q", disposition, filename))
	c.Header("Content-Type", contentType)
	c.DataFromReader(http.StatusOK, response.ContentLength, contentType, response.Body, nil)
}

// GetApplicationDossier returns full editable candidate dossier for the Registration Update Form
func (h *ApplicationHandler) GetApplicationDossier(c *gin.Context) {
	ctx := c.Request.Context()
	appID := c.Param("id")
	if !isValidUUID(appID) {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid application ID"})
		return
	}
	userID := c.GetString("user_id")
	userRole := c.GetString("role")
	isAdmin := (userRole == "SUPER_ADMIN" || userRole == "REVIEWER_ADMIN")

	query := `
		SELECT a.id, a.registration_no, a.user_id, a.category_id, jc.code, jc.title,
		       a.full_name, a.guardian_name, a.dob, a.gender, a.alt_mobile,
		       a.gov_id_type, a.gov_id_last4, a.social_category, a.address_full,
		       COALESCE(a.district, ''), COALESCE(a.sub_division, ''), COALESCE(a.village, ''),
		       a.district_state_pin, COALESCE(a.preferred_training_district, ''),
		       a.highest_qual, a.institution_name,
		       a.occupation, a.prev_training, a.prior_experience, a.preferred_centre, a.training_mode,
		       a.bank_holder_name, a.bank_name_branch, a.account_number, a.ifsc_code,
		       a.documents, a.status, a.rejection_reason, a.submitted_at
		FROM applications a
		JOIN job_categories jc ON jc.id = a.category_id
		WHERE a.id = $1
	`

	var (
		id, regNo, appUserID, catCode, catTitle, fullName, guardian, gender, govIDType, govIDLast4 string
		socialCat, addressFull, district, subDivision, village, districtState, prefTrainingDist    string
		highestQual, occupation, trainingMode, status                                              string
		catID                                                                                      int
		dob, submittedAt                                                                           time.Time
		altMobile, institutionName, prevTraining, preferredCentre                                  *string
		bankHolderName, bankNameBranch, accountNumber, ifscCode, rejectionReason                   *string
		priorExpRaw, documentsRaw                                                                  []byte
	)

	err := h.DB.QueryRow(ctx, query, appID).Scan(
		&id, &regNo, &appUserID, &catID, &catCode, &catTitle,
		&fullName, &guardian, &dob, &gender, &altMobile,
		&govIDType, &govIDLast4, &socialCat, &addressFull,
		&district, &subDivision, &village, &districtState, &prefTrainingDist,
		&highestQual, &institutionName,
		&occupation, &prevTraining, &priorExpRaw, &preferredCentre, &trainingMode,
		&bankHolderName, &bankNameBranch, &accountNumber, &ifscCode,
		&documentsRaw, &status, &rejectionReason, &submittedAt,
	)
	if err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Application record not found"})
		return
	}

	if !isAdmin && appUserID != userID {
		c.JSON(http.StatusForbidden, gin.H{"error": "Permission denied"})
		return
	}

	docs := map[string]string{}
	if len(documentsRaw) > 0 {
		_ = json.Unmarshal(documentsRaw, &docs)
	}

	priorExp := map[string]interface{}{}
	if len(priorExpRaw) > 0 {
		_ = json.Unmarshal(priorExpRaw, &priorExp)
	}

	res := gin.H{
		"id":                          id,
		"category_id":                 catID,
		"category_code":               catCode,
		"category_title":              catTitle,
		"full_name":                   fullName,
		"guardian_name":               guardian,
		"dob":                         dob.Format("2006-01-02"),
		"gender":                      gender,
		"alt_mobile":                  altMobile,
		"gov_id_type":                 govIDType,
		"gov_id_last4":                govIDLast4,
		"social_category":             socialCat,
		"address_full":                addressFull,
		"district":                    district,
		"sub_division":                subDivision,
		"village":                     village,
		"district_state_pin":          districtState,
		"preferred_training_district": prefTrainingDist,
		"highest_qual":                highestQual,
		"institution_name":            institutionName,
		"occupation":                  occupation,
		"prev_training":               prevTraining,
		"prior_experience":            priorExp,
		"preferred_centre":            preferredCentre,
		"training_mode":               trainingMode,
		"bank_holder_name":            bankHolderName,
		"bank_name_branch":            bankNameBranch,
		"account_number":              maskAccountNumber(accountNumber),
		"ifsc_code":                   ifscCode,
		"documents":                   docs,
		"status":                      status,
		"rejection_reason":            rejectionReason,
		"submitted_at":                submittedAt.Format(time.RFC3339),
		"registration_no":             regNo,
	}

	c.JSON(http.StatusOK, res)
}

// UpdateApplication allows candidate to update their pending admission enrolment dossier
func (h *ApplicationHandler) UpdateApplication(c *gin.Context) {
	ctx := c.Request.Context()
	appID := c.Param("id")
	if !isValidUUID(appID) {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid application ID"})
		return
	}
	userID := c.GetString("user_id")
	userRole := c.GetString("role")
	isAdmin := (userRole == "SUPER_ADMIN" || userRole == "REVIEWER_ADMIN")

	var currentUserID string
	var currentStatus string
	err := h.DB.QueryRow(ctx, `SELECT user_id, status FROM applications WHERE id = $1`, appID).
		Scan(&currentUserID, &currentStatus)
	if err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Application record not found"})
		return
	}

	if !isAdmin && currentUserID != userID {
		c.JSON(http.StatusForbidden, gin.H{"error": "You do not have permission to modify this application"})
		return
	}

	if !isAdmin {
		audit.Log(ctx, h.DB, &userID, userRole, audit.ActionAccessDenied, &appID, c.ClientIP(), nil, nil, map[string]any{
			"reason": "Candidate attempted to modify finalized submitted application",
		}, "DENIED")
		c.JSON(http.StatusForbidden, gin.H{
			"error": "Once submitted, applications are strictly view-only and cannot be edited or modified.",
			"code":  "APPLICATION_READ_ONLY",
		})
		return
	}

	var req SubmitApplicationPayload
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid application update data."})
		return
	}

	// Validate DOB if given
	var parsedDOB *time.Time
	if strings.TrimSpace(req.DOB) != "" {
		t, err := time.Parse("2006-01-02", strings.TrimSpace(req.DOB))
		if err != nil {
			c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid Date of Birth format. Please use YYYY-MM-DD."})
			return
		}
		if errMsg := validateApplicantDOBRange(t); errMsg != "" {
			c.JSON(http.StatusBadRequest, gin.H{"error": errMsg})
			return
		}
		parsedDOB = &t
	}

	// Preserve / merge documents
	if req.Documents == nil {
		req.Documents = make(map[string]string)
	}
	if req.PhotographURL != "" {
		req.Documents["photograph"] = req.PhotographURL
	}
	if req.Documents != nil {
		sanitizedDocs := make(map[string]string)
		for k, v := range req.Documents {
			if !allowedDocKeys[k] {
				respondSubmitFieldError(c, "id_proof", "Unsupported document field supplied.")
				return
			}
			trimmedVal := strings.TrimSpace(v)
			if trimmedVal == "" {
				continue
			}
			if k == "other_doc_label" {
				sanitizedDocs[k] = sanitizeInputMax(trimmedVal, 120)
				continue
			}
			if !safeUploadURLRegex.MatchString(trimmedVal) {
				respondSubmitFieldError(c, k, "Invalid document URL format. Please re-upload your document.")
				return
			}
			sanitizedDocs[k] = trimmedVal
		}
		req.Documents = sanitizedDocs
	}
	docBytes, _ := json.Marshal(req.Documents)

	expData := map[string]interface{}{}
	if req.RelevantExp != "" {
		expData["has_experience"] = true
		expData["details"] = req.RelevantExp
	}
	expBytes, _ := json.Marshal(expData)

	_, err = h.DB.Exec(ctx, `
		UPDATE applications SET
			full_name = COALESCE(NULLIF($1, ''), full_name),
			guardian_name = COALESCE(NULLIF($2, ''), guardian_name),
			dob = COALESCE($3, dob),
			gender = COALESCE(NULLIF($4, ''), gender),
			alt_mobile = $5,
			gov_id_type = COALESCE(NULLIF($6, ''), gov_id_type),
			gov_id_last4 = COALESCE(NULLIF($7, ''), gov_id_last4),
			social_category = COALESCE(NULLIF($8, ''), social_category),
			address_full = COALESCE(NULLIF($9, ''), address_full),
			district_state_pin = COALESCE(NULLIF($10, ''), district_state_pin),
			highest_qual = COALESCE(NULLIF($11, ''), highest_qual),
			institution_name = $12,
			occupation = COALESCE(NULLIF($13, ''), occupation),
			prev_training = $14,
			prior_experience = CASE WHEN $15::jsonb != '{}'::jsonb THEN $15::jsonb ELSE prior_experience END,
			preferred_centre = $16,
			training_mode = COALESCE(NULLIF($17, ''), training_mode),
			bank_holder_name = $18,
			bank_name_branch = $19,
			account_number = $20,
			ifsc_code = $21,
			documents = CASE WHEN $22::jsonb != '{}'::jsonb THEN $22::jsonb ELSE documents END,
			sub_division = COALESCE(NULLIF($23, ''), sub_division),
			village = COALESCE(NULLIF($24, ''), village),
			preferred_training_district = COALESCE(NULLIF($25, ''), preferred_training_district)
		WHERE id = $26
	`,
		strings.TrimSpace(req.FullName), strings.TrimSpace(req.GuardianName),
		parsedDOB, req.Gender,
		strings.TrimSpace(req.AltMobile), req.GovIDType, strings.TrimSpace(req.GovIDLast4), req.SocialCategory,
		strings.TrimSpace(req.AddressFull), strings.TrimSpace(req.DistrictStatePin),
		req.HighestQual, strings.TrimSpace(req.InstitutionName), req.Occupation,
		strings.TrimSpace(req.PrevTraining), expBytes, strings.TrimSpace(req.PreferredCentre), req.TrainingMode,
		strings.TrimSpace(req.BankHolderName), strings.TrimSpace(req.BankNameBranch),
		strings.TrimSpace(req.AccountNumber), strings.TrimSpace(req.IFSCCode),
		docBytes, sanitizeInputMax(req.SubDivision, 100), sanitizeInputMax(req.Village, 120),
		sanitizeInputMax(req.PreferredTrainingDistrict, 80), appID,
	)

	if err != nil {
		log.Printf("[UPDATE APPLICATION ERROR] app=%s err=%v", appID, err)
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to update application."})
		return
	}

	if isAdmin {
		adminID := c.GetString("user_id")
		var aID *string
		if adminID != "" {
			aID = &adminID
		}
		audit.LogDetailed(
			ctx,
			h.DB,
			aID,
			userRole,
			audit.ActionApplicationDossierUpdated,
			&appID,
			"application",
			c.ClientIP(),
			c.GetHeader("User-Agent"),
			map[string]any{"status": currentStatus},
			map[string]any{"full_name": req.FullName, "highest_qual": req.HighestQual},
			map[string]any{"app_id": appID, "updated_by": userRole},
			"SUCCESS",
		)
	}

	c.JSON(http.StatusOK, gin.H{
		"message": "Enrolment dossier updated successfully",
		"id":      appID,
	})
}

// ---------------------------------------------------------------------------
// Tiered Global Duplicate Candidate Detection
// ---------------------------------------------------------------------------

type duplicateCandidateMatch struct {
	Reason         string `json:"reason"`
	SameAccount    bool   `json:"same_account"`
	Status         string `json:"status"`
	RegistrationNo string `json:"registration_no,omitempty"`
	ID             string `json:"id,omitempty"`
	FullName       string `json:"full_name,omitempty"`
	SubmittedAt    string `json:"submitted_at,omitempty"`
}

type duplicateCheckResult struct {
	Level          string                    `json:"level"` // "none" | "soft_warning" | "hard_block"
	Reason         string                    `json:"reason,omitempty"`
	SameAccount    bool                      `json:"same_account"`
	ExistingStatus string                    `json:"existing_status,omitempty"`
	ExistingID     string                    `json:"existing_id,omitempty"`
	ExistingRegNo  string                    `json:"existing_registration_no,omitempty"`
	Matches        []duplicateCandidateMatch `json:"matches,omitempty"`
	MatchedIDs     []string                  `json:"-"`
}

func normalizeIdentityText(s string) string {
	s = strings.ToLower(strings.TrimSpace(s))
	s = strings.ReplaceAll(s, ".", " ")
	s = strings.ReplaceAll(s, ",", " ")
	return strings.Join(strings.Fields(s), " ")
}

func normalizeGovIDLast4(s string) string {
	s = strings.ToUpper(strings.TrimSpace(s))
	s = strings.ReplaceAll(s, " ", "")
	s = strings.ReplaceAll(s, "-", "")
	return s
}

func maskNameForPrivacy(name string) string {
	parts := strings.Fields(strings.TrimSpace(name))
	if len(parts) == 0 {
		return "Candidate"
	}
	for i, p := range parts {
		r := []rune(p)
		if len(r) <= 2 {
			parts[i] = string(r[0]) + "*"
		} else {
			parts[i] = string(r[:2]) + strings.Repeat("*", len(r)-2)
		}
	}
	return strings.Join(parts, " ")
}

func (h *ApplicationHandler) checkDuplicateCandidate(
	ctx context.Context,
	userID string,
	categoryID int,
	fullName, guardianName, dobISO, govIDLast4, village, district string,
) (duplicateCheckResult, error) {
	res := duplicateCheckResult{Level: "none"}
	if categoryID <= 0 || strings.TrimSpace(dobISO) == "" {
		return res, nil
	}

	normName := normalizeIdentityText(fullName)
	normGuardian := normalizeIdentityText(guardianName)
	normLast4 := normalizeGovIDLast4(govIDLast4)
	normVillage := normalizeIdentityText(village)
	normDistrict := normalizeIdentityText(district)

	// 1. Hard block: global active match on (category_id, normalized full_name, dob, gov_id_last4).
	if normName != "" && normLast4 != "" {
		var existingID, existingRegNo, existingUserID, existingStatus string
		err := h.DB.QueryRow(ctx, `
			SELECT id, registration_no, user_id, status
			FROM applications
			WHERE category_id = $1
			  AND REGEXP_REPLACE(LOWER(TRIM(REPLACE(REPLACE(full_name, '.', ' '), ',', ' '))), '\s+', ' ', 'g') = $2
			  AND dob = $3::date
			  AND REPLACE(REPLACE(UPPER(TRIM(gov_id_last4)), ' ', ''), '-', '') = $4
			  AND status IN ('PENDING', 'APPROVED')
			ORDER BY submitted_at DESC
			LIMIT 1`,
			categoryID, normName, dobISO, normLast4,
		).Scan(&existingID, &existingRegNo, &existingUserID, &existingStatus)
		if err == nil {
			res.Level = "hard_block"
			res.Reason = "EXACT_IDENTITY_MATCH"
			res.SameAccount = (existingUserID == userID)
			if res.SameAccount {
				res.ExistingStatus = existingStatus
				res.ExistingID = existingID
				res.ExistingRegNo = existingRegNo
			}
			return res, nil
		}
	}

	// 2. Soft warning: filter candidates inside SQL WHERE before LIMIT so common DOBs don't drop matches.
	rows, err := h.DB.Query(ctx, `
		SELECT id, registration_no, user_id, full_name, COALESCE(guardian_name, ''),
		       REPLACE(REPLACE(UPPER(TRIM(COALESCE(gov_id_last4, ''))), ' ', ''), '-', ''),
		       COALESCE(village, ''), COALESCE(district, ''),
		       status, submitted_at
		FROM applications
		WHERE category_id = $1
		  AND dob = $2::date
		  AND status IN ('PENDING', 'APPROVED')
		  AND (
		      ($3 <> '' AND REPLACE(REPLACE(UPPER(TRIM(COALESCE(gov_id_last4, ''))), ' ', ''), '-', '') = $3)
		      OR ($4 <> '' AND REGEXP_REPLACE(LOWER(TRIM(REPLACE(REPLACE(full_name, '.', ' '), ',', ' '))), '\s+', ' ', 'g') = $4)
		  )
		ORDER BY submitted_at DESC
		LIMIT 50`,
		categoryID, dobISO, normLast4, normName,
	)
	if err != nil {
		return res, err
	}
	defer rows.Close()

	reasonsSeen := map[string]bool{}
	for rows.Next() {
		var id, regNo, ownerID, mName, mGuardian, mLast4, mVillage, mDistrict, mStatus string
		var mSubmitted time.Time
		if scanErr := rows.Scan(&id, &regNo, &ownerID, &mName, &mGuardian, &mLast4, &mVillage, &mDistrict, &mStatus, &mSubmitted); scanErr != nil {
			continue
		}
		mNormName := normalizeIdentityText(mName)
		mNormGuardian := normalizeIdentityText(mGuardian)
		mNormVillage := normalizeIdentityText(mVillage)
		mNormDistrict := normalizeIdentityText(mDistrict)

		var reason string
		switch {
		case normLast4 != "" && mLast4 == normLast4:
			reason = "LAST4_DOB_MATCH"
		case normName != "" && mNormName == normName && normGuardian != "" && mNormGuardian == normGuardian:
			reason = "NAME_DOB_FATHER_MATCH"
		case normName != "" && mNormName == normName && ((normVillage != "" && mNormVillage == normVillage) || (normDistrict != "" && mNormDistrict == normDistrict)):
			reason = "NAME_DOB_LOCATION_MATCH"
		}
		if reason == "" {
			continue
		}
		reasonsSeen[reason] = true
		res.MatchedIDs = append(res.MatchedIDs, id)
		sameAccount := ownerID == userID
		match := duplicateCandidateMatch{
			Reason:      reason,
			SameAccount: sameAccount,
		}
		if sameAccount {
			match.ID = id
			match.RegistrationNo = regNo
			match.FullName = mName
			match.Status = mStatus
			match.SubmittedAt = mSubmitted.Format("2006-01-02")
		}
		res.Matches = append(res.Matches, match)
	}

	if len(res.Matches) > 0 {
		res.Level = "soft_warning"
		reasons := make([]string, 0, len(reasonsSeen))
		for r := range reasonsSeen {
			reasons = append(reasons, r)
		}
		res.Reason = strings.Join(reasons, ", ")
	}
	return res, nil
}

// CheckDuplicate performs a pre-submit tiered duplicate check for a candidate in a category.
func (h *ApplicationHandler) CheckDuplicate(c *gin.Context) {
	userID := c.GetString("user_id")
	var req struct {
		CategoryID   int    `json:"category_id"`
		FullName     string `json:"full_name"`
		GuardianName string `json:"guardian_name"`
		FatherName   string `json:"father_name"`
		DOB          string `json:"dob"`
		GovIDLast4   string `json:"gov_id_last4"`
		Village      string `json:"village"`
		District     string `json:"district"`
	}
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid request payload"})
		return
	}
	guardian := req.GuardianName
	if strings.TrimSpace(guardian) == "" {
		guardian = req.FatherName
	}
	dobISO := strings.TrimSpace(req.DOB)
	parsedDOB, err := time.Parse("2006-01-02", dobISO)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "A valid date of birth (YYYY-MM-DD) is required for duplicate check."})
		return
	}
	if req.CategoryID <= 0 || strings.TrimSpace(req.FullName) == "" || len(normalizeGovIDLast4(req.GovIDLast4)) != 4 {
		c.JSON(http.StatusBadRequest, gin.H{"error": "category_id, full_name, dob, and 4-character gov_id_last4 are required."})
		return
	}
	dobISO = parsedDOB.Format("2006-01-02")

	res, err := h.checkDuplicateCandidate(
		c.Request.Context(),
		userID,
		req.CategoryID,
		req.FullName,
		guardian,
		dobISO,
		req.GovIDLast4,
		req.Village,
		req.District,
	)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to check for duplicate applications"})
		return
	}
	c.JSON(http.StatusOK, res)
}
