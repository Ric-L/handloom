package skynet

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"mime/multipart"
	"net/http"
	"net/url"
	"path"
	"regexp"
	"strings"
	"time"
)

const (
	ProjectName       = "handloom-project"
	DefaultUploadURL  = "https://skynet.codexp.in/api/v1/upload?project=" + ProjectName
	DefaultStorageURL = "https://skynet.codexp.in"
)

var safeFilename = regexp.MustCompile(`^[A-Za-z0-9_-]+\.(jpg|jpeg|png|webp|pdf)$`)

type Client struct {
	UploadURL string
	Token     string
	HTTP      *http.Client
}

func newRestrictedHTTPClient() *http.Client {
	return &http.Client{
		Timeout: 30 * time.Second,
		CheckRedirect: func(_ *http.Request, _ []*http.Request) error {
			return http.ErrUseLastResponse
		},
	}
}

func New(uploadURL, token string) *Client {
	if strings.TrimSpace(uploadURL) == "" {
		uploadURL = DefaultUploadURL
	}
	return &Client{UploadURL: uploadURL, Token: strings.TrimSpace(token), HTTP: newRestrictedHTTPClient()}
}

func (c *Client) Upload(ctx context.Context, filename string, source io.Reader) (string, error) {
	if c == nil || c.Token == "" {
		return "", errors.New("Skynet credentials are not configured")
	}
	var body bytes.Buffer
	writer := multipart.NewWriter(&body)
	part, err := writer.CreateFormFile("file", path.Base(filename))
	if err != nil {
		return "", fmt.Errorf("create Skynet upload form: %w", err)
	}
	if _, err := io.Copy(part, source); err != nil {
		return "", fmt.Errorf("read upload for Skynet: %w", err)
	}
	if err := writer.Close(); err != nil {
		return "", fmt.Errorf("finish Skynet upload form: %w", err)
	}

	u, err := url.Parse(c.UploadURL)
	if err != nil || u.Scheme == "" || u.Host == "" {
		return "", errors.New("invalid Skynet upload URL")
	}
	query := u.Query()
	query.Set("project", ProjectName)
	u.RawQuery = query.Encode()
	request, err := http.NewRequestWithContext(ctx, http.MethodPost, u.String(), &body)
	if err != nil {
		return "", fmt.Errorf("create Skynet upload request: %w", err)
	}
	request.Header.Set("Content-Type", writer.FormDataContentType())
	request.Header.Set("Authorization", c.Token)

	response, err := c.httpClient().Do(request)
	if err != nil {
		return "", fmt.Errorf("Skynet upload request failed: %w", err)
	}
	defer response.Body.Close()

	var result struct {
		Result   string `json:"result"`
		Filename string `json:"filename"`
		File     string `json:"file"`
		URL      string `json:"url"`
		Success  *bool  `json:"success"`
		Error    string `json:"error"`
	}
	if err := json.NewDecoder(io.LimitReader(response.Body, 64*1024)).Decode(&result); err != nil {
		return "", fmt.Errorf("invalid Skynet upload response (status %d)", response.StatusCode)
	}
	if response.StatusCode < 200 || response.StatusCode >= 300 || (result.Success != nil && !*result.Success) {
		return "", fmt.Errorf("Skynet rejected upload (status %d)", response.StatusCode)
	}
	reference := result.Result
	if reference == "" {
		reference = result.Filename
	}
	if reference == "" {
		reference = result.File
	}
	if reference == "" {
		reference = result.URL
	}
	filename = normalizeFilename(reference)
	if !safeFilename.MatchString(filename) {
		return "", errors.New("Skynet returned an invalid file reference")
	}
	return filename, nil
}

func (c *Client) Fetch(ctx context.Context, filename string) (*http.Response, error) {
	if c == nil || c.Token == "" {
		return nil, errors.New("Skynet credentials are not configured")
	}
	if !safeFilename.MatchString(filename) {
		return nil, errors.New("invalid Skynet filename")
	}
	base := DefaultStorageURL
	if u, err := url.Parse(c.UploadURL); err == nil && u.Scheme != "" && u.Host != "" {
		base = u.Scheme + "://" + u.Host
	}
	retrieveURL := base + "/" + ProjectName + "/" + url.PathEscape(filename)
	request, err := http.NewRequestWithContext(ctx, http.MethodGet, retrieveURL, nil)
	if err != nil {
		return nil, fmt.Errorf("create Skynet retrieval request: %w", err)
	}
	request.Header.Set("Authorization", c.Token)
	return c.httpClient().Do(request)
}

func normalizeFilename(reference string) string {
	reference = strings.TrimSpace(reference)
	if parsed, err := url.Parse(reference); err == nil && parsed.Path != "" {
		reference = parsed.Path
	}
	return path.Base(strings.TrimSpace(reference))
}

func (c *Client) httpClient() *http.Client {
	if c.HTTP != nil {
		return c.HTTP
	}
	return newRestrictedHTTPClient()
}
