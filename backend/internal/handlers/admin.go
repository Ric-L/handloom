package handlers

import (
	"archive/zip"
	"bytes"
	"context"
	"encoding/csv"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"path/filepath"
	"sort"
	"strconv"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/jackc/pgx/v5/pgxpool"
	"handloom-portal/internal/audit"
	"handloom-portal/internal/models"
	"handloom-portal/internal/skynet"
)

type AdminHandler struct {
	DB                *pgxpool.Pool
	SkynetUploadURL   string
	SkynetUploadToken string
}

// Metrics returns live counters and per-category capacity breakdowns
func (h *AdminHandler) Metrics(c *gin.Context) {
	ctx := context.Background()

	var total, pending, approved, rejected int
	_ = h.DB.QueryRow(ctx, `SELECT COUNT(*) FROM applications`).Scan(&total)
	_ = h.DB.QueryRow(ctx, `SELECT COUNT(*) FROM applications WHERE status='PENDING'`).Scan(&pending)
	_ = h.DB.QueryRow(ctx, `SELECT COUNT(*) FROM applications WHERE status='APPROVED'`).Scan(&approved)
	_ = h.DB.QueryRow(ctx, `SELECT COUNT(*) FROM applications WHERE status='REJECTED'`).Scan(&rejected)

	rows, err := h.DB.Query(ctx, `
		SELECT jc.id, jc.code, jc.title, jc.approval_limit, jc.approved_count, jc.is_approval_open,
		       COUNT(a.id) FILTER (WHERE a.status = 'PENDING') AS pending_count
		FROM job_categories jc
		LEFT JOIN applications a ON a.category_id = jc.id
		GROUP BY jc.id, jc.code, jc.title, jc.approval_limit, jc.approved_count, jc.is_approval_open
		ORDER BY jc.id ASC`)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to calculate category metrics"})
		return
	}
	defer rows.Close()

	var categories []models.CategoryMetric
	for rows.Next() {
		var m models.CategoryMetric
		if err := rows.Scan(&m.CategoryID, &m.Code, &m.Title, &m.ApprovalLimit, &m.ApprovedCount, &m.IsApprovalOpen, &m.PendingCount); err != nil {
			continue
		}
		m.RemainingQuota = m.ApprovalLimit - m.ApprovedCount
		if m.RemainingQuota < 0 {
			m.RemainingQuota = 0
		}
		categories = append(categories, m)
	}
	if categories == nil {
		categories = []models.CategoryMetric{}
	}

	// Aggregate district-wise application counts from actual applications data
	districtMap := make(map[string]*models.DistrictMetric, len(ManipurDistricts)+1)
	for _, d := range ManipurDistricts {
		districtMap[d] = &models.DistrictMetric{District: d}
	}

	distRows, err := h.DB.Query(ctx, `
		SELECT COALESCE(a.district, ''), a.district_state_pin, a.address_full, COALESCE(u.district, ''), a.status
		FROM applications a
		LEFT JOIN users u ON u.id = a.user_id`)
	if err == nil {
		defer distRows.Close()
		for distRows.Next() {
			var appDist, distStatePin, addrFull, userDist, appStatus string
			if scanErr := distRows.Scan(&appDist, &distStatePin, &addrFull, &userDist, &appStatus); scanErr != nil {
				continue
			}
			resolved := ResolveDistrictFromTexts(appDist, distStatePin, addrFull, userDist)
			dm, exists := districtMap[resolved]
			if !exists {
				dm = &models.DistrictMetric{District: resolved}
				districtMap[resolved] = dm
			}
			dm.TotalApplied++
			switch appStatus {
			case "PENDING":
				dm.Pending++
			case "APPROVED":
				dm.Approved++
			case "REJECTED":
				dm.Rejected++
			}
		}
	}

	districts := make([]models.DistrictMetric, 0, len(districtMap))
	for _, d := range ManipurDistricts {
		districts = append(districts, *districtMap[d])
	}
	if other, ok := districtMap["Other / Unspecified"]; ok && other.TotalApplied > 0 {
		districts = append(districts, *other)
	}

	c.JSON(http.StatusOK, models.AdminMetricsResponse{
		TotalApplied: total,
		Pending:      pending,
		Approved:     approved,
		Rejected:     rejected,
		Categories:   categories,
		Districts:    districts,
	})
}

func buildApplicationFilterWhere(c *gin.Context) (string, []interface{}, int, string) {
	categoryIDStr := strings.TrimSpace(c.Query("category_id"))
	status := strings.ToUpper(strings.TrimSpace(c.Query("status")))
	district := strings.TrimSpace(c.Query("district"))
	subDivision := strings.TrimSpace(c.Query("sub_division"))
	village := strings.TrimSpace(c.Query("village"))
	socialCategory := strings.ToUpper(strings.TrimSpace(c.Query("social_category")))
	prefTrainingDist := strings.TrimSpace(c.Query("preferred_training_district"))
	searchQuery := strings.TrimSpace(c.Query("search_query"))
	if searchQuery == "" {
		searchQuery = strings.TrimSpace(c.Query("search"))
	}

	if status != "" && status != "ALL" && !isAllowedValue(status, "APPROVED", "PENDING", "REJECTED") {
		return "", nil, 0, "Invalid status filter. Allowed: ALL, APPROVED, PENDING, REJECTED."
	}

	baseWhere := " WHERE 1=1"
	args := []interface{}{}
	argIdx := 1

	if categoryIDStr != "" {
		if catID, err := strconv.Atoi(categoryIDStr); err == nil && catID > 0 {
			baseWhere += fmt.Sprintf(" AND a.category_id = $%d", argIdx)
			args = append(args, catID)
			argIdx++
		}
	}

	if status != "" && status != "ALL" {
		baseWhere += fmt.Sprintf(" AND a.status = $%d", argIdx)
		args = append(args, status)
		argIdx++
	}

	if district != "" && !strings.EqualFold(district, "ALL") {
		baseWhere += fmt.Sprintf(" AND (COALESCE(a.district, '') ILIKE $%d OR a.district_state_pin ILIKE $%d OR a.address_full ILIKE $%d)", argIdx, argIdx, argIdx)
		args = append(args, "%"+district+"%")
		argIdx++
	}

	if subDivision != "" {
		baseWhere += fmt.Sprintf(" AND (COALESCE(a.sub_division, '') ILIKE $%d OR a.address_full ILIKE $%d OR a.district_state_pin ILIKE $%d)", argIdx, argIdx, argIdx)
		args = append(args, "%"+subDivision+"%")
		argIdx++
	}

	if village != "" {
		baseWhere += fmt.Sprintf(" AND (COALESCE(a.village, '') ILIKE $%d OR a.address_full ILIKE $%d)", argIdx, argIdx)
		args = append(args, "%"+village+"%")
		argIdx++
	}

	if socialCategory != "" && socialCategory != "ALL" {
		baseWhere += fmt.Sprintf(" AND a.social_category = $%d", argIdx)
		args = append(args, socialCategory)
		argIdx++
	}

	if prefTrainingDist != "" && !strings.EqualFold(prefTrainingDist, "ALL") {
		baseWhere += fmt.Sprintf(" AND COALESCE(a.preferred_training_district, '') ILIKE $%d", argIdx)
		args = append(args, "%"+prefTrainingDist+"%")
		argIdx++
	}

	if searchQuery != "" {
		baseWhere += fmt.Sprintf(" AND (a.registration_no ILIKE $%d OR a.full_name ILIKE $%d OR a.guardian_name ILIKE $%d OR COALESCE(a.alt_mobile, '') ILIKE $%d)", argIdx, argIdx, argIdx, argIdx)
		args = append(args, "%"+searchQuery+"%")
		argIdx++
	}

	if strings.EqualFold(c.Query("potential_duplicate"), "true") {
		baseWhere += " AND a.potential_duplicate = TRUE"
	}

	return baseWhere, args, argIdx, ""
}

// ListApplications provides a paginated, filtered list of candidate registrations
func (h *AdminHandler) ListApplications(c *gin.Context) {
	if !checkAdminPermission(c.Request.Context(), h.DB, c.GetString("user_id"), c.GetString("role"), "can_review") {
		c.JSON(http.StatusForbidden, gin.H{"error": "Your administrator account does not have permission to view applications."})
		return
	}
	ctx := c.Request.Context()

	page, _ := strconv.Atoi(c.DefaultQuery("page", "1"))
	pageSize, _ := strconv.Atoi(c.DefaultQuery("page_size", "20"))
	if page < 1 {
		page = 1
	}
	if pageSize < 1 || pageSize > 100 {
		pageSize = 20
	}
	offset := (page - 1) * pageSize

	baseWhere, args, argIdx, errMsg := buildApplicationFilterWhere(c)
	if errMsg != "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": errMsg})
		return
	}

	categoryIDStr := c.Query("category_id")
	status := c.Query("status")
	district := c.Query("district")
	subDivision := c.Query("sub_division")
	village := c.Query("village")
	socialCategory := c.Query("social_category")
	prefTrainingDist := c.Query("preferred_training_district")
	searchQuery := c.Query("search_query")
	if searchQuery == "" {
		searchQuery = c.Query("search")
	}

	// Count total records
	var total int
	countQuery := "SELECT COUNT(*) FROM applications a" + baseWhere
	err := h.DB.QueryRow(ctx, countQuery, args...).Scan(&total)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to count applications"})
		return
	}

	// Select records
	dataQuery := fmt.Sprintf(`
		SELECT a.id, a.registration_no, a.user_id, a.category_id, jc.code, jc.title,
		       a.full_name, a.guardian_name, a.dob, a.gender, a.social_category,
		       COALESCE(a.district, ''), COALESCE(a.sub_division, ''), COALESCE(a.village, ''),
		       a.district_state_pin, COALESCE(a.preferred_training_district, ''),
		       a.gov_id_type, a.gov_id_last4, a.highest_qual,
		       a.training_mode, a.status, a.rejection_reason,
		       COALESCE(a.potential_duplicate, FALSE), a.duplicate_flag_reason, COALESCE(a.duplicate_acknowledged, FALSE),
		       a.submitted_at, a.reviewed_at
		FROM applications a
		JOIN job_categories jc ON jc.id = a.category_id
		%s
		ORDER BY a.submitted_at DESC
		LIMIT $%d OFFSET $%d
	`, baseWhere, argIdx, argIdx+1)

	queryArgs := append(args, pageSize, offset)
	rows, err := h.DB.Query(ctx, dataQuery, queryArgs...)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to query applications"})
		return
	}
	defer rows.Close()

	var apps []gin.H
	for rows.Next() {
		var (
			id, regNo, userID, catCode, catTitle, fullName, guardian, gender, socialCat string
			appDistrict, appSubDiv, appVillage, districtState, prefDist                 string
			govIDType, govIDLast4, highestQual, trainingMode, appStatus                 string
			catID                                                                      int
			dob                                                                        time.Time
			submittedAt                                                                time.Time
			rejectionReason                                                            *string
			potentialDuplicate, duplicateAcknowledged                                    bool
			duplicateFlagReason                                                        *string
			reviewedAt                                                                 *time.Time
		)

		err := rows.Scan(
			&id, &regNo, &userID, &catID, &catCode, &catTitle,
			&fullName, &guardian, &dob, &gender, &socialCat,
			&appDistrict, &appSubDiv, &appVillage, &districtState, &prefDist,
			&govIDType, &govIDLast4, &highestQual,
			&trainingMode, &appStatus, &rejectionReason,
			&potentialDuplicate, &duplicateFlagReason, &duplicateAcknowledged,
			&submittedAt, &reviewedAt,
		)
		if err != nil {
			continue
		}

		apps = append(apps, gin.H{
			"id":                          id,
			"registration_no":             regNo,
			"user_id":                     userID,
			"category_id":                 catID,
			"category_code":               catCode,
			"category_title":              catTitle,
			"full_name":                   fullName,
			"guardian_name":               guardian,
			"dob":                         dob.Format("2006-01-02"),
			"gender":                      gender,
			"social_category":             socialCat,
			"district":                    appDistrict,
			"sub_division":                appSubDiv,
			"village":                     appVillage,
			"district_state_pin":          districtState,
			"preferred_training_district": prefDist,
			"gov_id_type":                 govIDType,
			"gov_id_last4":                govIDLast4,
			"highest_qual":                highestQual,
			"training_mode":               trainingMode,
			"status":                      appStatus,
			"potential_duplicate":         potentialDuplicate,
			"duplicate_flag_reason":       duplicateFlagReason,
			"duplicate_acknowledged":      duplicateAcknowledged,
			"rejection_reason":            rejectionReason,
			"submitted_at":                submittedAt,
			"reviewed_at":                 reviewedAt,
		})
	}
	if apps == nil {
		apps = []gin.H{}
	}

	totalPages := (total + pageSize - 1) / pageSize
	if totalPages == 0 {
		totalPages = 1
	}

	adminID := c.GetString("user_id")
	var aID *string
	if adminID != "" {
		aID = &adminID
	}
	audit.LogDetailed(
		ctx,
		h.DB,
		aID,
		c.GetString("role"),
		audit.ActionApplicationsViewed,
		nil,
		"applications",
		c.ClientIP(),
		c.GetHeader("User-Agent"),
		nil,
		nil,
		map[string]any{
			"page":                        page,
			"page_size":                   pageSize,
			"category_id":                 categoryIDStr,
			"status":                      status,
			"district":                    district,
			"sub_division":                subDivision,
			"village":                     village,
			"preferred_training_district": prefTrainingDist,
			"social_category":             socialCategory,
			"search_query":                searchQuery,
			"total_results":               total,
		},
		"SUCCESS",
	)

	c.JSON(http.StatusOK, gin.H{
		"data":        apps,
		"total":       total,
		"page":        page,
		"page_size":   pageSize,
		"total_pages": totalPages,
	})
}

// GetApplication returns full applicant dossier and documents for review drawer
func (h *AdminHandler) GetApplication(c *gin.Context) {
	if !checkAdminPermission(c.Request.Context(), h.DB, c.GetString("user_id"), c.GetString("role"), "can_review") {
		c.JSON(http.StatusForbidden, gin.H{"error": "Your administrator account does not have permission to inspect application dossiers."})
		return
	}
	ctx := c.Request.Context()
	appID := c.Param("id")
	if !isValidUUID(appID) {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid application ID"})
		return
	}

	query := `
		SELECT a.id, a.registration_no, a.user_id, a.category_id, jc.code, jc.title,
		       jc.approval_limit, jc.approved_count, jc.is_approval_open,
		       a.full_name, a.guardian_name, a.dob, a.gender, a.alt_mobile,
		       a.gov_id_type, a.gov_id_last4, a.social_category, a.address_full,
		       COALESCE(a.district, ''), COALESCE(a.sub_division, ''), COALESCE(a.village, ''),
		       a.district_state_pin, COALESCE(a.preferred_training_district, ''),
		       a.emergency_contact, a.highest_qual, a.institution_name,
		       a.occupation, a.prev_training, a.prior_experience, a.disability_req,
		       a.preferred_centre, a.training_mode, a.bank_holder_name, a.bank_name_branch,
		       a.account_number, a.ifsc_code, a.documents, a.status,
		       a.rejection_reason,
		       COALESCE(a.potential_duplicate, FALSE), a.duplicate_flag_reason, COALESCE(a.duplicate_acknowledged, FALSE),
		       a.reviewed_by, a.reviewed_at, a.submitted_at
		FROM applications a
		JOIN job_categories jc ON jc.id = a.category_id
		WHERE a.id = $1
	`

	var (
		id, regNo, userID, catCode, catTitle, fullName, guardian, gender, govIDType, govIDLast4 string
		socialCat, addressFull, district, subDivision, village, districtState, prefTrainingDist string
		highestQual, occupation, trainingMode, status                                           string
		catID, approvalLimit, approvedCount                                                     int
		isApprovalOpen                                                                          bool
		dob, submittedAt                                                                        time.Time
		altMobile, institutionName, prevTraining, preferredCentre                               *string
		bankHolderName, bankNameBranch, accountNumber, ifscCode                                 *string
		rejectionReason, reviewedBy                                                             *string
		potentialDuplicate, duplicateAcknowledged                                               bool
		duplicateFlagReason                                                                     *string
		reviewedAt                                                                              *time.Time
		emergencyContactRaw, priorExpRaw, disabilityReqRaw, documentsRaw                        []byte
	)

	err := h.DB.QueryRow(ctx, query, appID).Scan(
		&id, &regNo, &userID, &catID, &catCode, &catTitle,
		&approvalLimit, &approvedCount, &isApprovalOpen,
		&fullName, &guardian, &dob, &gender, &altMobile,
		&govIDType, &govIDLast4, &socialCat, &addressFull,
		&district, &subDivision, &village, &districtState, &prefTrainingDist,
		&emergencyContactRaw, &highestQual, &institutionName,
		&occupation, &prevTraining, &priorExpRaw, &disabilityReqRaw,
		&preferredCentre, &trainingMode, &bankHolderName, &bankNameBranch,
		&accountNumber, &ifscCode, &documentsRaw, &status,
		&rejectionReason,
		&potentialDuplicate, &duplicateFlagReason, &duplicateAcknowledged,
		&reviewedBy, &reviewedAt, &submittedAt,
	)
	if err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Application record not found"})
		return
	}

	var emergencyContact, priorExperience, disabilityReq, documents interface{}
	_ = json.Unmarshal(emergencyContactRaw, &emergencyContact)
	_ = json.Unmarshal(priorExpRaw, &priorExperience)
	_ = json.Unmarshal(disabilityReqRaw, &disabilityReq)
	_ = json.Unmarshal(documentsRaw, &documents)

	adminID := c.GetString("user_id")
	var aID *string
	if adminID != "" {
		aID = &adminID
	}
	audit.LogDetailed(
		ctx,
		h.DB,
		aID,
		c.GetString("role"),
		audit.ActionApplicationInspected,
		&appID,
		"application",
		c.ClientIP(),
		c.GetHeader("User-Agent"),
		nil,
		nil,
		map[string]any{
			"registration_no": regNo,
			"category_code":   catCode,
			"status":          status,
		},
		"SUCCESS",
	)

	c.JSON(http.StatusOK, gin.H{
		"id":                          id,
		"registration_no":             regNo,
		"user_id":                     userID,
		"category_id":                 catID,
		"category_code":               catCode,
		"category_title":              catTitle,
		"approval_limit":              approvalLimit,
		"approved_count":              approvedCount,
		"is_approval_open":            isApprovalOpen,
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
		"emergency_contact":           emergencyContact,
		"highest_qual":       highestQual,
		"institution_name":   institutionName,
		"occupation":         occupation,
		"prev_training":      prevTraining,
		"prior_experience":   priorExperience,
		"disability_req":     disabilityReq,
		"preferred_centre":   preferredCentre,
		"training_mode":      trainingMode,
		"bank_holder_name":   bankHolderName,
		"bank_name_branch":   bankNameBranch,
		"account_number":         maskAccountNumber(accountNumber),
		"ifsc_code":              ifscCode,
		"documents":              documents,
		"potential_duplicate":    potentialDuplicate,
		"duplicate_flag_reason":  duplicateFlagReason,
		"duplicate_acknowledged": duplicateAcknowledged,
		"status":             status,
		"rejection_reason":   rejectionReason,
		"reviewed_by":        reviewedBy,
		"reviewed_at":        reviewedAt,
		"submitted_at":       submittedAt,
	})
}

// Approve atomically enforces the category quota using PostgreSQL Row-Level Lock (SELECT FOR UPDATE)
func (h *AdminHandler) Approve(c *gin.Context) {
	ctx := c.Request.Context()
	adminID := c.GetString("user_id")
	if !checkAdminPermission(ctx, h.DB, adminID, c.GetString("role"), "can_approve") {
		c.JSON(http.StatusForbidden, gin.H{"error": "Your administrator account does not have permission to approve applications."})
		return
	}
	appID := c.Param("id")
	if !isValidUUID(appID) {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid application ID"})
		return
	}
	clientIP := c.ClientIP()

	tx, err := h.DB.Begin(ctx)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to initialize atomic transaction"})
		return
	}
	defer tx.Rollback(ctx)

	// Step 1: Verify and row-lock application existence and current status
	var categoryID int
	var currentStatus string
	err = tx.QueryRow(ctx,
		`SELECT category_id, status FROM applications WHERE id = $1 FOR UPDATE`, appID,
	).Scan(&categoryID, &currentStatus)
	if err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Application not found"})
		return
	}

	if currentStatus != "PENDING" {
		c.JSON(http.StatusBadRequest, gin.H{
			"error": fmt.Sprintf("Application cannot be approved because it is already %s", currentStatus),
		})
		return
	}

	// Step 2: Row-level lock on the target job category
	var approvalLimit, approvedCount int
	var isApprovalOpen bool
	var categoryCode string
	err = tx.QueryRow(ctx,
		`SELECT code, approval_limit, approved_count, is_approval_open
		 FROM job_categories
		 WHERE id = $1 FOR UPDATE`,
		categoryID,
	).Scan(&categoryCode, &approvalLimit, &approvedCount, &isApprovalOpen)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to acquire quota lock on artisan category"})
		return
	}

	// Step 3: Hard quota enforcement check
	if !isApprovalOpen || approvedCount >= approvalLimit {
		// Rollback immediately and return HTTP 409 Conflict
		c.JSON(http.StatusConflict, gin.H{
			"error": fmt.Sprintf("Category approval quota for %s has been reached (%d/%d). Approvals are closed.", categoryCode, approvedCount, approvalLimit),
			"code":  "QUOTA_FULL",
		})
		return
	}

	// Step 4: Advance approval
	now := time.Now()
	newApprovedCount := approvedCount + 1
	newIsOpen := newApprovedCount < approvalLimit

	// Update applications atomically and verify row transition before incrementing quota
	tag, err := tx.Exec(ctx,
		`UPDATE applications
		 SET status = 'APPROVED', reviewed_by = $1, reviewed_at = $2, rejection_reason = NULL
		 WHERE id = $3 AND status = 'PENDING'`,
		adminID, now, appID,
	)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to update candidate approval status"})
		return
	}
	if tag.RowsAffected() == 0 {
		c.JSON(http.StatusConflict, gin.H{
			"error": "Application has already been reviewed and cannot be approved again.",
			"code":  "ALREADY_REVIEWED",
		})
		return
	}

	// Update category approved headcount and lock flag
	_, err = tx.Exec(ctx,
		`UPDATE job_categories
		 SET approved_count = $1, is_approval_open = $2
		 WHERE id = $3`,
		newApprovedCount, newIsOpen, categoryID,
	)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to increment artisan quota"})
		return
	}

	// Step 5: Commit transaction
	if err := tx.Commit(ctx); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to commit approval transaction"})
		return
	}

	// Step 6: Append immutable audit log to date-partitioned file & database
	var aID *string
	if adminID != "" {
		aID = &adminID
	}
	audit.LogDetailed(
		ctx,
		h.DB,
		aID,
		c.GetString("role"),
		audit.ActionApplicationApprove,
		&appID,
		"application",
		clientIP,
		c.GetHeader("User-Agent"),
		map[string]any{
			"status":         currentStatus,
			"approved_count": approvedCount,
			"is_open":        isApprovalOpen,
			"category_code":  categoryCode,
		},
		map[string]any{
			"status":         "APPROVED",
			"approved_count": newApprovedCount,
			"is_open":        newIsOpen,
			"category_code":  categoryCode,
		},
		map[string]any{
			"category_id":   categoryID,
			"category_code": categoryCode,
			"app_id":        appID,
		},
		"SUCCESS",
	)

	c.JSON(http.StatusOK, gin.H{
		"message":          "Application approved successfully",
		"category_code":    categoryCode,
		"approved_count":   newApprovedCount,
		"approval_limit":   approvalLimit,
		"is_approval_open": newIsOpen,
	})
}

// Reject updates an application with a mandatory reason within an ACID transaction
func (h *AdminHandler) Reject(c *gin.Context) {
	ctx := c.Request.Context()
	adminID := c.GetString("user_id")
	if !checkAdminPermission(ctx, h.DB, adminID, c.GetString("role"), "can_reject") {
		c.JSON(http.StatusForbidden, gin.H{"error": "Your administrator account does not have permission to reject applications."})
		return
	}
	appID := c.Param("id")
	if !isValidUUID(appID) {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid application ID"})
		return
	}
	clientIP := c.ClientIP()

	var req struct {
		Reason string `json:"reason" binding:"required"`
	}
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{
			"error": "A detailed rejection reason of at least 10 characters is required for audit trails.",
		})
		return
	}
	trimmedReason := sanitizeInputMax(req.Reason, 1000)
	if len(trimmedReason) < 10 {
		c.JSON(http.StatusBadRequest, gin.H{
			"error": "A detailed rejection reason of at least 10 characters is required for audit trails.",
		})
		return
	}

	tx, err := h.DB.Begin(ctx)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to initialize rejection transaction"})
		return
	}
	defer tx.Rollback(ctx)

	var currentStatus string
	err = tx.QueryRow(ctx, `SELECT status FROM applications WHERE id = $1 FOR UPDATE`, appID).Scan(&currentStatus)
	if err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Application not found"})
		return
	}

	if currentStatus != "PENDING" {
		c.JSON(http.StatusBadRequest, gin.H{
			"error": fmt.Sprintf("Application cannot be rejected because it is currently %s", currentStatus),
		})
		return
	}

	now := time.Now()
	tag, err := tx.Exec(ctx,
		`UPDATE applications
		 SET status = 'REJECTED', rejection_reason = $1, reviewed_by = $2, reviewed_at = $3
		 WHERE id = $4 AND status = 'PENDING'`,
		trimmedReason, adminID, now, appID,
	)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to reject application"})
		return
	}
	if tag.RowsAffected() == 0 {
		c.JSON(http.StatusConflict, gin.H{
			"error": "Application has already been reviewed and cannot be rejected.",
			"code":  "ALREADY_REVIEWED",
		})
		return
	}

	if err := tx.Commit(ctx); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to commit rejection"})
		return
	}

	var aID *string
	if adminID != "" {
		aID = &adminID
	}
	audit.LogDetailed(
		ctx,
		h.DB,
		aID,
		c.GetString("role"),
		audit.ActionApplicationReject,
		&appID,
		"application",
		clientIP,
		c.GetHeader("User-Agent"),
		map[string]any{
			"status": currentStatus,
		},
		map[string]any{
			"status": "REJECTED",
			"reason": trimmedReason,
		},
		map[string]any{
			"app_id": appID,
			"reason": trimmedReason,
		},
		"SUCCESS",
	)

	c.JSON(http.StatusOK, gin.H{
		"message": "Application rejected and logged for audit.",
	})
}

func buildApplicationDocumentsZip(ctx context.Context, client *skynet.Client, regNo, appID string, rawDocs map[string]string) ([]byte, string, int, int, int, string) {
	keys := make([]string, 0, len(rawDocs))
	for k := range rawDocs {
		if k == "other_doc_label" {
			continue
		}
		if strings.TrimSpace(rawDocs[k]) != "" {
			keys = append(keys, k)
		}
	}
	sort.Strings(keys)

	if len(keys) == 0 {
		return nil, "", 0, 0, http.StatusNotFound, "No uploaded documents found for this application."
	}

	safeRegNo := strings.ReplaceAll(strings.TrimSpace(regNo), "/", "_")
	safeRegNo = strings.ReplaceAll(safeRegNo, "\\", "_")
	if safeRegNo == "" {
		safeRegNo = appID
	}

	type zipEntry struct {
		Name string
		Data []byte
	}
	var validEntries []zipEntry
	var skippedNotes []string
	notFoundCount := 0
	transportErrCount := 0

	fetchOne := func(filename string) ([]byte, int, error) {
		resp, fetchErr := client.Fetch(ctx, filename)
		if fetchErr != nil {
			return nil, 0, fetchErr
		}
		defer resp.Body.Close()
		if resp.StatusCode != http.StatusOK {
			return nil, resp.StatusCode, nil
		}
		data, readErr := io.ReadAll(io.LimitReader(resp.Body, 10*1024*1024))
		if readErr != nil {
			return nil, http.StatusBadGateway, readErr
		}
		return data, http.StatusOK, nil
	}

	for _, docKey := range keys {
		rawURL := strings.TrimSpace(rawDocs[docKey])
		filename := filepath.Base(rawURL)
		if !safeUploadFileRegex.MatchString(filename) {
			skippedNotes = append(skippedNotes, fmt.Sprintf("%s (%s): invalid filename format", docKey, filename))
			continue
		}

		data, statusCode, fetchErr := fetchOne(filename)
		if fetchErr != nil {
			transportErrCount++
			skippedNotes = append(skippedNotes, fmt.Sprintf("%s (%s): remote storage error (%v)", docKey, filename, fetchErr))
			continue
		}
		if statusCode == http.StatusNotFound {
			notFoundCount++
			skippedNotes = append(skippedNotes, fmt.Sprintf("%s (%s): not found in remote storage", docKey, filename))
			continue
		}
		if statusCode != http.StatusOK {
			transportErrCount++
			skippedNotes = append(skippedNotes, fmt.Sprintf("%s (%s): remote storage returned HTTP %d", docKey, filename, statusCode))
			continue
		}

		ext := strings.ToLower(filepath.Ext(filename))
		validEntries = append(validEntries, zipEntry{
			Name: fmt.Sprintf("%s_%s%s", safeRegNo, docKey, ext),
			Data: data,
		})
	}

	if len(validEntries) == 0 {
		if transportErrCount > 0 && notFoundCount == 0 {
			return nil, "", 0, len(skippedNotes), http.StatusBadGateway, "Remote document storage could not retrieve application documents."
		}
		return nil, "", 0, len(skippedNotes), http.StatusNotFound, "No downloadable documents found for this application."
	}

	var buf bytes.Buffer
	zw := zip.NewWriter(&buf)
	for _, entry := range validEntries {
		fw, zErr := zw.Create(entry.Name)
		if zErr != nil {
			return nil, "", 0, len(skippedNotes), http.StatusInternalServerError, "Failed to package documents archive"
		}
		if _, wErr := fw.Write(entry.Data); wErr != nil {
			return nil, "", 0, len(skippedNotes), http.StatusInternalServerError, "Failed to write document to archive"
		}
	}
	if len(skippedNotes) > 0 {
		if fw, zErr := zw.Create("SKIPPED_FILES.txt"); zErr == nil {
			_, _ = fw.Write([]byte(strings.Join(skippedNotes, "\n") + "\n"))
		}
	}
	if err := zw.Close(); err != nil {
		return nil, "", 0, len(skippedNotes), http.StatusInternalServerError, "Failed to finalize documents archive"
	}

	zipName := fmt.Sprintf("documents_%s.zip", safeRegNo)
	return buf.Bytes(), zipName, len(validEntries), len(skippedNotes), http.StatusOK, ""
}

// GetApplicationDocumentsZip streams a ZIP archive of all uploaded documents for an application.
func (h *AdminHandler) GetApplicationDocumentsZip(c *gin.Context) {
	ctx := c.Request.Context()
	if !checkAdminPermission(ctx, h.DB, c.GetString("user_id"), c.GetString("role"), "can_review") {
		c.JSON(http.StatusForbidden, gin.H{"error": "Your administrator account does not have permission to download application documents."})
		return
	}
	appID := c.Param("id")
	if !isValidUUID(appID) {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid application ID"})
		return
	}
	if strings.TrimSpace(h.SkynetUploadToken) == "" {
		c.JSON(http.StatusServiceUnavailable, gin.H{
			"error": "Remote document storage is not configured.",
			"code":  "SKYNET_STORAGE_UNAVAILABLE",
		})
		return
	}

	var regNo string
	var documentsRaw []byte
	err := h.DB.QueryRow(ctx, `
		SELECT registration_no, COALESCE(documents, '{}'::jsonb)
		FROM applications
		WHERE id = $1
	`, appID).Scan(&regNo, &documentsRaw)
	if err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Application record not found"})
		return
	}

	rawDocs := map[string]string{}
	if len(documentsRaw) > 0 {
		_ = json.Unmarshal(documentsRaw, &rawDocs)
	}

	client := skynet.New(h.SkynetUploadURL, h.SkynetUploadToken)
	zipBytes, zipName, includedCount, skippedCount, statusCode, errMsg := buildApplicationDocumentsZip(ctx, client, regNo, appID, rawDocs)
	if statusCode != http.StatusOK {
		c.JSON(statusCode, gin.H{"error": errMsg})
		return
	}

	adminID := c.GetString("user_id")
	var aID *string
	if adminID != "" {
		aID = &adminID
	}
	audit.LogDetailed(
		ctx,
		h.DB,
		aID,
		c.GetString("role"),
		audit.ActionDataExported,
		&appID,
		"application_documents_zip",
		c.ClientIP(),
		c.GetHeader("User-Agent"),
		nil,
		nil,
		map[string]any{
			"registration_no": regNo,
			"included_files":  includedCount,
			"skipped_files":   skippedCount,
		},
		"SUCCESS",
	)

	c.Header("Cache-Control", "private, no-store")
	c.Header("Content-Disposition", fmt.Sprintf("attachment; filename=%q", zipName))
	c.Data(http.StatusOK, "application/zip", zipBytes)
}

// ExportCSV streams a CSV file of candidate applications matching optional combined filters.
func (h *AdminHandler) ExportCSV(c *gin.Context) {
	ctx := c.Request.Context()
	if !checkAdminPermission(ctx, h.DB, c.GetString("user_id"), c.GetString("role"), "can_export") {
		c.JSON(http.StatusForbidden, gin.H{"error": "Your administrator account does not have permission to export trainee records."})
		return
	}

	whereClause, args, _, errMsg := buildApplicationFilterWhere(c)
	if errMsg != "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": errMsg})
		return
	}

	status := strings.ToUpper(strings.TrimSpace(c.Query("status")))
	if status == "" {
		status = "ALL"
	}

	query := fmt.Sprintf(`
		SELECT a.registration_no, a.full_name, a.guardian_name, jc.code, jc.title,
		       a.gender, a.dob, a.social_category, COALESCE(a.district, ''), COALESCE(a.sub_division, ''),
		       COALESCE(a.village, ''), a.district_state_pin, COALESCE(a.preferred_training_district, ''),
		       a.gov_id_type, a.gov_id_last4, a.highest_qual, a.training_mode, COALESCE(a.bank_holder_name, ''),
		       COALESCE(a.bank_name_branch, ''), COALESCE(a.account_number, ''),
		       COALESCE(a.ifsc_code, ''), a.status,
		       COALESCE(a.potential_duplicate, FALSE), COALESCE(a.duplicate_flag_reason, ''),
		       a.submitted_at, a.reviewed_at
		FROM applications a
		JOIN job_categories jc ON jc.id = a.category_id
		%s
		ORDER BY a.reviewed_at DESC NULLS LAST, a.submitted_at ASC
	`, whereClause)

	rows, err := h.DB.Query(ctx, query, args...)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to query trainee export records"})
		return
	}
	defer rows.Close()

	adminID := c.GetString("user_id")
	var aID *string
	if adminID != "" {
		aID = &adminID
	}
	audit.LogDetailed(
		ctx,
		h.DB,
		aID,
		c.GetString("role"),
		audit.ActionDataExported,
		nil,
		"trainee_export",
		c.ClientIP(),
		c.GetHeader("User-Agent"),
		nil,
		nil,
		map[string]any{
			"status":                      status,
			"category_id":                 c.Query("category_id"),
			"district":                    c.Query("district"),
			"sub_division":                c.Query("sub_division"),
			"village":                     c.Query("village"),
			"preferred_training_district": c.Query("preferred_training_district"),
			"potential_duplicate":         c.Query("potential_duplicate"),
		},
		"SUCCESS",
	)

	fileName := fmt.Sprintf("handloom_trainees_%s_%s.csv", strings.ToLower(status), time.Now().Format("20060102_150405"))
	c.Header("Content-Type", "text/csv; charset=utf-8")
	c.Header("Content-Disposition", fmt.Sprintf("attachment; filename=\"%s\"", fileName))

	// UTF-8 BOM for Microsoft Excel compatibility
	c.Writer.Write([]byte{0xEF, 0xBB, 0xBF})

	writer := csv.NewWriter(c.Writer)
	defer writer.Flush()

	headers := []string{
		"Registration Number",
		"Trainee Full Name",
		"Father's Name",
		"Job Role Code",
		"Job Role Title",
		"Gender",
		"Date of Birth",
		"Social Category",
		"Residential District",
		"Sub-Division",
		"Village",
		"District & State",
		"Training Preference District",
		"Govt ID Type",
		"Govt ID Last 4",
		"Highest Qualification",
		"Training Mode",
		"Bank Account Holder",
		"Bank & Branch",
		"Bank Account Number",
		"IFSC Code",
		"Application Status",
		"Potential Duplicate",
		"Duplicate Flag Reason",
		"Submission Timestamp",
		"Approval / Review Timestamp",
	}
	if err := writer.Write(headers); err != nil {
		return
	}

	for rows.Next() {
		var (
			regNo, fullName, guardian, catCode, catTitle, gender, socialCat string
			appDistrict, appSubDiv, appVillage, districtState, prefDist     string
			govIDType, govIDLast4, highestQual, trainingMode                string
			bankHolder, bankBranch, accountNum, ifsc, appStatus             string
			dupFlagReason                                                   string
			isPotentialDup                                                  bool
			dob, submittedAt                                                time.Time
			reviewedAt                                                      *time.Time
		)

		err := rows.Scan(
			&regNo, &fullName, &guardian, &catCode, &catTitle,
			&gender, &dob, &socialCat, &appDistrict, &appSubDiv,
			&appVillage, &districtState, &prefDist, &govIDType,
			&govIDLast4, &highestQual, &trainingMode, &bankHolder,
			&bankBranch, &accountNum, &ifsc, &appStatus,
			&isPotentialDup, &dupFlagReason,
			&submittedAt, &reviewedAt,
		)
		if err != nil {
			continue
		}

		reviewedAtStr := ""
		if reviewedAt != nil {
			reviewedAtStr = reviewedAt.Format("2006-01-02 15:04:05")
		}

		maskedAcct := ""
		if masked := maskAccountNumber(&accountNum); masked != nil {
			maskedAcct = *masked
		}

		row := []string{
			sanitizeCSVCell(regNo),
			sanitizeCSVCell(fullName),
			sanitizeCSVCell(guardian),
			sanitizeCSVCell(catCode),
			sanitizeCSVCell(catTitle),
			sanitizeCSVCell(gender),
			dob.Format("2006-01-02"),
			sanitizeCSVCell(socialCat),
			sanitizeCSVCell(appDistrict),
			sanitizeCSVCell(appSubDiv),
			sanitizeCSVCell(appVillage),
			sanitizeCSVCell(districtState),
			sanitizeCSVCell(prefDist),
			sanitizeCSVCell(govIDType),
			sanitizeCSVCell(govIDLast4),
			sanitizeCSVCell(highestQual),
			sanitizeCSVCell(trainingMode),
			sanitizeCSVCell(bankHolder),
			sanitizeCSVCell(bankBranch),
			sanitizeCSVCell(maskedAcct),
			sanitizeCSVCell(ifsc),
			sanitizeCSVCell(appStatus),
			map[bool]string{true: "YES", false: "NO"}[isPotentialDup],
			sanitizeCSVCell(dupFlagReason),
			submittedAt.Format("2006-01-02 15:04:05"),
			reviewedAtStr,
		}
		_ = writer.Write(row)
	}
}

// UpdateCategoryQuota allows Super Admins to modify category capacity limits within an ACID transaction
func (h *AdminHandler) UpdateCategoryQuota(c *gin.Context) {
	ctx := c.Request.Context()
	userRole := c.GetString("role")
	if userRole != "SUPER_ADMIN" {
		c.JSON(http.StatusForbidden, gin.H{"error": "Only Super Administrators can modify category quota allocations."})
		return
	}

	adminID := c.GetString("user_id")
	clientIP := c.ClientIP()
	catIDStr := c.Param("id")
	catID, err := strconv.Atoi(catIDStr)
	if err != nil || catID <= 0 {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid category ID"})
		return
	}

	var req struct {
		ApprovalLimit int `json:"approval_limit" binding:"required"`
	}
	if err := c.ShouldBindJSON(&req); err != nil || req.ApprovalLimit <= 0 {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Sanctioned quota limit must be a positive integer greater than zero."})
		return
	}

	tx, err := h.DB.Begin(ctx)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to start quota update transaction"})
		return
	}
	defer tx.Rollback(ctx)

	var code, title string
	var currentLimit, approvedCount int
	var currentIsOpen bool

	err = tx.QueryRow(ctx, `
		SELECT code, title, approval_limit, approved_count, is_approval_open
		FROM job_categories
		WHERE id = $1
		FOR UPDATE
	`, catID).Scan(&code, &title, &currentLimit, &approvedCount, &currentIsOpen)
	if err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Target artisan trade category not found"})
		return
	}

	if req.ApprovalLimit < approvedCount {
		c.JSON(http.StatusConflict, gin.H{
			"error": fmt.Sprintf("Cannot reduce category quota to %d because %d candidates have already been approved and inducted.", req.ApprovalLimit, approvedCount),
		})
		return
	}

	newIsOpen := req.ApprovalLimit > approvedCount

	_, err = tx.Exec(ctx, `
		UPDATE job_categories
		SET approval_limit = $1, is_approval_open = $2
		WHERE id = $3
	`, req.ApprovalLimit, newIsOpen, catID)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to update category quota"})
		return
	}

	if err := tx.Commit(ctx); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to commit quota modification"})
		return
	}

	// Audit trail logging to persistent file and database
	var aID *string
	if adminID != "" {
		aID = &adminID
	}
	catIDStrVal := strconv.Itoa(catID)
	audit.LogDetailed(
		ctx,
		h.DB,
		aID,
		userRole,
		audit.ActionQuotaUpdated,
		&catIDStrVal,
		"job_category",
		clientIP,
		c.GetHeader("User-Agent"),
		map[string]any{
			"code":             code,
			"approval_limit":   currentLimit,
			"approved_count":   approvedCount,
			"is_approval_open": currentIsOpen,
		},
		map[string]any{
			"code":             code,
			"approval_limit":   req.ApprovalLimit,
			"approved_count":   approvedCount,
			"is_approval_open": newIsOpen,
		},
		map[string]any{
			"category_id": catID,
			"code":        code,
		},
		"SUCCESS",
	)

	c.JSON(http.StatusOK, gin.H{
		"message":          fmt.Sprintf("Category %s quota successfully updated to %d seats", code, req.ApprovalLimit),
		"category_id":      catID,
		"code":             code,
		"title":            title,
		"approval_limit":   req.ApprovalLimit,
		"approved_count":   approvedCount,
		"remaining_quota":  req.ApprovalLimit - approvedCount,
		"is_approval_open": newIsOpen,
	})
}


// ClearDuplicateFlag allows a reviewer or super admin to mark a flagged potential duplicate as distinct.
func (h *AdminHandler) ClearDuplicateFlag(c *gin.Context) {
	if !checkAdminPermission(c.Request.Context(), h.DB, c.GetString("user_id"), c.GetString("role"), "can_review") {
		c.JSON(http.StatusForbidden, gin.H{"error": "Your administrator account does not have permission to review applications."})
		return
	}
	appID := c.Param("id")
	if !isValidUUID(appID) {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid application ID"})
		return
	}

	tag, err := h.DB.Exec(c.Request.Context(), `
		UPDATE applications
		SET potential_duplicate = FALSE,
		    duplicate_flag_reason = NULL
		WHERE id = $1`, appID)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to clear duplicate flag"})
		return
	}
	if tag.RowsAffected() == 0 {
		c.JSON(http.StatusNotFound, gin.H{"error": "Application not found"})
		return
	}

	adminID := c.GetString("user_id")
	audit.Log(c.Request.Context(), h.DB, &adminID, c.GetString("role"), "APPLICATION_DUPLICATE_FLAG_CLEARED", &appID, c.ClientIP(), nil, nil, map[string]any{
		"application_id": appID,
	}, "SUCCESS")

	c.JSON(http.StatusOK, gin.H{
		"message":             "Potential duplicate flag cleared",
		"id":                  appID,
		"potential_duplicate": false,
	})
}
